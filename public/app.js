import { categories, floors, rooms, dayNames } from './plans.js';
import {setupSubjectPicker} from './subject-picker.js';
import {api, esc, formatDate, setupReports, shiftDate} from './reports.js';
import {scheduledSubject} from './scheduled-subjects.js';

const $ = id => document.getElementById(id);
const icons = {
  search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  building:'<path d="M3 21h18M6 21V3h12v18m-8-14h.01M14 7h.01m-4 4h.01m4 0h.01m-4 4h.01m4 0h.01m-3 6v-3h2v3"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 0 1 14 0Z"/><circle cx="12" cy="10" r="2.25"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  target:'<circle cx="12" cy="12" r="6.5"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="1"/>',
  mouse:'<rect x="7" y="3" width="10" height="18" rx="5"/><path d="M12 7v3"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  back:'<path d="m10 5-7 7 7 7M3 12h18"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 11h18m-13 5h2m4 0h2"/>',
  school:'<path d="m2 10 10-5 10 5-10 5-10-5Zm4 2v5c3 3 9 3 12 0v-5m4-2v5"/>',
  monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12l9 2 9-2"/>',
  report:'<path d="M4 4h16v12H9l-5 4V4Zm4 4h8m-8 4h5"/>',
  trash:'<path d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3m-5 3v6m4-6v6"/>',
};
const icon = name => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name] || '')+'</svg>';
for(const el of document.querySelectorAll('[data-icon]')) el.innerHTML=icon(el.dataset.icon);
const roomById = new Map(rooms.map(r=>[r.id,r]));
const floorById = new Map(floors.map(f=>[f.id,f]));
const daysShort = ['Lu','Ma','Mi','Ju','Vi','Sá','Do'];
const editDialog=$('edit-dialog'), form=$('edit-form'), search=$('search');
const subjectDialog=$('subject-dialog');
const subjectPicker=setupSubjectPicker(form);
const campusDate=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/La_Paz'}).format(new Date());
const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay() || 7;
const date=campusDate();
let week=shiftDate(date,1-weekday(date)), admin=false;
let floor=floorById.get('PB'), room=null, day=weekday(date), mode='building', flat=false, viewer, viewerFailed=false;
let schedules=[], loadState='loading', serial=0, editRoom, editEntry, saving=false, toastTimer, lastFocus, panelOpen=false;
let selectedEntry;
const dot = (type) => '<span class="dot" style="--tone:'+categories[type].color+'"></span>';
form.elements.day.innerHTML=dayNames.map((name,i)=>'<option value="'+(i+1)+'">'+name+'</option>').join('');

const reports=setupReports({
  onSession:active=>{if(admin!==active){admin=active;renderBody();}},
  onEdit:openEdit
});
async function loadSchedule() {
  const request=++serial;
  if(!room?.bookable || mode==='building') return;
  try {
    const data=await api('/api/schedules?'+new URLSearchParams({room:room.id,week}));
    if(request!==serial) return;
    schedules=data;loadState='ready';
  } catch {
    if(request!==serial) return;
    loadState='error';
  }
  renderBody();
}

const changeLabel = entry => entry.change==='once'?'Cambio puntual':'Horario actualizado';
const slotTime = entry => entry.start+'–'+entry.end;

function scheduleGrid() {
  const today=campusDate();
  const tabs=dayNames.map((name,i)=>'<button class="day-tab" data-day="'+(i+1)+'" aria-label="Ir a '+name+'" type="button">'+daysShort[i]+'</button>').join('');
  const columns=dayNames.map((name,i)=>{
    const date=shiftDate(week,i);
    return '<th scope="col" data-column="'+(i+1)+'"'+(date===today?' aria-current="date"':'')+'>'+
      name+'<small>'+formatDate(date)+'</small></th>';
  }).join('');
  const entriesByStart=new Map();
  for(const entry of schedules) {
    if(!entriesByStart.has(entry.start)) entriesByStart.set(entry.start,[]);
    entriesByStart.get(entry.start).push(entry);
  }
  const rows=[...entriesByStart.keys()].sort().map(start=>'<tr><th scope="row">'+esc(start)+'</th>'+
    dayNames.map((_,i)=>'<td>'+entriesByStart.get(start).filter(entry=>entry.day===i+1).map(classBlock).join('')+'</td>').join('')+
    '</tr>').join('');
  return '<div class="day-tabs" role="group" aria-label="Ir a un día">'+tabs+'</div>'+
    '<div class="schedule-grid" role="region" aria-labelledby="schedule-title" tabindex="0">'+
    '<table aria-labelledby="schedule-title"><thead><tr><th scope="col">Hora</th>'+columns+'</tr></thead><tbody>'+rows+'</tbody></table></div>';
}

