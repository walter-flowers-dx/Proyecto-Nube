import { createServer } from 'node:http';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { resolve, dirname, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { examples, rooms } from './public/plans.js';
import { insertPhotoRecords } from './scripts/horarios-data.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const publicDir = resolve(root, 'public');
const vendorDir = resolve(root, 'node_modules', 'three');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
const bookable = new Set(rooms.filter(r => r.bookable).map(r => r.id));
const time = /^([01]\d|2[0-3]):[0-5]\d$/;
const failure = (status, message) => Object.assign(new Error(message), { status });

function validate(input) {
  const { room, day, start, end } = input ?? {};
  if (!bookable.has(room) || !Number.isInteger(day) || day < 1 || day > 7) {
    throw failure(400, 'Elige un ambiente y un día válidos.');
  }
  if (typeof start !== 'string' || typeof end !== 'string' || !time.test(start) || !time.test(end) || start >= end) {
    throw failure(400, 'La hora de salida debe ser posterior a la de entrada.');
  }
  const fields = { room, day, start, end };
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
  seed = process.env.ATLAS_DEMO !== '0' } = {}) {
  if (database !== ':memory:') mkdirSync(dirname(resolve(database)), { recursive:true });
  const db = new DatabaseSync(database);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS schedules (
      id TEXT PRIMARY KEY, room TEXT NOT NULL, day INTEGER NOT NULL, start TEXT NOT NULL,
      end TEXT NOT NULL, code TEXT NOT NULL, subject TEXT NOT NULL, teacher TEXT NOT NULL,
      "group" TEXT NOT NULL, demo INTEGER NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1
    );
    CREATE INDEX IF NOT EXISTS schedules_room_time ON schedules (room, day, start);
    CREATE TABLE IF NOT EXISTS changes (
      seq INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      action TEXT NOT NULL, schedule_id TEXT NOT NULL, before_json TEXT, after_json TEXT
    );
    CREATE TABLE IF NOT EXISTS setup (id INTEGER PRIMARY KEY CHECK(id = 1));
  `);
  const insert = db.prepare('INSERT INTO schedules (id,room,day,start,end,code,subject,teacher,"group",demo) VALUES (?,?,?,?,?,?,?,?,?,?)');
  const read = db.prepare('SELECT * FROM schedules WHERE id = ?');
  const list = db.prepare('SELECT * FROM schedules WHERE room = ? ORDER BY day,start');
  const overlap = db.prepare('SELECT id FROM schedules WHERE room = ? AND day = ? AND start < ? AND end > ? AND id <> ?');
  const update = db.prepare('UPDATE schedules SET room=?, day=?, start=?, end=?, code=?, subject=?, teacher=?, "group"=?, demo=0, version=version+1 WHERE id=?');
  const remove = db.prepare('DELETE FROM schedules WHERE id=?');
  const audit = db.prepare('INSERT INTO changes (action, schedule_id, before_json, after_json) VALUES (?,?,?,?)');
  const transaction = (work) => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = work(); db.exec('COMMIT'); return result; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  transaction(() => {
    const newDatabase = db.prepare('INSERT OR IGNORE INTO setup VALUES (1)').run().changes > 0;
    if (newDatabase && seed) {
      // Solo se precarga si la base es nueva y no contiene registros previos.
      // No alterar registros ya introducidos por estudiantes o administradores.
      if (db.prepare('SELECT COUNT(*) AS total FROM schedules').get().total === 0) {
        const result = insertPhotoRecords(db);
        console.log(`Horarios 2/2026 cargados automáticamente: ${result.created} bloques.`);
      }
    }
  });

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
      if (url.pathname.startsWith('/api/')) {
        const match = /^\/api\/schedules(?:\/([a-z0-9-]{1,40}))?$/.exec(url.pathname);
        if (!match) throw failure(404, 'Ruta no encontrada.');
        const id = match[1];
        if (req.method === 'GET' && !id) {
          const room = url.searchParams.get('room');
          if (!bookable.has(room)) throw failure(400, 'Ambiente inválido.');
          return json(200, list.all(room));
        }
        const create = req.method === 'POST' && !id;
        const edit = req.method === 'PUT' && id;
        const del = req.method === 'DELETE' && id;
        if (!create && !edit && !del) throw failure(405, 'Operación no disponible.');
        if (req.headers['sec-fetch-site'] === 'cross-site') throw failure(403, 'Solicitud externa rechazada.');
        if (req.headers.origin && (!URL.canParse(req.headers.origin) || new URL(req.headers.origin).host !== req.headers.host)) {
          throw failure(403, 'Solicitud externa rechazada.');
        }
        const body = await jsonBody(req);
        const entry = del ? null : validate(body);
        const result = transaction(() => {
          const previous = id && read.get(id);
          if (id && (!previous || previous.version !== body?.version)) {
            throw failure(409, 'Otra persona cambió este horario. Cierra el editor y vuelve a abrirlo.');
          }
          if (del) {
            remove.run(id);
            audit.run('delete',id,JSON.stringify(previous),null);
            return { deleted:true };
          }
          const nextId = id || randomUUID();
          const { room,day,start,end,code,subject,teacher,group } = entry;
          if (overlap.get(room,day,end,start,nextId)) {
            throw failure(409, 'Ya existe un horario para ese ambiente en ese intervalo.');
          }
          const values = [room,day,start,end,code,subject,teacher,group];
          if (create) insert.run(nextId,...values,0);
          else update.run(...values,nextId);
          const next = read.get(nextId);
          audit.run(create?'create':'edit',nextId,previous?JSON.stringify(previous):null,JSON.stringify(next));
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
      const path = resolve(base, '.'+(vendor ? requested.slice(7) : requested === '/' ? '/index.html' : requested));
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
  server.on('close',() => db.close());
  return server;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT || 3000);
  createAtlas().listen(port,host,() => console.log('Atlas Informática: http://'+host+':'+port));
}
