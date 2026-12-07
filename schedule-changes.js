import { createHash, randomUUID } from 'node:crypto';

export const failure = (status, message) => Object.assign(new Error(message), {status});
const isoDate = date => new Date(date).toISOString().slice(0,10);
export const today = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'America/La_Paz'}).format(new Date());
export const plusDays = (date, days) => isoDate(Date.parse(date+'T00:00:00Z') + days*86400000);
export function atlasWeek(date = today()) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw failure(400,'Fecha inválida.');
  const time = Date.parse(date+'T00:00:00Z');
  if (!Number.isFinite(time) || isoDate(time) !== date) throw failure(400,'Fecha inválida.');
  return plusDays(date,1-(new Date(time).getUTCDay() || 7));
}

const reportFromRow = row => row && ({...row,source:JSON.parse(row.source),proposal:JSON.parse(row.proposal)});
const publicStatus = report => ({id:report.id,status:report.status,created_at:report.created_at,
  reviewed_at:report.reviewed_at,decision:report.decision});

export async function getCalendar(db) {
  const blocks = await db.all('SELECT * FROM schedules');
  const changes = (await db.all("SELECT id,schedule_id,week,proposal,reviewed_at FROM reports WHERE status='approved' ORDER BY week,reviewed_at,id"))
    .map(row => ({...row,proposal:JSON.parse(row.proposal)}));
  return {blocks,changes};
}

export function scheduleAt({blocks,changes}, week) {
  const rules = new Map();
  for (const change of changes) {
    if (change.week > week || (change.proposal.kind === 'once' && change.week !== week)) continue;
    rules.set(change.schedule_id,change);
  }
  return blocks.map(block => {
    const change = rules.get(block.id);
    const {room,day,start,end,kind} = change?.proposal ?? block;
    const token = change ? createHash('sha256').update(change.id).digest('hex').slice(0,24) : '';
    return {...block,room,day,start,end,date:plusDays(week,day-1),revision:block.version+':'+token,
      ...(change && {change:kind})};
  }).sort((a,b) => a.day-b.day || a.start.localeCompare(b.start) || a.room.localeCompare(b.room));
}

export function assertAvailable(calendar, id, firstWeek, once = false) {
  const weeks = new Set([firstWeek]);
  if (!once) for (const change of calendar.changes) {
    if (change.week < firstWeek) continue;
    weeks.add(change.week);
    if (change.proposal.kind === 'once') weeks.add(plusDays(change.week,7));
  }
  for (const week of [...weeks].sort()) {
    const slots = scheduleAt(calendar,week);
    const slot = slots.find(entry => entry.id === id);
    if (slots.some(other => other.id !== id && other.room === slot.room && other.day === slot.day &&
      other.start < slot.end && slot.start < other.end)) {
      throw failure(409,`El aula ${slot.room} ya está ocupada el ${slot.date} en ese intervalo.`);
    }
  }
}

const findReport = async (db, id) => reportFromRow((await db.all('SELECT * FROM reports WHERE id=?',id))[0]);
const text = (value, max) => {
  if (typeof value !== 'string' || value.trim().length > max) throw failure(400,'Revisa la longitud de los campos.');
  return value.trim();
};
function proposalFor(body, readSlot, week) {
  if (!['once','weekly'].includes(body.kind)) throw failure(400,'Elige si el cambio es puntual o semanal.');
  const slot = readSlot(body);
  if (week < atlasWeek() || plusDays(week,slot.day-1) < today()) {
    throw failure(400,'Elige una fecha de destino a partir de hoy.');
  }
  return {...slot,kind:body.kind};
}

export async function submitReport(db, body, readSlot) {
  if (!body || !['student','teacher'].includes(body.role) || typeof body.scheduleId !== 'string' || typeof body.week !== 'string') {
    throw failure(400,'Elige un horario y tu tipo de visitante.');
  }
  const week = atlasWeek(body.week);
  if (week > plusDays(atlasWeek(),182)) throw failure(400,'Selecciona una semana dentro de los próximos seis meses.');
  const proposal = proposalFor(body,readSlot,week);
  const calendar = await getCalendar(db);
  const source = scheduleAt(calendar,week).find(block => block.id === body.scheduleId);
  if (!source || source.revision !== body.revision) throw failure(409,'El horario cambió. Vuelve a abrir el bloque.');
  if (source.date < today()) throw failure(400,'Selecciona un bloque a partir de hoy.');
  if (['room','day','start','end'].every(field => source[field] === proposal[field])) {
    throw failure(400,'Cambia el aula, el día o la hora antes de enviar.');
  }
  const id = randomUUID();
  await db.run('INSERT INTO reports (id,schedule_id,week,role,contact,message,source,proposal,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    id,source.id,week,body.role,text(body.contact ?? '',120),text(body.message ?? '',600),
    JSON.stringify(source),JSON.stringify(proposal),new Date().toISOString());
  return publicStatus(await findReport(db,id));
}

export async function reportStatus(db, id) {
  const report = await findReport(db,id);
  if (!report) throw failure(404,'No se encontró ese reporte.');
  return publicStatus(report);
}

export async function listReports(db, status, offset) {
  const rows = await db.all('SELECT * FROM reports WHERE status=? ORDER BY created_at DESC,id LIMIT 51 OFFSET ?',status,offset);
  const totals = await db.all('SELECT status,COUNT(*) AS total FROM reports GROUP BY status');
  const counts = {pending:0,approved:0,rejected:0};
  for (const row of totals) counts[row.status] = Number(row.total);
  return {reports:rows.slice(0,50).map(reportFromRow),more:rows.length>50,counts};
}

export async function reviewReport(db, id, body, readSlot) {
  const report = await findReport(db,id);
  if (!report) throw failure(404,'No se encontró ese reporte.');
  if (report.status !== 'pending') throw failure(409,'Este reporte ya fue revisado.');
  const status = body?.status;
  if (!['approved','rejected'].includes(status)) throw failure(400,'Elige aprobar o rechazar.');
  const decision = text(body.decision ?? '',600);
  let reviewedAt = Date.now();
  let proposal = report.proposal;
  if (status === 'approved') {
    proposal = proposalFor(body.proposal ?? proposal,readSlot,report.week);
    const calendar = await getCalendar(db);
    const current = scheduleAt(calendar,report.week).find(block => block.id === report.schedule_id);
    if (!current || current.revision !== report.source.revision) throw failure(409,'El horario cambió después del reporte. Revisa el bloque vigente.');
    if (current.date < today()) throw failure(409,'La fecha de la clase reportada ya pasó.');
    if (['room','day','start','end'].every(field => current[field] === proposal[field])) {
      throw failure(400,'El aula, día y horas coinciden con el horario actual.');
    }
    reviewedAt = calendar.changes.reduce((latest,change) => Math.max(latest,Date.parse(change.reviewed_at)+1),reviewedAt);
    calendar.changes.push({id,schedule_id:current.id,week:report.week,proposal});
    calendar.changes.sort((a,b) => a.week.localeCompare(b.week));
    assertAvailable(calendar,current.id,report.week,proposal.kind === 'once');
    await db.run('INSERT INTO changes (action,schedule_id,before_json,after_json) VALUES (?,?,?,?)',
      'report-approved',current.id,JSON.stringify(current),JSON.stringify({week:report.week,...proposal}));
  }
  await db.run('UPDATE reports SET status=?, proposal=?, reviewed_at=?, decision=? WHERE id=?',
    status,JSON.stringify(proposal),new Date(reviewedAt).toISOString(),decision,id);
  return publicStatus(await findReport(db,id));
}
