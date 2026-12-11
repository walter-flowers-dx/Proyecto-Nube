import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mentions,searchSubjects} from './public/courses.js';
import {scheduledSubject} from './public/scheduled-subjects.js';
import {loadPhotoRecords} from './scripts/horarios-data.js';

test('catálogo por mención: materias comunes, variantes, siglas y nombres',()=>{
 assert.equal(mentions.length,7);
 for(const mention of mentions){
  const entries=searchSubjects(mention.id,'');
  assert.ok(entries.length>40,mention.name);
  assert.equal(new Set(entries.map(e=>e.code)).size,entries.length,'Siglas únicas en '+mention.id);
  for(const entry of entries){assert.ok(entry.code);assert.ok(entry.name.length<=100,entry.name);}
  assert.ok(entries.some(e=>e.code==='INF-111'&&e.name==='Programación I'));
 }
 assert.ok(searchSubjects('datos','aprendizaje profundo').some(e=>e.code==='DAT-264'));
 assert.ok(searchSubjects('seguridad','criptografia').some(e=>e.code==='SEG-246'));
 assert.ok(searchSubjects('redes','TIC247').some(e=>e.name==='Laboratorio de redes'));
 assert.ok(searchSubjects('computacion','INF117').some(e=>e.name==='Matemática discreta'));
 assert.ok(!searchSubjects('software','INF117').length);
 assert.ok(searchSubjects('industrial','IID135').some(e=>e.name==='Electrónica general II'));
 assert.ok(searchSubjects('datos','DAT135').some(e=>e.name==='Cálculo III'));
 assert.equal(searchSubjects('','INF111').length,1,'Comunes sin duplicar en todas las menciones');
 assert.deepEqual(searchSubjects('sistemas','materia inexistente'),[]);
});

test('formación común separada de las siete menciones',()=>{
 const common=searchSubjects('common','');
 assert.deepEqual(common.map(s=>s.code),[
  'INF-111','INF-112','INF-113','INF-114','INF-115',
  'INF-121','INF-122','INF-123','INF-124','INF-125','INF-126',
  'INF-131','INF-132','INF-133','INF-134','TRA-136',
 ]);
 assert.equal(searchSubjects('common','INF117').length,0);
 assert.equal(searchSubjects('common','INF116').length,0);
 assert.equal(searchSubjects('common','programacion').length,6);
});

test('el pensum 2026 resuelve las siglas de la base de horarios existente',()=>{
 const records=loadPhotoRecords();
 const find=(code,subject)=>records.find(entry=>entry.code===code && (subject===undefined || entry.subject===subject));
 assert.equal(scheduledSubject(find('INF-266')).title,'Taller de Proyecto');
 assert.equal(scheduledSubject(find('INF-384')).title,'Taller de Graduación I');
 assert.equal(scheduledSubject(find('INF-314')).title,'Inglés técnico');
 assert.match(scheduledSubject(find('INF-244','Introducción a la robótica')).note,/dos nombres según la mención/);
 assert.equal(scheduledSubject(find('INF-116','Auxiliar: INF-116 G,H')).subjects[0].group,'G,H');
 assert.deepEqual(scheduledSubject(find('INF-244','Materia compartida: INF-244 C/INF-252 C/COM-322 C')),{
  title:'Base de datos II',
  subjects:['INF-244','INF-252','COM-322'].map(code=>({code,group:'C',name:'Base de datos II'}))
 });
 assert.equal(scheduledSubject({...find('INF-314'),subject:'Actividad personalizada'}).title,'Actividad personalizada');
 assert.ok(records.every(record=>scheduledSubject(record).subjects.every(item=>item.name && item.name!==item.code)));
});
