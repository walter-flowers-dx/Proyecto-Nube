import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openStorage } from '../storage.js';

const database = process.env.ATLAS_DB || resolve(import.meta.dirname,'../data/atlas.sqlite');
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw Error('Configura DATABASE_URL con una base PostgreSQL vacía.');

const source = new DatabaseSync(database,{readOnly:true});
let schedules, history, reports;
try {
  source.exec('BEGIN');
  schedules=source.prepare('SELECT * FROM schedules').all();
  history=source.prepare('SELECT * FROM changes ORDER BY seq').all();
  reports=source.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='reports'").get() ?
    source.prepare('SELECT * FROM reports').all() : [];
  source.exec('COMMIT');
} finally {
  source.close();
}

const target = openStorage({databaseUrl,seed:false});
try {
  await target.write(async db => {
    if ((await db.all('SELECT id FROM schedules UNION ALL SELECT id FROM reports UNION ALL SELECT schedule_id FROM changes LIMIT 1')).length) {
      throw Error('La base de destino ya contiene datos. Usa una base PostgreSQL vacía.');
    }
    for (const r of schedules) {
      await db.run('INSERT INTO schedules (id,room,day,start,"end",code,subject,teacher,"group",demo,version) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        r.id,r.room,r.day,r.start,r.end,r.code,r.subject,r.teacher,r.group,r.demo,r.version);
    }
    for (const r of history) {
      const at=r.at.includes('T')?r.at:r.at.replace(' ','T')+'Z';
      await db.run('INSERT INTO changes (at,action,schedule_id,before_json,after_json) VALUES (?,?,?,?,?)',
        at,r.action,r.schedule_id,r.before_json,r.after_json);
    }
    for (const r of reports) {
      await db.run('INSERT INTO reports (id,schedule_id,week,role,contact,message,source,proposal,status,created_at,reviewed_at,decision) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
        r.id,r.schedule_id,r.week,r.role,r.contact,r.message,r.source,r.proposal,r.status,r.created_at,r.reviewed_at,r.decision);
    }
  });
  console.log(`Migrados ${schedules.length} horarios, ${history.length} movimientos y ${reports.length} reportes.`);
} finally {
  await target.close();
}