function classBlock(entry) {
  const tone=[...(entry.code || entry.subject)].reduce((hash,char)=>(hash*31+char.codePointAt(0))%5,0);
  const badges=[entry.demo?'Ejemplo':'',entry.change?changeLabel(entry):''].filter(Boolean);
  const {title,subjects}=scheduledSubject(entry);
  const code=subjects.map(({code,group})=>[code,group].filter(Boolean).join(' ')).filter(Boolean).join(' / ');
  return '<button type="button" class="class-block tone-'+tone+'" data-entry="'+esc(entry.id)+'" aria-haspopup="dialog">'+
    '<span class="class-time">'+esc(slotTime(entry))+'<span class="visually-hidden">, '+dayNames[entry.day-1]+'</span></span>'+
    '<strong>'+esc(title)+'</strong>'+(code?'<small>'+esc(code)+'</small>':'')+
    badges.map(label=>'<em>'+label+'</em>').join('')+'</button>';
}

function scheduleMarkup() {
  const note=schedules.some(e=>e.demo)?'<p class="schedule-note">'+icon('info')+'<span>Los bloques de ejemplo están marcados.</span></p>':'';
  let content=schedules.length?scheduleGrid():'<div class="empty" role="status">Sin horarios para esta semana.</div>';
  if(loadState==='loading') content='<div class="empty" role="status">Cargando horarios…</div>';
  if(loadState==='error') content='<div class="empty"><strong role="alert">No se pudieron cargar los horarios.</strong><button type="button" class="secondary" id="retry">Reintentar</button></div>';
  return '<div class="section-head"><h3 id="schedule-title">Horario semanal</h3>'+
    '<div class="week-nav" role="group" aria-label="Semana del horario">'+
    '<button type="button" class="icon-button" data-week="-7" title="Semana anterior" aria-label="Semana anterior">'+icon('back')+'</button>'+
    '<span>'+formatDate(week)+' – '+formatDate(shiftDate(week,6))+'</span>'+
    '<button type="button" class="icon-button week-next" data-week="7" title="Semana siguiente" aria-label="Semana siguiente">'+icon('back')+'</button></div></div>'+
    content+note+
    (admin?'<button id="add-entry" class="primary add-button" type="button"'+(loadState==='loading'?' disabled':'')+'>'+icon('plus')+' Agregar horario base</button>':'');
}
function roomList(wasOpen) {
  return '<details class="room-list"'+(wasOpen?' open':'')+'><summary><span>'+icon('chevron')+(room?'Cambiar ambiente':'Ambientes del piso')+'</span><small>'+floor.rooms.length+'</small></summary>'+
    '<div class="room-options">'+[...floor.rooms].sort((a,b)=>Number(b.bookable)-Number(a.bookable)||a.name.localeCompare(b.name,'es',{numeric:true})).map(r=>
      '<button type="button" class="room-option" data-room="'+r.id+'" aria-current="'+(r.id===room?.id)+'">'+dot(r.type)+
      '<span class="room-option-name">'+esc(r.name)+'</span>'+(r.id===room?.id?'<span class="room-selected-mark" aria-label="Seleccionado">'+icon('check')+'</span>':'')+'</button>').join('')+'</div></details>';
}
function renderBody() {
  const host=$('side-body'), focused=host.contains(document.activeElement)?document.activeElement:null;
  const grid=host.querySelector('.schedule-grid');
  const scrollLeft=grid?.scrollLeft ?? 0;
  if(mode==='building') {
    host.replaceChildren();
    return;
  }
  const open=host.querySelector('details')?.open ?? !room;
  const text=room?.bookable?scheduleMarkup():room?'<div class="empty"><strong>Ambiente sin horario de clases</strong>Consulta otros espacios de este piso en la lista.</div>':'';
  host.innerHTML=text+roomList(open);
  const nextGrid=host.querySelector('.schedule-grid');
  if(nextGrid) nextGrid.scrollLeft=scrollLeft;
  if(grid && focused===grid) nextGrid?.focus({preventScroll:true});
  if(focused?.dataset.entry) host.querySelector('[data-entry="'+CSS.escape(focused.dataset.entry)+'"]')?.focus({preventScroll:true});
  if(focused?.dataset.day) host.querySelector('[data-day="'+focused.dataset.day+'"]')?.focus({preventScroll:true});
  if(focused?.dataset.week) host.querySelector('[data-week="'+focused.dataset.week+'"]')?.focus({preventScroll:true});
}
function renderHeader() {
  const host=$('side-header');
  if(mode==='building' || !room) {
    const title=mode==='building'?'¿A qué piso vamos?':floor.name;
    host.innerHTML='<div class="directory-heading"><h2>'+title+'</h2><span class="count-badge">'+(mode==='building'?floors.length:floor.rooms.length)+'</span></div>'+
      '<p class="room-location">'+(mode==='building'?'Explora los niveles de Informática.':esc(floor.subtitle))+'</p>';
    return;
  }
  const cat=categories[room.type];
  host.innerHTML='<div class="room-meta"><span class="room-kind">'+dot(room.type)+esc(cat.singular)+'</span><span class="room-code">'+esc(room.id)+'</span></div>'+
    '<div class="room-name"><h2>'+esc(room.name)+'</h2></div>'+
    '<p class="room-location">'+esc(floor.name)+' · Zona '+esc(room.letter)+' del plano</p>';
}

