import {searchSubjects} from './courses.js';

// Cambios del pensum actualizado para siglas de los horarios 2/2026 (HCF 1066/2026).
const names2026 = {
  'COM-322':'Base de datos II',
  'DAT-242':'Métodos numéricos I',
  'DAT-261':'Procedimiento de lenguaje natural',
  'DAT-318':'Simulación de sistemas',
  'DAT-319':'Programación de dispositivos móviles I',
  'DAT-321':'Seguridad de la información',
  'INF-247':'Cálculo III',
  'INF-251':'Ingeniería de software I',
  'INF-254':'Programación de dispositivos móviles II',
  'INF-262':'Base de datos III',
  'INF-265':'Seguridad de la información',
  'INF-266':'Taller de Proyecto',
  'INF-311':'Minería de datos',
  'INF-312':'Bioinformática',
  'INF-314':'Inglés técnico',
  'INF-318':'Computación en la nube',
  'INF-320':'Auditoría de sistemas',
  'INF-333':'Redes II',
  'INF-335':'Inteligencia artificial',
  'INF-337':'Emprendimiento e innovación tecnológica',
  'INF-384':'Taller de Graduación I',
  'SEG-244':'Seguridad de la información',
  'SEG-253':'Seguridad de base de datos',
  'SEG-312':'Redes de comunicación II',
  'SEG-381':'Gestión de riesgos en seguridad de la información',
  'SEG-383':'Gestión de activos de información',
  'SIS-245':'Sistemas de información',
  'SIS-372':'Computación en la nube',
  'SIS-373':'Organización y métodos',
  'TIC-246':'Sistemas operativos',
  'TIC-322':'Ingeniería de sistemas',
  'TIC-323':'Servicios en la nube',
  'TIC-381':'Administración de centro de datos y de red'
};
const catalogNames = new Map(searchSubjects('','').map(({code,name})=>[code,name]));
const reference = /^([A-Z]+-\d+)(?:\s+([A-Z](?:,\s*[A-Z])*))?$/;
const normalizeCode = value => value.toUpperCase().replace(/[\s-]/g,'');

export function scheduledSubject({id,subject,code,group}) {
  const encoded = /^(Auxiliar|Materia compartida): (.+)$/.exec(subject);
  const refs = encoded?.[2].split('/').map(value=>reference.exec(value.trim()));
  const hasReferences = refs?.every(Boolean);
  const list = hasReferences ? refs.map(([,code,group=''])=>({code,group})) : [{code,group}];
  const generated = /^foto-2026-2-\d+$/.test(id) && subject===catalogNames.get(code);
  const isCodeOnly = code && normalizeCode(subject.replace(/^Asignatura\s+/i,''))===normalizeCode(code);
  if (!hasReferences && !generated && !isCodeOnly) {
    return {title:subject, subjects:[{code,group,name:subject}]};
  }
  const ambiguous = list.some(item=>normalizeCode(item.code)==='INF244') &&
    !list.some(({code})=>code==='INF-252' || code==='COM-322');
  const subjects = list.map(item=>{
    const key = normalizeCode(item.code).replace(/(\d+)$/,'-$1');
    // INF-244 tiene dos nombres. Las equivalencias del mismo bloque identifican Base de datos II.
    const name = key==='INF-244' ?
      (ambiguous?'Introducción a la robótica / Base de datos II':'Base de datos II') :
      names2026[key] || catalogNames.get(key) || item.code;
    return {...item,name};
  });
  const title = [...new Set(subjects.map(item=>item.name))].join(' / ');
  return {title:(encoded?.[1]==='Auxiliar'?'Auxiliar de ':'')+title, subjects,
    ...(ambiguous?{note:'La sigla INF-244 tiene dos nombres según la mención.'}:{})};
}
