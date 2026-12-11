import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { dayNames, floors, rooms } from './public/plans.js';
import { scheduledSubject } from './public/scheduled-subjects.js';
import { openStorage } from './storage.js';
import { adminAuth, rateLimit } from './admin-auth.js';
import { assertAvailable, atlasWeek, failure, getCalendar, listReports, reportStatus, reviewReport,
  scheduleAt, submitReport, today } from './schedule-changes.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicDir = resolve(root, 'public');
const vendorDir = resolve(root, 'node_modules', 'three');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const bookable = new Set(rooms.filter(r => r.bookable).map(r => r.id));
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const normalizeSearch = value => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const floorNames = new Map(floors.map(floor => [floor.id, floor.name]));
const roomSearch = new Map(rooms.map(room => [room.id, normalizeSearch(
  `${room.name} ${room.id} ${room.id.replace('-', '')} ${floorNames.get(room.floor)}`
)]));
const searchScopes = new Set(['all', 'rooms', 'teachers', 'subjects', 'times']);
const searchTime = /\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g;

function searchAtlas(query, scope, blocks) {
  const hours = (query.match(searchTime) ?? []).map(hour => hour.padStart(5, '0')).sort();
  const [start, end = start] = [hours[0], hours.at(-1)];
  const terms = normalizeSearch(query.replace(searchTime, ' ')).split(' ').filter(Boolean);
  const matches = text => terms.every(term => text.includes(term));
  const matchesTime = block => !start || (start === end ? block.start <= start && start < block.end :
    block.start < end && start < block.end);
  const roomHits = [];
  const scheduleHits = [];
  const roomLimit = scope === 'all' ? 5 : 30;
  const scheduleLimit = 30;
  if (!terms.length && !hours.length) return { rooms:roomHits, schedules:scheduleHits, more:false };
  if (!hours.length && (scope === 'all' || scope === 'rooms')) {
    for (const [id, text] of roomSearch) {
      if (matches(text)) roomHits.push(id);
      if (roomHits.length > roomLimit) break;
    }
  }
  if (scope !== 'rooms') {
    for (const block of blocks) {
      if (!roomSearch.has(block.room) || !matchesTime(block)) continue;
      const {title,subjects} = scheduledSubject(block);
      const subject = title+' '+subjects.map(({code})=>code+' '+code.replace(/-/g,'')).join(' ');
      const slot = `${dayNames[block.day - 1]} ${roomSearch.get(block.room)}`;
      const text = scope === 'teachers' ? block.teacher : scope === 'subjects' ? subject :
        scope === 'times' ? slot : `${block.teacher} ${subject} ${slot} ${block.group}`;
      if (matches(normalizeSearch(text))) {
        scheduleHits.push(block);
        if (scheduleHits.length > scheduleLimit) break;
      }
    }
  }
  return { rooms:roomHits.slice(0, roomLimit), schedules:scheduleHits.slice(0, scheduleLimit),
    more:roomHits.length > roomLimit || scheduleHits.length > scheduleLimit };
}

function readSlot(input) {
  const { room, day, start, end } = input ?? {};
  if (!bookable.has(room) || !Number.isInteger(day) || day < 1 || day > 7) {
    throw failure(400, 'Elige un ambiente y un día válidos.');
  }
  if (typeof start !== 'string' || typeof end !== 'string' || !time.test(start) || !time.test(end) || start >= end) {
    throw failure(400, 'La hora de salida debe ser posterior a la de entrada.');
  }
  return { room, day, start, end };
}

function validate(input) {
  const fields = readSlot(input);
  for (const [key, limit] of Object.entries({ subject:100, teacher:120, code:20, group:20 })) {
    const value = input[key];
    const required = key === 'subject' || key === 'teacher';
    if (typeof value !== 'string' || value.length > limit || (required && !value.trim())) {
      throw failure(400, 'Completa materia y docente y verifica la longitud de los campos.');
    }
    fields[key] = value.trim();
  }
  return fields;
}