const svgPoints = points => points.map(p=>p.join(',')).join(' ');
function renderFlat() {
  const host=$('scene');
  host.querySelector('.flat-plan')?.remove();
  if(!flat || mode!=='floor') return;
  const shapes=floor.rooms.map(r=>{
    const xs=r.points.map(p=>p[0]),zs=r.points.map(p=>p[1]);
    const x=(Math.min(...xs)+Math.max(...xs))/2, z=(Math.min(...zs)+Math.max(...zs))/2;
    return '<g class="flat-room" role="button" tabindex="0" data-room="'+r.id+'" aria-label="'+esc(r.name)+'" aria-current="'+(r.id===room?.id)+'"><title>'+esc(r.name)+'</title>'+
      [r.points,...(r.extra||[])].map(p=>'<polygon points="'+svgPoints(p)+'" fill="'+categories[r.type].color+'"/>').join('')+
      (r.bookable||r.type!=='servicio'?'<text x="'+x+'" y="'+z+'" dy=".2" text-anchor="middle">'+esc(r.short)+'</text>':'')+'</g>';
  }).join('');
  host.insertAdjacentHTML('beforeend','<svg xmlns="http://www.w3.org/2000/svg" class="flat-plan" viewBox="-1.6 -2.5 34 26" aria-label="Plano esquemático de '+esc(floor.name)+'">'+
    '<polygon fill="#dfdfd2" stroke="#7d8c7d" stroke-width=".15" points="'+svgPoints(floor.outline)+'"/>'+
    (floor.hole?'<polygon fill="#b0beb2" points="'+svgPoints(floor.hole)+'"/>':'')+shapes+'</svg>');
}

