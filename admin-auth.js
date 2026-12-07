import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { failure } from './schedule-changes.js';

const cookie = 'atlas_admin';
const lifetime = 8 * 60 * 60;

export function rateLimit(max, interval) {
  const attempts = new Map();
  return address => {
    const now = Date.now();
    for (const [key, attempt] of attempts) if (attempt.until <= now) attempts.delete(key);
    const entry = attempts.get(address) ?? {count:0,until:now+interval};
    if (entry.count >= max || attempts.size >= 2048) throw failure(429,'Demasiados intentos. Intenta más tarde.');
    entry.count++;
    attempts.set(address,entry);
  };
}

export function adminAuth({password, secret, publicUrl}) {
  const url = publicUrl ? new URL(publicUrl) : null;
  if (url && (url.protocol !== 'https:' || !password || !secret)) {
    throw new Error('ATLAS_PUBLIC_URL requiere HTTPS, ATLAS_ADMIN_PASSWORD y ATLAS_SESSION_SECRET.');
  }
  if (password && (password.length < 16 || password.length > 256)) throw new Error('ATLAS_ADMIN_PASSWORD debe tener entre 16 y 256 caracteres.');
  if (secret && secret.length < 32) throw new Error('ATLAS_SESSION_SECRET debe tener al menos 32 caracteres.');
  const key = secret || randomBytes(32);
  const sign = value => createHmac('sha256',key).update(value).digest('base64url');
  const same = (a,b) => timingSafeEqual(Buffer.from(sign(a)),Buffer.from(sign(b)));
  const loginLimit = rateLimit(10,5*60*1000);
  const setCookie = (res, value, age) => res.setHeader('Set-Cookie',
    `${cookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${url?'; Secure':''}`);
  function signedIn(req) {
    const token = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(cookie+'='))?.slice(cookie.length+1);
    const [expires, signature, extra] = token?.split('.') ?? [];
    return Boolean(password && !extra && /^\d{10}$/.test(expires ?? '') && Number(expires) > Math.floor(Date.now()/1000) &&
      signature && same(signature,sign('session:'+expires+':'+password)));
  }
  return {
    enabled:Boolean(password),
    signedIn,
    requireAdmin: req => {
      if (!signedIn(req)) throw failure(401,'Inicia sesión como administrador.');
    },
    sameOrigin: req => {
      const origin = req.headers.origin;
      if (req.headers['sec-fetch-site'] === 'cross-site' || (origin &&
        (!URL.canParse(origin) || (url ? origin !== url.origin : new URL(origin).host !== req.headers.host)))) {
        throw failure(403,'Solicitud externa rechazada.');
      }
    },
    login: (req,res,value) => {
      if (!password) throw failure(503,'El acceso de administrador aún no está configurado.');
      if (typeof value !== 'string' || value.length > 256 || !same('password:'+value,'password:'+password)) {
        loginLimit(req.socket.remoteAddress);
        throw failure(401,'Contraseña incorrecta.');
      }
      loginLimit(req.socket.remoteAddress);
      const expires = Math.floor(Date.now()/1000)+lifetime;
      setCookie(res,expires+'.'+sign('session:'+expires+':'+password),lifetime);
    },
    logout: res => setCookie(res,'',0)
  };
}