async function jsonBody(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    throw failure(415, 'Usa un cuerpo JSON.');
  }
  let body = '';
  for await (const chunk of req.setEncoding('utf8')) {
    body += chunk;
    if (body.length > 8192) throw failure(413, 'El formulario es demasiado largo.');
  }
  try { return JSON.parse(body); } catch { throw failure(400, 'El formulario no es válido.'); }
}

export function createAtlas({ database = process.env.ATLAS_DB || resolve(root,'data','atlas.sqlite'),
  databaseUrl = process.env.DATABASE_URL, seed = process.env.ATLAS_DEMO !== '0',
  password = process.env.ATLAS_ADMIN_PASSWORD, secret = process.env.ATLAS_SESSION_SECRET,
  publicUrl = process.env.ATLAS_PUBLIC_URL } = {}) {
  const auth = adminAuth({password,secret,publicUrl});
  const store = openStorage({database,databaseUrl,seed});
  const limitReports = rateLimit(60,60000);

  const server = createServer(async (req,res) => {
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'self'");
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/') && !['GET','HEAD'].includes(req.method)) auth.sameOrigin(req);
      if (url.pathname === '/api/health' && req.method === 'GET') {
        await store.read(db => db.all('SELECT 1'));
        return json(200,{status:'ok'});
      }
      if (url.pathname === '/api/session') {
        if (req.method === 'POST') auth.login(req,res,(await jsonBody(req))?.password);
        else if (req.method === 'DELETE') auth.logout(res);
        else if (req.method !== 'GET') throw failure(405,'Operación no disponible.');
        const admin = req.method === 'POST' || (req.method === 'GET' && auth.signedIn(req));
        return json(200,{admin,enabled:auth.enabled,today:today(),week:atlasWeek()});
      }
      if (url.pathname === '/api/reports' && req.method === 'POST') {
        limitReports(req.socket.remoteAddress);
        const body = await jsonBody(req);
        return json(201,await store.write(db => submitReport(db,body,readSlot)));
      }
      if (url.pathname === '/api/admin/reports' && req.method === 'GET') {
        auth.requireAdmin(req);
        const status = url.searchParams.get('status') ?? 'pending';
        const offset = Number(url.searchParams.get('offset') ?? '0');
        if (!['pending','approved','rejected'].includes(status) || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000) {
          throw failure(400,'Filtro inválido.');
        }
        return json(200,await store.read(db => listReports(db,status,offset)));
      }
      const reportRoute = /^\/api\/(admin\/)?reports\/([0-9a-f-]{36})$/.exec(url.pathname);
      if (reportRoute) {
        const [,admin,id] = reportRoute;
        if (admin && req.method === 'PATCH') {
          auth.requireAdmin(req);
          const body = await jsonBody(req);
          return json(200,await store.write(db => reviewReport(db,id,body,readSlot)));
        }
        if (!admin && req.method === 'GET') return json(200,await store.read(db => reportStatus(db,id)));
        throw failure(405,'Operación no disponible.');
      }
      if (url.pathname === '/api/search') {
        if (req.method !== 'GET') throw failure(405, 'Operación no disponible.');
        const query = url.searchParams.get('q')?.trim() ?? '';
        const scope = url.searchParams.get('scope') ?? 'all';
        if (query.length < 2 || query.length > 160 || !searchScopes.has(scope)) {
          throw failure(400, 'Escribe entre 2 y 160 caracteres y elige un filtro válido.');
        }
        const week = atlasWeek(url.searchParams.get('week') ?? undefined);
        const blocks = scope === 'rooms' ? [] : await store.read(async db => scheduleAt(await getCalendar(db),week));
        return json(200, searchAtlas(query, scope, blocks));
      }
      if (url.pathname.startsWith('/api/')) {
        const match = /^\/api\/schedules(?:\/([a-z0-9-]{1,40}))?$/.exec(url.pathname);
        if (!match) throw failure(404, 'Ruta no encontrada.');
        const id = match[1];
        if (req.method === 'GET' && !id) {
          const room = url.searchParams.get('room');
          if (!bookable.has(room)) throw failure(400, 'Ambiente inválido.');
          const week = atlasWeek(url.searchParams.get('week') ?? undefined);
          return json(200,await store.read(async db => scheduleAt(await getCalendar(db),week).filter(block => block.room === room)));
        }
        const create = req.method === 'POST' && !id;
        const edit = req.method === 'PUT' && id;
        const del = req.method === 'DELETE' && id;
        if (!create && !edit && !del) throw failure(405, 'Operación no disponible.');
        auth.requireAdmin(req);
        const body = await jsonBody(req);
        const entry = del ? null : validate(body);
        const result = await store.write(async db => {
          const calendar = await getCalendar(db);
          const previous = id && calendar.blocks.find(block => block.id === id);
          if (id && (!previous || previous.version !== body?.version)) {
            throw failure(409, 'Otra persona cambió este horario. Cierra el editor y vuelve a abrirlo.');
          }
          if (id && calendar.changes.some(change => change.schedule_id === id)) {
            throw failure(409,'Este bloque tiene cambios publicados. Usa un reporte para modificar su horario.');
          }
          if (del) {
            await db.run('DELETE FROM schedules WHERE id=?',id);
            await db.run('INSERT INTO changes (action,schedule_id,before_json,after_json) VALUES (?,?,?,?)',
              'delete',id,JSON.stringify(previous),null);
            return { deleted:true };
          }
          const nextId = id || randomUUID();
          const { room,day,start,end,code,subject,teacher,group } = entry;
          const next = {id:nextId,...entry,demo:0,version:(previous?.version ?? 0)+1};
          calendar.blocks = calendar.blocks.filter(block => block.id !== nextId).concat(next);
          assertAvailable(calendar,nextId,atlasWeek());
          const values = [room,day,start,end,code,subject,teacher,group];
          if (create) await db.run('INSERT INTO schedules (id,room,day,start,"end",code,subject,teacher,"group") VALUES (?,?,?,?,?,?,?,?,?)',nextId,...values);
          else await db.run('UPDATE schedules SET room=?,day=?,start=?,"end"=?,code=?,subject=?,teacher=?,"group"=?,demo=0,version=version+1 WHERE id=?',...values,nextId);
          await db.run('INSERT INTO changes (action,schedule_id,before_json,after_json) VALUES (?,?,?,?)',
            create?'create':'edit',nextId,previous?JSON.stringify(previous):null,JSON.stringify(next));
          return next;
        });
        return json(create?201:200,result);
      }
      if (!['GET','HEAD'].includes(req.method)) throw failure(405, 'Operación no disponible.');
      let requested;
      try { requested = decodeURIComponent(url.pathname); }
      catch { throw failure(400, 'Ruta inválida.'); }
      const vendor = requested.startsWith('/vendor/');
      const base = vendor ? vendorDir : publicDir;
      const page = requested === '/' ? '/index.html' : requested === '/admin' ? '/admin.html' : requested;
      const path = resolve(base, '.'+(vendor ? requested.slice(7) : page));
      if (!path.startsWith(base+sep) || !mime[extname(path)]) throw failure(404, 'Archivo no encontrado.');
      const size = statSync(path,{ throwIfNoEntry:false })?.size;
      if (!size) throw failure(404, 'Archivo no encontrado.');
      res.writeHead(200, { 'Content-Type':mime[extname(path)], 'Content-Length':size,
        'Cache-Control':vendor?'public, max-age=3600':'no-cache' });
      if (req.method === 'HEAD') return res.end();
      createReadStream(path).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
      if (!e.status) console.error(e);
      if (!res.headersSent) json(e.status || 500, e.status ? { error:e.message } : { error:'No se pudo completar la operación.' });
      else res.end();
    }
  });
  server.ready = store.ready;
  server.on('close',() => { server.storageClosed = store.close(); });
  return server;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.env.NODE_ENV === 'production' && (!process.env.DATABASE_URL || !process.env.ATLAS_PUBLIC_URL)) {
    throw new Error('En producción, configura DATABASE_URL y ATLAS_PUBLIC_URL.');
  }
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  const server = createAtlas();
  try {
    await server.ready;
    server.listen(port,host,() => console.log('Atlas Informática: http://'+host+':'+port));
  } catch (error) {
    console.error('No se pudo inicializar la base de datos:',error.message);
    server.close();
    process.exitCode = 1;
  }
}
