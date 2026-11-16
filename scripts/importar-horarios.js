/**
 * Importador no destructivo de horarios fotografiados, período 2/2026.
 * Ejecutar con el servidor APAGADO: npm run importar:horarios
 * Si se detecta un registro real con cruce, se aborta sin alterar la base.
 * El archivo del período 1/2026 se conserva aparte y NO se importa.
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { rooms } from '../public/plans.js';
import { searchSubjects } from '../public/courses.js';

const project = resolve(import.meta.dirname, '..');
const dbFile = process.env.ATLAS_DB || resolve(project, 'data/atlas.sqlite');
const data = readFileSync(resolve(import.meta.dirname, 'horarios-2026-2.txt'), 'utf8');
const days = {L:1,M:2,X:3,J:4,V:5,S:6,D:7};
const validRooms = new Set(rooms.filter(r => r.bookable).map(r => r.id));
const records = [];
for (const [i,line] of data.split(/\r?\n/).entries()) {
  const cleaned = line.trim();
  if (!cleaned || cleaned.startsWith('#')) continue;
  const parts = cleaned.split('|').map(s => s.trim());
  if (parts.length !== 5) throw Error(`Línea ${i+1}: se esperaban cinco campos`);
  const [room,d,h,raw,teacher] = parts;
  if (!validRooms.has(room) || !days[d] || !/^\d\d$/.test(h) || Number(h)<8 || Number(h)>20 || Number(h)%2) {
    throw Error(`Línea ${i+1}: aula/día/hora inválidos: ${cleaned}`);
  }
  const isAux = raw.startsWith('AUX ');
  const codes = (isAux ? raw.slice(4) : raw).split('/').map(s => s.trim());
  const primary = codes[0];
  const match = /([A-Z]+-\d+)(?:\s+([A-Z]))?/.exec(primary);
  if (!match) throw Error(`Línea ${i+1}: sigla inválida: ${raw}`);
  const code = match[1];
  const group = match[2] || '';
  const catalog = searchSubjects('', code).find(subject => subject.code === code);
  const subject = isAux ? `Auxiliar: ${raw.slice(4)}` : codes.length>1 ? `Materia compartida: ${raw}` : (catalog?.name || `Asignatura ${code}`);
  const id = `foto-2026-2-${String(i+1).padStart(4,'0')}`;
  const record = {id,room,day:days[d],start:`${h}:00`,end:`${String(Number(h)+2).padStart(2,'0')}:00`,code,subject,teacher,group};
  if (subject.length>100 || teacher.length>120 || code.length>20 || group.length>20) throw Error(`Línea ${i+1}: campo demasiado largo`);
  records.push(record);
}
// Verificación de solapamiento dentro de las fotografías
for (const [i,a] of records.entries()) for (const b of records.slice(i+1)) {
  if (a.room === b.room && a.day === b.day && a.start < b.end && a.end > b.start) {
    throw Error(`Solapamiento entre fotos: ${a.id}, ${b.id} en ${a.room}`);
  }
}
if (dbFile !== ':memory:') mkdirSync(dirname(resolve(dbFile)),{recursive:true});
const db = new DatabaseSync(dbFile);
try {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS schedules (id TEXT PRIMARY KEY,room TEXT NOT NULL,day INTEGER NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,code TEXT NOT NULL,subject TEXT NOT NULL,teacher TEXT NOT NULL,"group" TEXT NOT NULL,demo INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1);
   CREATE INDEX IF NOT EXISTS schedules_room_time ON schedules (room,day,start);
   CREATE TABLE IF NOT EXISTS changes (seq INTEGER PRIMARY KEY,at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,action TEXT NOT NULL,schedule_id TEXT NOT NULL,before_json TEXT,after_json TEXT);
   CREATE TABLE IF NOT EXISTS setup (id INTEGER PRIMARY KEY CHECK(id=1));`);
  const existing = db.prepare('SELECT * FROM schedules WHERE room=? AND day=? AND start<? AND end>? AND demo=0 AND id<>?');
  const own = db.prepare('SELECT * FROM schedules WHERE id=?');
  const removeDemo = db.prepare('DELETE FROM schedules WHERE demo=1 AND room=?');
  const insert = db.prepare('INSERT INTO schedules (id,room,day,start,end,code,subject,teacher,"group",demo) VALUES (?,?,?,?,?,?,?,?,?,0)');
  const audit = db.prepare('INSERT INTO changes (action,schedule_id,before_json,after_json) VALUES (?,?,?,?)');
  let created = 0, already = 0, demoRemoved=0;
  db.exec('BEGIN IMMEDIATE');
  try {
    // No mantener datos de prueba en aulas donde tenemos un horario fotografiado.
    for (const room of new Set(records.map(x=>x.room))) demoRemoved += removeDemo.run(room).changes;
    for (const r of records) {
      const previous=own.get(r.id);
      if (previous) { already++; continue; }
      const conflict = existing.get(r.room,r.day,r.end,r.start,r.id);
      if (conflict) throw Error(`Cruce con un horario existente en ${r.room}, día ${r.day}, ${r.start}: ${conflict.subject}. No se alteró la base.`);
      insert.run(r.id,r.room,r.day,r.start,r.end,r.code,r.subject,r.teacher,r.group);
      audit.run('create',r.id,null,JSON.stringify({...r,demo:0,version:1}));
      created++;
    }
    db.prepare('INSERT OR IGNORE INTO setup (id) VALUES (1)').run();
    db.exec('COMMIT');
  } catch(error) { db.exec('ROLLBACK'); throw error; }
  console.log(`Importación 2/2026: ${created} horarios agregados, ${already} ya existentes; ${demoRemoved} ejemplos retirados.`);
  console.log(`Base de datos: ${dbFile}`);
} finally { db.close(); }
