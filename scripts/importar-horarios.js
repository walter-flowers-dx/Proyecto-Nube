/** Importación manual y no destructiva de horarios 2/2026.
 * Detén el servidor y realiza una copia de seguridad antes de usarlo.
 * Los horarios del período 1/2026 NO se importan.
 */
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { insertPhotoRecords,loadPhotoRecords } from './horarios-data.js';

const project = resolve(import.meta.dirname, '..');
const dbFile = process.env.ATLAS_DB || resolve(project, 'data/atlas.sqlite');
if (dbFile !== ':memory:') mkdirSync(dirname(resolve(dbFile)),{recursive:true});
const db = new DatabaseSync(dbFile);
try {
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
   CREATE TABLE IF NOT EXISTS schedules (id TEXT PRIMARY KEY,room TEXT NOT NULL,day INTEGER NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,code TEXT NOT NULL,subject TEXT NOT NULL,teacher TEXT NOT NULL,"group" TEXT NOT NULL,demo INTEGER NOT NULL DEFAULT 0,version INTEGER NOT NULL DEFAULT 1);
   CREATE INDEX IF NOT EXISTS schedules_room_time ON schedules (room,day,start);
   CREATE TABLE IF NOT EXISTS changes (seq INTEGER PRIMARY KEY,at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,action TEXT NOT NULL,schedule_id TEXT NOT NULL,before_json TEXT,after_json TEXT);
   CREATE TABLE IF NOT EXISTS setup (id INTEGER PRIMARY KEY CHECK(id=1));`);
  db.exec('BEGIN IMMEDIATE');
  let result;
  try {
    result=insertPhotoRecords(db,loadPhotoRecords());
    db.prepare('INSERT OR IGNORE INTO setup (id) VALUES (1)').run();
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  console.log(`Importación 2/2026: ${result.created} horarios agregados, ${result.already} ya existentes; ${result.demoRemoved} ejemplos retirados.`);
  console.log(`Base de datos: ${dbFile}`);
} finally { db.close(); }