$('floor-buttons').innerHTML=[...floors].reverse().map(f=>'<button class="floor-btn" type="button" data-floor="'+f.id+'" aria-label="'+f.name+'" title="'+f.name+'">'+f.id.replace(/^P(\d)$/,'$1')+'</button>').join('');
function renderMap() {
  document.querySelector('.shell').dataset.view=mode;
  document.querySelector('.shell').dataset.panel=String(panelOpen);
  document.querySelector('.shell').dataset.schedule=String(Boolean(room?.bookable));
  $('page-title').textContent=mode==='building'?'Edificio de Informática':floor.name;
  $('inspector').hidden=mode==='building'||!panelOpen;
  $('rooms-button').hidden=mode==='building';
  $('rooms-button').setAttribute('aria-expanded',String(panelOpen));
  $('building-mode').hidden=mode==='building'||viewerFailed;
  for(const btn of document.querySelectorAll('[data-floor]')) btn.setAttribute('aria-current',String(mode==='floor' && btn.dataset.floor===floor.id));
  for(const btn of document.querySelectorAll('[data-mode]')) btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
  $('map-subtitle').textContent=mode==='building'?'Elige un piso en el modelo o en la barra lateral':floor.subtitle;
  $('stage-title').textContent=mode==='building'?'Modelo esquemático · UMSA':room?room.name:'Toca un ambiente para ver su horario';
  $('flat-button').hidden=mode==='building'||viewerFailed;
  $('building-mode').disabled=viewerFailed;
  $('flat-button').setAttribute('aria-pressed',String(flat));
  $('flat-button').lastElementChild.textContent=flat?'Volver a 3D':'Plano 2D';
  $('map-instructions').innerHTML=flat?icon('map')+' '+(viewerFailed?'Modo 2D · WebGL no disponible':'Selecciona un ambiente del plano'):
    (matchMedia('(pointer: coarse)').matches ? 'Desliza para girar <b>·</b> Pellizca para acercar' :
      icon('mouse')+' Arrastra para girar <b>·</b> Desplaza para acercar');
  document.querySelector('.scene-controls').hidden=flat;
  viewer?.show(!flat);
  if(!flat) viewer?.set(mode,floor,room?.id);
  renderFlat();
}
function showFloor(nextFloor,nextRoom) {
  const moveFocus=$('inspector').contains(document.activeElement);
  const stay=mode==='floor' && floor===nextFloor && room?.id===nextRoom?.id;
  floor=nextFloor;room=nextRoom;mode='floor';
  if(!stay) { schedules=[];loadState='loading'; }
  renderMap();renderHeader();renderBody();
  if(moveFocus) (panelOpen?$('side-header'):$('floor-buttons').querySelector('[data-floor="'+floor.id+'"]')).focus({preventScroll:true});
  if(!stay || loadState==='error') return loadSchedule();
}
function pick(r) { panelOpen=true;return showFloor(floorById.get(r.floor),r); }
function selectFloor(id) {
  const f=floorById.get(id);
  panelOpen=false;
  showFloor(f,null);
}
$('floor-buttons').addEventListener('click',e=>{if(e.target.dataset.floor) selectFloor(e.target.dataset.floor);});
function showBuilding() {
  if(mode==='building' || viewerFailed) return;
  const moveFocus=$('inspector').contains(document.activeElement) || document.activeElement===$('building-mode');
  mode='building';flat=false;panelOpen=false;serial++;renderMap();renderHeader();renderBody();
  if(moveFocus) $('floor-buttons').querySelector('[data-floor="'+floor.id+'"]').focus({preventScroll:true});
}
$('building-mode').addEventListener('click',showBuilding);
function closeInspector() {
  panelOpen=false;renderMap();$('rooms-button').focus({preventScroll:true});
}
$('rooms-button').addEventListener('click',()=>{
  if(panelOpen){closeInspector();return;}
  panelOpen=true;renderMap();renderHeader();renderBody();$('side-header').focus({preventScroll:true});
});
$('close-inspector').addEventListener('click',closeInspector);
$('flat-button').addEventListener('click',()=>{flat=!flat;renderMap();});
$('zoom-in').addEventListener('click',()=>viewer?.zoom(1.2));
$('zoom-out').addEventListener('click',()=>viewer?.zoom(1/1.2));
$('reset-view').addEventListener('click',()=>viewer?.reset());
$('scene').addEventListener('click',e=>{const id=e.target.closest('[data-room]')?.dataset.room;if(id) pick(roomById.get(id));});
$('scene').addEventListener('keydown',e=>{
  const id=e.target.closest('[data-room]')?.dataset.room;
  if(id && ['Enter',' '].includes(e.key)) {
    e.preventDefault();pick(roomById.get(id),false);
    $('scene').querySelector('[data-room="'+id+'"]')?.focus({preventScroll:true});
  }
});

