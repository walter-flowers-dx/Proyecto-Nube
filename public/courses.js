import {mentionsA} from './curriculum-a.js';
import {mentionsB} from './curriculum-b.js';

// Transcrito de los siete planes adjuntos, resolución HCU 533/2022.
// Los requisitos y los casilleros genéricos de electivas no son asignaturas del catálogo.
const common=[
 ['INF-111','Programación I',1],['INF-112','Fundamentos digitales',1],
 ['INF-113','Programación web I',1],['INF-114','Álgebra',1],
 ['INF-115','Cálculo I',1],['INF-116','Física',1],
 ['INF-121','Programación II',2],['INF-122','Programación web II',2],
 ['INF-123','Electrónica general I',2],['INF-124','Estadística I',2],
 ['INF-125','Álgebra lineal',2],['INF-126','Cálculo II',2],
 ['INF-131','Programación III',3],['INF-132','Base de datos I',3],
 ['INF-133','Programación web III',3],['INF-134','Estadística II',3],
 ['INF-135','Sistemas operativos',3],['TRA-136','Metodología de la investigación',3],
];
const variants={
 redes:{'INF-135':['TIC-135','Introducción a las redes y telecomunicaciones',3]},
 industrial:{'INF-135':['IID-135','Electrónica general II',3]},
 computacion:{'INF-116':['INF-117','Matemática discreta',1]},
 datos:{'INF-116':['INF-117','Matemática discreta',1],'INF-135':['DAT-135','Cálculo III',3]},
};
export const mentions=[...mentionsA,...mentionsB];
const commonCodes=new Set(common.filter(([code])=>mentions.every(mention=>!variants[mention.base]?.[code])).map(([code])=>code));
const subjects=mentions.flatMap(mention=>[
 ...common.map(row=>variants[mention.base]?.[row[0]] || row),...mention.subjects,
].map(([code,name,semester,section])=>({
 id:mention.id+':'+code,mention:mention.id,mentionName:mention.name,code,name,semester,
 section:section || 'Semestre '+semester,shared:commonCodes.has(code),
})));
const normalize=value=>String(value).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();

export function searchSubjects(mentionId,query){
 const terms=normalize(query).split(' ').filter(Boolean),seen=new Set();
 const sharedOnly=mentionId==='common';
 return subjects.filter(subject=>{
  if(sharedOnly && !subject.shared)return false;
  if(!sharedOnly && mentionId && subject.mention!==mentionId)return false;
  const key=subject.code+'|'+subject.name+'|'+subject.section;
  if((!mentionId || sharedOnly) && seen.has(key))return false;
  const text=normalize(subject.code+' '+subject.code.replace('-','')+' '+subject.name);
  if(!terms.every(term=>text.includes(term)))return false;
  seen.add(key);return true;
 });
}
