// Coordenadas esquemáticas tomadas de los letreros. x: izquierda–derecha; z: arriba–abajo.
export const categories = {
  aula: { name: 'Aulas', singular: 'Aula', color: '#82bd9f', ink: '#255643', icon: 'school', schedules: true },
  lab: { name: 'Laboratorios', singular: 'Laboratorio', color: '#9baae4', ink: '#3d4d89', icon: 'monitor', schedules: true },
  comun: { name: 'Espacios comunes', singular: 'Espacio común', color: '#efc67b', ink: '#684710', icon: 'people' },
  oficina: { name: 'Oficinas', singular: 'Oficina', color: '#dba497', ink: '#713e34', icon: 'briefcase' },
  servicio: { name: 'Servicios', singular: 'Servicio', color: '#becbd1', ink: '#405866', icon: 'layers' },
};
const rect = (x, z, w, d) => [[x,z],[x+w,z],[x+w,z+d],[x,z+d]];
const room = (letter, name, type, shape, code = '', short = name) => ({
  letter, name, type, code, short, points: Array.isArray(shape[0]) ? shape : rect(...shape),
});
const a = (letter, number, shape, extra = '') => room(letter, 'Aula '+number+extra, 'aula', shape, 'A'+number, 'Aula '+number);
const l = (letter, number, shape) => room(letter, 'Laboratorio '+number, 'lab', shape, 'L'+number, 'Lab. '+number);
const o = (letter, name, shape, short) => room(letter,name,'oficina',shape,'',short);
const c = (letter, name, shape, short, code = '') => room(letter,name,'comun',shape,code,short);
const s = (letter, name, shape) => room(letter,name,'servicio',shape);
const common = (lift, stair) => [
  s('A','Shaft',[21.1,11,2.9,1]),
  { ...s(lift,'Ascensor',[22.4,12,1.6,3.4]), extra: [rect(18.7,17.4,1.45,2.05)] },
  s(stair,'Gradas',[20.15,17.4,2.2,3.35]),
];
const triangle = [[12.5,12],[18.7,12],[18.7,17.4]];
const voidArea = rect(14.1,7.1,4.6,4.9);
const main = [[0,0],[24,0],[24,15.4],[22.35,15.4],[22.35,20.75],[20.15,20.75],[20.15,19.45],[18.7,19.45],[18.7,17.4],[12.5,12],[0,12]];
const wing = [[0,0],[24,0],[24,12],[29.9,12],[29.9,19.45],[22.35,19.45],[22.35,20.75],[20.15,20.75],[20.15,19.45],[18.7,19.45],[18.7,17.4],[12.5,12],[0,12]];
const low = [
  {
    id:'SS', name:'Subsuelo', subtitle:'Aulas y museo computacional',
    outline:[...main.slice(0,-2),[9.15,12],[9.15,15.2],[6.5,15.2],[6.5,12],[0,12]],
    rooms:[
      a('B',1,[15.1,6,8.9,6]), a('C',2,[15.1,0,8.9,6]),
      o('D','Oficina 1',[9.5,0,3.35,3.25]), a('E',3,[0,0,9.5,5.8]),
      a('F',4,[[0,5.8],[9.5,5.8],[9.5,8.9],[6.5,8.9],[6.5,12],[0,12]]),
      c('G','Museo Computacional',[[9.15,12],[18.7,12],[18.7,17.4]],'Museo'),
      s('A','Shaft',[[18.7,12],[21.1,12],[18.7,13.5]]),
      {...s('H','Ascensor',[22.4,12,1.6,3.4]),extra:[rect(18.7,17.4,1.45,2.05)]},
      {...s('I','Gradas',[20.15,17.4,2.2,3.35]),extra:[rect(12.85,0,2.25,3.25),rect(6.5,12,2.65,3.2)]},
    ],
  },
  {
    id:'PB', name:'Planta baja', subtitle:'Acceso principal y biblioteca', outline:main,
    rooms:[
      o('B','Oficina de Seguridad',[19,8,5,3.25],'Seguridad'),
      c('C','Biblioteca',[[8.5,0],[24,0],[24,8],[13.5,8],[13.5,9.35],[8.5,9.35]]),
      a('D',1,[0,0,8.5,3.8]), c('E','Sala de Docentes',[0,3.8,6.6,2.45],'Docentes'),
      a('F',2,[[0,6.25],[6.6,6.25],[6.6,9.45],[6,9.45],[6,12],[0,12]]),
      ...common('G','H').map((r,i) => i === 0 ? {...r,points:rect(21.1,11.25,2.9,.75)} : r),
    ],
  },
  {
    id:'P1', name:'Piso 1', subtitle:'Aulas y centro de estudiantes', outline:main, hole:voidArea,
    rooms:[
      o('B','Of. Centro de Estudiantes 2',[21.1,7.1,2.9,3.9],'Estud. 2'),
      s('C','Baños',[19,0,5,4.8]), a('D',1,[7.55,0,11.45,5.45]), a('E',2,[0,0,7.55,5.45]),
      a('F',3,[[0,5.45],[6.35,5.45],[6.35,7.75],[7.75,7.75],[7.75,12],[0,12]]),
      o('G','Oficina',[7.75,7.1,6.35,4.9]), o('H','Of. Centro de Estudiantes 1',triangle,'Estud. 1'),
      ...common('I','J'),
    ],
  },
  {
    id:'P2', name:'Piso 2', subtitle:'Investigación y servicios académicos', outline:main, hole:voidArea,
    rooms:[
      o('B','Sala Data Center',[21.1,5.5,2.9,5.5],'Data Center'),
      o('C','Instituto de Investigación de Informática',[[15,0],[24,0],[24,5.5],[18.55,5.5],[18.55,2.75],[15,2.75]],'Investigación'),
      o('D','Kardex Académico',[[7.1,0],[15,0],[15,2.75],[18.55,2.75],[18.55,5.5],[7.1,5.5]],'Kardex'),
      o('E','Sala Docentes Cubículos-Investigadores',[0,0,7.1,12],'Docentes'),
      c('F','Sala Audiovisual',[7.1,7.1,7,4.9],'Audiovisual','AV'),
      o('G','Sala de Proyectos Investigación',triangle,'Proyectos'),
      ...common('H','I'),
    ],
  },
];
const upper = [
  {
    id:'P3', name:'Piso 3', subtitle:'Laboratorios y sala de lectura',
    rooms:[
      o('B','Of. 2 Sala de Mantenimiento',[21.1,7.1,2.9,3.9],'Mantenim.'),
      s('C','Baños',[19,0,5,4.7]),
      l('D',1,[14.2,0,4.8,5.05]), l('E',2,[6.15,0,8.05,5.05]),
      l('F',3,[0,0,6.15,12]), l('G',4,[6.15,7.1,7.95,4.9]),
      c('H','Sala de Lectura',triangle,'Lectura'), o('I','Oficina ITIC',[[24,12],[29.9,12],[29.9,19.45],[22.35,19.45],[22.35,15.4],[24,15.4]],'ITIC'),
      ...common('J','K'),
    ],
  },
  {
    id:'P4', name:'Piso 4', subtitle:'Aulas y laboratorio',
    rooms:[
      o('B','Oficina 2',[21.1,7.1,2.9,3.9]),
      s('C','Depósito',[21.6,5.4,2.4,1.7]), s('D','Cocina',[21.6,3.5,2.4,1.9]), s('E','Baños',[19.5,0,4.5,3.5]),
      a('F',1,[12.4,0,7.1,5.45]), l('G',1,[5.45,0,6.95,5.45]),
      a('H',2,[[0,0],[5.45,0],[5.45,5.45],[4.8,5.45],[4.8,7.1],[0,7.1]]),
      a('I',3,[0,7.1,4.8,4.9]), a('J',4,[4.8,7.1,9.3,4.9]),
      c('K','Sala de Docentes',triangle,'Docentes'), o('L','Oficina 1',[[24,12],[29.9,12],[29.9,19.45],[22.35,19.45],[22.35,15.4],[24,15.4]]),
      ...common('M','N'),
    ],
  },
  {
    id:'P5', name:'Piso 5', subtitle:'Aulas y dirección de carrera',
    rooms:[
      s('B','Depósito 1',[21.1,7.1,2.9,3.9]), s('C','Baños',[19.5,0,4.5,4.8]),
      a('D',1,[14.7,0,4.8,5.45],' Sala de Concejo'), a('E',2,[10.45,0,4.25,5.45]),
      a('F',3,[6.15,0,4.3,5.45]), l('G',1,[0,0,6.15,7.1]),
      a('H',4,[0,7.1,7.4,4.9]), a('I',5,[7.4,7.1,6.7,4.9]),
      c('J','Sala de Docentes',triangle,'Docentes'), o('K','Dirección de Carrera',[[24,12],[29.9,12],[29.9,19.45],[22.35,19.45],[22.35,15.4],[24,15.4]],'Dirección'),
      ...common('L','M'),
    ],
  },
  {
    id:'P6', name:'Piso 6', subtitle:'Auditorio y sala comedor',
    rooms:[
      s('B','Sala de Control',[21.1,8.9,2.9,2.1]), s('C','Cocina',[21.1,7.1,2.9,1.8]),
      s('D','Baños',[19.4,0,4.6,5.45]), s('E','Depósito 1',[17.65,0,1.75,5.45]),
      s('F','Depósito 2',[15.85,0,1.8,5.45]), s('G','Sala de Control',[14.1,0,1.75,5.45]),
      c('H','Auditorio',[0,0,14.1,12],'Auditorio','AUD'),
      o('I','Asociación Docentes',triangle,'Asociación'), c('J','Sala Comedor',[[24,12],[29.9,12],[29.9,19.45],[22.35,19.45],[22.35,15.4],[24,15.4]],'Comedor'),
      ...common('K','L'),
    ],
  },
].map(f => ({...f, outline:wing, hole:voidArea}));