function setScheduleWeek(nextWeek) {
  week=nextWeek;
  schedules=[];
  loadState='loading';
  renderBody();
  return loadSchedule();
}

$('side-body').addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn) return;
  if(btn.dataset.floor) {selectFloor(btn.dataset.floor);return;}
  if(btn.dataset.week) {
    setScheduleWeek(shiftDate(week,Number(btn.dataset.week)));
  }
  else if(btn.dataset.day) {
    day=Number(btn.dataset.day);
    $('side-body').querySelector('[data-column="'+day+'"]').scrollIntoView({block:'nearest',inline:'start'});
  }
  else if(btn.dataset.room) {
    pick(roomById.get(btn.dataset.room),false);
    $('side-body').querySelector('[data-room="'+btn.dataset.room+'"]')?.focus({preventScroll:true});
  } else if(btn.dataset.entry) openSubject(schedules.find(x=>x.id===btn.dataset.entry));
  else if(btn.id==='add-entry' && admin) openEdit(null);
  else if(btn.id==='retry') loadSchedule();
});
$('floor-buttons').addEventListener('pointerover',e=>{viewer?.highlightFloor(e.target.closest('[data-floor]')?.dataset.floor);});
$('floor-buttons').addEventListener('pointerleave',()=>viewer?.highlightFloor(null));
$('floor-buttons').addEventListener('focusin',e=>{viewer?.highlightFloor(e.target.closest('[data-floor]')?.dataset.floor);});
$('floor-buttons').addEventListener('focusout',()=>viewer?.highlightFloor(null));

const searchPanel=$('search-panel'), results=$('search-results'), searchStatus=$('search-status');
const searchHints={all:'Prueba «P4-A1», un apellido, una materia o «lunes 8:00».', rooms:'Escribe el nombre o código del aula.',
  teachers:'Escribe el nombre o apellido del docente.', subjects:'Escribe el nombre o sigla de una materia con horario.',
  times:'Escribe un día, una hora o ambos. Por ejemplo, «lunes 8:00».'};
let searchScope='all', searchTimer, searchRequest;

function closeSearch() {
  clearTimeout(searchTimer);
  searchRequest?.abort();
  searchPanel.hidden=true;
}

function searchResults() {
  clearTimeout(searchTimer);
  searchRequest?.abort();
  searchPanel.hidden=false;
  results.replaceChildren();
  results.scrollTop=0;
  const query=search.value.trim();
  if(query.length<2) {
    searchStatus.textContent=searchHints[searchScope];
    return;
  }
  searchStatus.textContent='Buscando…';
  searchTimer=setTimeout(async ()=>{
    const request=new AbortController();
    searchRequest=request;
    try {
      const params=new URLSearchParams({q:query,scope:searchScope,week});
      const hits=await api('/api/search?'+params,{signal:request.signal});
      if(request.signal.aborted) return;
      const roomResults=hits.rooms.map(id=>{
        const r=roomById.get(id);
        return searchResult(id,icon('pin'),r.name,floorById.get(r.floor).name+' · '+id);
      });
      const scheduleResults=hits.schedules.map(block=>{
        const teacherFirst=searchScope==='teachers';
        const scheduled=scheduledSubject(block);
        const subject=[scheduled.subjects.map(({code})=>code).filter(Boolean).join(' / '),scheduled.title].filter(Boolean).join(' · ');
        const title=teacherFirst?block.teacher:subject;
        const time=dayNames[block.day-1]+' '+formatDate(block.date)+', '+block.start+'–'+block.end;
        const detail=[teacherFirst?subject:block.teacher,time,block.room,
          block.group?'Paralelo '+block.group:'',block.demo?'Ejemplo':''].filter(Boolean).join(' · ');
        return searchResult(block.room,icon(teacherFirst?'people':searchScope==='subjects'?'school':'calendar'),title,detail,block);
      });
      const count=roomResults.length+scheduleResults.length;
      searchStatus.textContent=!count?'Sin resultados. Prueba con otro término.':hits.more?count+' resultados. Escribe más para acotar la búsqueda.':
        count+(count===1?' resultado':' resultados');
      results.innerHTML=roomResults.join('')+scheduleResults.join('');
    } catch {
      if(!request.signal.aborted) searchStatus.textContent='No se pudo buscar. Vuelve a abrir el buscador para reintentar.';
    }
  },150);
}

