import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mentions,searchSubjects} from './public/courses.js';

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