export const floors = [...low,...upper].map(f => ({
  ...f, rooms: f.rooms.map(r => {
    const numbered=r.type==='aula' || r.type==='lab';
    return {...r, name:numbered?f.id+' '+r.name:r.name,
      short:numbered?f.id+' '+(r.type==='lab'?r.name:r.short):r.short,
      floor:f.id, id:f.id+'-'+(r.code || r.letter), bookable: !!r.code};
  }),
}));
export const rooms = floors.flatMap(f => f.rooms);
export const dayNames = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'];
export const examples = [
  ['P4-A1',1,'08:00','10:00','INF-111','Programación I','Docente de ejemplo','A'],
  ['P4-A1',1,'10:00','12:00','INF-121','Programación II','Docente de ejemplo','B'],
  ['P4-A1',1,'14:00','16:00','MAT-114','Matemática Discreta I','Docente de ejemplo','A'],
  ['P4-A1',3,'08:00','10:00','INF-111','Programación I','Docente de ejemplo','A'],
  ['P4-A1',4,'10:00','12:00','INF-121','Programación II','Docente de ejemplo','B'],
  ['P3-L1',2,'09:00','11:00','INF-113','Laboratorio de Computación','Docente de ejemplo','A'],
  ['PB-A1',1,'09:00','11:00','','Introducción a la Informática','Docente de ejemplo','A'],
];
