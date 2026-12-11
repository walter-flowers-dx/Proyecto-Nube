import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAtlas } from './server.js';
import { atlasWeek, plusDays, today } from './schedule-changes.js';

async function checkReports(t, databaseUrl) {
  const dir=mkdtempSync(join(tmpdir(),'atlas-reports-'));
  const database=join(dir,'atlas.sqlite');
  const password='atlas-contraseña-de-prueba';
  const secret='atlas-clave-de-firma-de-prueba-de-32-caracteres';
  let server, base, cookie;
  async function start() {
    server=createAtlas({database,databaseUrl,seed:false,password,secret});
    await server.ready;
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    base='http://127.0.0.1:'+server.address().port+'/api/';
  }
  async function stop() {
    await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));
    await server.storageClosed;
    server=null;
  }
  t.after(async()=>{if(server) await stop();rmSync(dir,{recursive:true,force:true});});
  const request=(path,method='GET',data,authenticated=false,headers={})=>fetch(base+path,{
    method,headers:{'Content-Type':'application/json',...(authenticated?{Cookie:cookie}:{}),...headers},
    body:JSON.stringify(data)
  });
  const json=async (response,status=200)=>{
    const data=await response.json();
    assert.equal(response.status,status,JSON.stringify(data));
    return data;
  };

  await start();
  assert.equal((await fetch(new URL('/admin',base))).status,200);
  const week=plusDays(atlasWeek(),7);
  const next=plusDays(week,7);
  const list=async (room,date=week)=>json(await request('schedules?'+new URLSearchParams({room,week:date})));
  const original={room:'P4-A1',day:1,start:'08:00',end:'10:00',subject:'Programación de prueba',teacher:'Ana Pérez',code:'INF-111',group:'A'};
  const occupied={...original,room:'P4-A2',subject:'Otra materia'};
  assert.equal((await request('schedules','POST',original)).status,401);
  assert.equal((await request('admin/reports')).status,401);
  assert.equal((await request('session','POST',{password},false,{Origin:'https://externo.example'})).status,403);
  const session=await request('session','POST',{password});
  assert.equal(session.status,200);
  assert.match(session.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);
  cookie=session.headers.get('set-cookie').split(';')[0];
  await json(await request('schedules','POST',original,true),201);
  await json(await request('schedules','POST',occupied,true),201);
  const [slot]=await list(original.room);
  const reportData={scheduleId:slot.id,revision:slot.revision,week,day:1,start:'08:00',end:'10:00',
    room:occupied.room,role:'student',kind:'once',contact:'privado@example.test',message:'Aviso verbal'};
  const report=await json(await request('reports','POST',reportData),201);
  const teacher=await json(await request('reports','POST',{...reportData,role:'teacher',start:'11:00',end:'12:00'}),201);
  assert.equal(report.status,'pending');
  assert.equal((await list(original.room)).length,1);
  assert.equal((await list(occupied.room)).length,1);
  const queue=await json(await request('admin/reports','GET',undefined,true));
  assert.deepEqual(queue.counts,{pending:2,approved:0,rejected:0});
  assert.equal(queue.reports.find(item=>item.id===teacher.id).role,'teacher');
  assert.equal(queue.reports.find(item=>item.id===report.id).contact,reportData.contact);
  const decide=(item,body)=>request('admin/reports/'+item.id,'PATCH',body,true);
  assert.equal((await decide(report,{status:'approved'})).status,409);
  const approved=await json(await decide(report,{status:'approved',proposal:{...reportData,start:'10:00',end:'11:00'}}));
  assert.equal(approved.status,'approved');
  assert.equal((await decide(teacher,{status:'approved'})).status,409);
  await json(await decide(teacher,{status:'rejected',decision:'El cambio ya se publicó.'}));
  const status=await json(await request('reports/'+report.id));
  assert.equal(status.status,'approved');
  assert.equal(Object.hasOwn(status,'contact'),false);
  assert.equal(Object.hasOwn(status,'message'),false);
  assert.equal((await list(original.room)).length,0);
  assert.equal((await list(occupied.room)).find(item=>item.id===slot.id).change,'once');
  assert.equal((await list(original.room,next)).length,1);
  const weekly=await json(await request('reports','POST',{...reportData,role:'teacher',kind:'weekly',week:next,start:'11:00',end:'12:00'}),201);
  await json(await decide(weekly,{status:'approved'}));
  await stop();
  await start();
  const future=plusDays(next,7);
  assert.equal((await list(original.room,future)).length,0);
  assert.equal((await list(occupied.room,future)).find(item=>item.id===slot.id).change,'weekly');
  const search=await json(await request('search?'+new URLSearchParams({q:'P4-A2 lunes 11:00',scope:'times',week:future})));
  assert.equal(search.schedules[0].id,slot.id);
  const rejected=await json(await request('reports/'+teacher.id));
  assert.equal(rejected.status,'rejected');
  assert.match(rejected.decision,/publicó/);
  const reviewed=await json(await request('admin/reports?status=approved','GET',undefined,true));
  assert.deepEqual(reviewed.counts,{pending:0,approved:2,rejected:1});

  const date=today();
  const thisWeek=atlasWeek(date);
  const day=new Date(date+'T00:00:00Z').getUTCDay() || 7;
  const sameDay={...original,room:'P4-A3',day};
  await json(await request('schedules','POST',sameDay,true),201);
  const [todaySlot]=await list(sameDay.room,thisWeek);
  assert.equal(todaySlot.date,date);
  const sameDayReport=await json(await request('reports','POST',{
    scheduleId:todaySlot.id,revision:todaySlot.revision,week:thisWeek,
    room:sameDay.room,day,start:'10:00',end:'12:00',role:'teacher',kind:'once'
  }),201);
  await json(await decide(sameDayReport,{status:'approved'}));
  const [changedToday]=await list(sameDay.room,thisWeek);
  assert.equal(changedToday.date,date);
  assert.equal(changedToday.start,'10:00');
  assert.equal(changedToday.change,'once');
}

test('reportes privados, revisión, cruces y publicación por semana en SQLite',t=>checkReports(t));
test('el mismo flujo persiste en PostgreSQL',{skip:!process.env.ATLAS_TEST_DATABASE_URL},
  t=>checkReports(t,process.env.ATLAS_TEST_DATABASE_URL));
