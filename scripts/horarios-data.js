/** Dataset oficial transcrito de fotografías (período 2/2026).
 * No crea ni modifica ninguna base de datos al importarse.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { rooms } from '../public/plans.js';
import { searchSubjects } from '../public/courses.js';
const data = readFileSync(resolve(import.meta.dirname, 'horarios-2026-2.txt'), 'utf8');
const days = {L:1,M:2,X:3,J:4,V:5,S:6,D:7};
const validRooms = new Set(rooms.filter(r => r.bookable).map(r => r.id));
export function loadPhotoRecords() {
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
return records;
}

/** Insertar registros del período 2/2026 sin alterar entradas comunitarias.
 * Se debe invocar dentro de una transacción de SQLite.
 */
export function insertPhotoRecords(db, records = loadPhotoRecords()) {
  const existing = db.prepare('SELECT * FROM schedules WHERE room=? AND day=? AND start<? AND end>? AND demo=0 AND id<>?');
  const own = db.prepare('SELECT * FROM schedules WHERE id=?');
  const removeDemo = db.prepare('DELETE FROM schedules WHERE demo=1 AND room=?');
  const insert = db.prepare('INSERT INTO schedules (id,room,day,start,end,code,subject,teacher,"group",demo) VALUES (?,?,?,?,?,?,?,?,?,0)');
  const audit = db.prepare('INSERT INTO changes (action,schedule_id,before_json,after_json) VALUES (?,?,?,?)');
  let created=0, already=0, demoRemoved=0;
  // Comprobar conflictos antes de borrar demostraciones.
  for (const r of records) {
    if (own.get(r.id)) continue;
    const conflict=existing.get(r.room,r.day,r.end,r.start,r.id);
    if (conflict) throw Error(`Cruce con un horario existente en ${r.room}, día ${r.day}, ${r.start}: ${conflict.subject}. No se alteró la base.`);
  }
  for (const room of new Set(records.map(x=>x.room))) demoRemoved += removeDemo.run(room).changes;
  for (const r of records) {
    if (own.get(r.id)) { already++; continue; }
    insert.run(r.id,r.room,r.day,r.start,r.end,r.code,r.subject,r.teacher,r.group);
    audit.run('create',r.id,null,JSON.stringify({...r,demo:0,version:1}));
    created++;
  }
  return {created,already,demoRemoved};
}
