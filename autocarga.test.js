
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAtlas } from './server.js';

async function openAndCloseAtlas(database) {
  const server = createAtlas({ database });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });

  await new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  });
}

test('precarga 2/2026 en base nueva una sola vez y conserva modificaciones', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-auto-test-'));

  t.after(() => rmSync(dir, {
    recursive: true,
    force: true,
    maxRetries: 10,
    retryDelay: 200
  }));

  const database = join(dir, 'atlas.sqlite');

  await openAndCloseAtlas(database);

  let db = new DatabaseSync(database);
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schedules').get().n, 309);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schedules WHERE demo=1').get().n, 0);

    const first = db.prepare('SELECT id FROM schedules ORDER BY id LIMIT 1').get().id;

    db.prepare('UPDATE schedules SET teacher=? WHERE id=?')
      .run('Docente editado', first);
  } finally {
    db.close();
  }

  await openAndCloseAtlas(database);

  db = new DatabaseSync(database);
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM schedules').get().n, 309);
    assert.equal(
      db.prepare('SELECT teacher FROM schedules ORDER BY id LIMIT 1').get().teacher,
      'Docente editado'
    );
  } finally {
    db.close();
  }
});