function searchResult(id, symbol, title, detail, block) {
  const slot=block?' data-day="'+block.day+'" data-entry="'+esc(block.id)+'"':'';
  return '<button type="button" class="search-result" data-room="'+esc(id)+'"'+slot+'>'+symbol+
    '<span><strong>'+esc(title)+'</strong><small>'+esc(detail)+'</small></span></button>';
}

async function chooseSearch(result) {
  if(result.dataset.day) day=Number(result.dataset.day);
  search.value='';
  closeSearch();
  const opening=pick(roomById.get(result.dataset.room));
  const header=$('side-header');
  header.focus({preventScroll:true});
  await opening;
  if(result.dataset.entry && document.activeElement===header) {
    $('side-body').querySelector('[data-entry="'+CSS.escape(result.dataset.entry)+'"]')?.focus();
  }
}

search.addEventListener('input',searchResults);
search.addEventListener('focus',()=>{if(searchPanel.hidden) searchResults();});
search.addEventListener('click',()=>{if(searchPanel.hidden) searchResults();});
$('search-filters').addEventListener('click',e=>{
  const button=e.target.closest('[data-scope]');
  if(!button) return;
  searchScope=button.dataset.scope;
  for(const filter of $('search-filters').children) filter.setAttribute('aria-pressed',String(filter===button));
  searchResults();
});
results.addEventListener('click',e=>{const result=e.target.closest('[data-room]');if(result) chooseSearch(result);});
document.addEventListener('click',e=>{if(!searchPanel.hidden && !e.target.closest('.search-wrap')) closeSearch();});
document.addEventListener('focusin',e=>{if(!searchPanel.hidden && !e.target.closest('.search-wrap')) closeSearch();});
document.addEventListener('keydown',e=>{
  document.documentElement.dataset.keyboard='true';
  const focus=e.target;
  if(e.key==='Escape' && panelOpen && !document.querySelector('dialog[open]') && searchPanel.hidden){closeInspector();return;}
  if(e.key==='/' && !focus.matches('input,textarea,select,[contenteditable]') && !document.querySelector('dialog[open]')){
    e.preventDefault();search.focus();
  }
  if(!focus.closest('.search-wrap') || searchPanel.hidden) return;
  const options=[...results.querySelectorAll('button')];
  if(e.key==='Escape'){closeSearch();if(focus!==search){search.focus();closeSearch();}}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const index=options.indexOf(focus);
    options[(index<0?(e.key==='ArrowDown'?0:options.length-1):(index+options.length+(e.key==='ArrowDown'?1:-1))%options.length)]?.focus();
  }
  if(e.key==='Enter' && focus===search && options[0]){
    e.preventDefault();chooseSearch(options[0]);
  }
});
document.addEventListener('pointerdown',()=>{document.documentElement.dataset.keyboard='false';},{capture:true});

