import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createAtlas } from './server.js';

const password='contraseña-local-de-prueba';
async function login(base) {
  const response=await fetch(base+'session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});
  assert.equal(response.status,200);
  return response.headers.get('set-cookie').split(';')[0];
}

test('busca aulas, docentes, materias y bloques vigentes por día y hora', async t => {
  const server = createAtlas({database:':memory:',seed:false,password});
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:'+server.address().port+'/api/';
  const search = async (q, scope) => {
    const response = await fetch(base+'search?'+new URLSearchParams({q,scope}));
    assert.equal(response.status,200);
    return response.json();
  };
  const saved = await fetch(base+'schedules',{
    method:'POST', headers:{'Content-Type':'application/json',Cookie:await login(base)},
    body:JSON.stringify({room:'P4-A1',day:3,start:'08:00',end:'10:00',code:'INF-111',subject:'Programación I',teacher:'Lucía Pérez',group:'A'})
  });
  assert.equal(saved.status,201);
  const {id} = await saved.json();
  assert.deepEqual((await search('p4a1','rooms')).rooms,['P4-A1']);
  assert.equal((await search('perez','teachers')).schedules[0].id,id);
  assert.equal((await search('programacion inf111','subjects')).schedules[0].id,id);
  assert.equal((await search('miercoles 9:00','times')).schedules[0].id,id);
  assert.equal((await search('miercoles 08:00-10:00','times')).schedules[0].id,id);
  assert.equal((await search('miercoles 10:00','times')).schedules.length,0);
  assert.equal((await search('perez miercoles 8:00','all')).schedules[0].id,id);
  assert.equal((await search('perez','subjects')).schedules.length,0);
});

test('horario compartido: valida cruces y versiones, persiste y guarda cambios', async t => {
  const dir = mkdtempSync(join(tmpdir(),'atlas-test-'));
  const database = join(dir,'atlas.sqlite');
  let server, cookie;
  async function start() {
    server = createAtlas({database,seed:false,password});
    await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
    cookie=await login('http://127.0.0.1:'+server.address().port+'/api/');
  }
  async function stop() {
    await new Promise((resolve,reject) => server.close(e => e?reject(e):resolve()));
    await server.storageClosed;
    server = null;
  }
  t.after(async () => { if(server) await stop(); rmSync(dir,{recursive:true,force:true}); });
  const request = (path,method='GET',body) => fetch('http://127.0.0.1:'+server.address().port+'/api/schedules'+path,{
    method, headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)
  });
  const slot = {room:'P4-A1',day:1,start:'08:00',end:'10:00',code:'INF-111',subject:'Programación I',teacher:'Docente de prueba',group:'A'};

  await start();
  assert.equal((await request('','POST',{...slot,room:'P4-E'})).status,400);
  assert.equal((await request('','POST',{...slot,end:'08:00'})).status,400);
  const created = await request('','POST',slot);
  assert.equal(created.status,201);
  const {id,version}=await created.json();
  assert.equal((await request('','POST',{...slot,start:'09:00',end:'11:00'})).status,409);
  assert.equal((await request('','POST',{...slot,start:'10:00',end:'11:00'})).status,201);
  await stop();

  await start();
  const list = await (await request('?room=P4-A1')).json();
  assert.equal(list.length,2);
  assert.equal(list[0].teacher,slot.teacher);
  const edited=await request('/'+id,'PUT',{...slot,teacher:'Docente actualizado',version});
  assert.equal(edited.status,200);
  assert.equal((await request('/'+id,'PUT',{...slot,version})).status,409);
  assert.equal((await request('/'+id,'DELETE',{version})).status,409);
  assert.equal((await request('/'+id,'DELETE',{version:version+1})).status,200);
  assert.equal((await (await request('?room=P4-A1')).json()).length,1);
  await stop();

  const db = new DatabaseSync(database,{readOnly:true});
  try {
    const history=db.prepare('SELECT action, before_json FROM changes WHERE schedule_id=? ORDER BY seq').all(id);
    assert.deepEqual(history.map(r=>r.action),['create','edit','delete']);
    assert.equal(JSON.parse(history[2].before_json).teacher,'Docente actualizado');
  } finally { db.close(); }
});