function openSubject(entry) {
  selectedEntry=entry;
  const {title,subjects,note}=scheduledSubject(entry);
  $('subject-title').textContent=title;
  $('subject-time').textContent=dayNames[entry.day-1]+' '+formatDate(entry.date)+' · '+slotTime(entry);
  const fields=[
    ['Aula',entry.room+' · '+room.name],
    ['Docente',entry.teacher || 'Sin registrar']
  ];
  if(subjects.length===1) {
    fields.push(['Sigla',subjects[0].code || 'Sin registrar'],['Paralelo',subjects[0].group || 'Sin registrar']);
  }
  const shared=$('subject-shared');
  const distinctNames=new Set(subjects.map(({name})=>name)).size>1;
  shared.hidden=subjects.length<2;
  $('subject-shared-title').textContent=distinctNames?'Asignaturas del bloque':'Siglas y paralelos';
  shared.querySelector('ul').innerHTML=subjects.map(({code,group,name})=>
    '<li>'+(distinctNames?'<strong>'+esc(name)+'</strong>':'')+
    '<span>'+esc([code,group?'Paralelo '+group:''].filter(Boolean).join(' · '))+'</span></li>'
  ).join('');
  $('subject-data').innerHTML=fields.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+esc(value)+'</dd></div>').join('');
  $('subject-status').textContent=[entry.demo?'Ejemplo':'',entry.change?changeLabel(entry):'',note].filter(Boolean).join(' · ');
  const past=entry.date<campusDate();
  $('subject-past').hidden=!past;
  $('subject-next-week').hidden=!past;
  $('subject-report').hidden=past;
  $('subject-edit').hidden=!admin || Boolean(entry.change);
  subjectDialog.showModal();
}
$('subject-report').addEventListener('click',()=>reports.open(selectedEntry,week,campusDate(),admin));
$('subject-edit').addEventListener('click',()=>openEdit(selectedEntry));
$('subject-next-week').addEventListener('click',async ()=>{
  const {id}=selectedEntry;
  const today=campusDate();
  subjectDialog.close();
  const loading=setScheduleWeek(shiftDate(today,8-weekday(today)));
  const weekButton=$('side-body').querySelector('.week-next');
  weekButton.focus({preventScroll:true});
  await loading;
  const host=$('side-body');
  if(document.activeElement===host.querySelector('.week-next')) {
    host.querySelector('[data-entry="'+CSS.escape(id)+'"]')?.focus();
  }
});

function openEdit(entry){
  if(!admin) return;
  if(subjectDialog.open) subjectDialog.close();
  editRoom=room;editEntry=entry;lastFocus=document.activeElement;
  form.reset();
  $('form-error').hidden=true;$('delete-entry').hidden=!entry;
  $('edit-title').textContent=entry?'Editar horario':'Agregar horario';
  $('edit-room').textContent=room.id+' · '+room.name;
  form.elements.day.value=entry?.day || day;
  for(const key of ['subject','teacher','code','group','start','end']) form.elements[key].value=entry?.[key] || '';
  subjectPicker.reset(entry);
  editDialog.showModal();(form.elements.subject.disabled?$('course-mention'):form.elements.subject).focus();
}
editDialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
editDialog.addEventListener('close',()=>{
  subjectPicker.close();
  if(lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
  else $('add-entry')?.focus({preventScroll:true});
});
$('stage-title').addEventListener('click',()=>$('sources-dialog').showModal());
document.querySelectorAll('[data-close]').forEach(b=>b.addEventListener('click',()=>{if(!saving) $(b.dataset.close).close();}));
function toast(message){
  const el=$('toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{el.hidden=true;},3500);
}
async function mutate(deleting){
  if(saving) return;
  const payload=deleting?{version:editEntry.version}:{...Object.fromEntries(new FormData(form)),room:editRoom.id,day:Number(form.elements.day.value),version:editEntry?.version};
  saving=true; $('save-entry').disabled=true;$('delete-entry').disabled=true;$('form-error').hidden=true;
  try{
    await api('/api/schedules'+(editEntry?'/'+editEntry.id:''),{
      method:deleting?'DELETE':editEntry?'PUT':'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)
    });
    if(!deleting) day=payload.day;
    editDialog.close();
    await loadSchedule();
    toast(deleting?'Horario eliminado.':'Horario guardado y compartido.');
  } catch(e){
    $('form-error').textContent=e.message;$('form-error').hidden=false;
  } finally {
    saving=false;$('save-entry').disabled=false;$('delete-entry').disabled=false;
  }
}
form.addEventListener('submit',e=>{e.preventDefault();mutate(false);});
$('delete-entry').addEventListener('click',()=>{if(confirm('¿Eliminar este horario compartido?')) mutate(true);});
window.addEventListener('focus',()=>{
  reports.sync().catch(()=>{});
  if(!document.querySelector('dialog[open]')) loadSchedule();
});

renderMap();renderHeader();renderBody();loadSchedule();reports.sync().catch(()=>{});
try {
  const {createViewer}=await import('./viewer.js');
  viewer=createViewer($('scene'),pick,selectFloor);
} catch(e) {
  console.warn('No se pudo iniciar WebGL.',e);
  flat=viewerFailed=true;
  showFloor(floor,null);
}
renderMap();
