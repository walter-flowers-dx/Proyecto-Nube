import { categories, floors, rooms, dayNames } from './plans.js';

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
  school:'<path d="m2 10 10-5 10 5-10 5-10-5Zm4 2v5c3 3 9 3 12 0v-5m4-2v5"/>',
  monitor:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 4v2"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12l9 2 9-2"/>',
  edit:'<path d="m5 16-1 4 4-1L20 7l-3-3L5 16Zm10-10 3 3"/>',
  trash:'<path d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3m-5 3v6m4-6v6"/>',
};
const icon = name => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name] || '')+'</svg>';
for(const el of document.querySelectorAll('[data-icon]')) el.innerHTML=icon(el.dataset.icon);
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const normalize = str => str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const roomById = new Map(rooms.map(r=>[r.id,r]));
const floorById = new Map(floors.map(f=>[f.id,f]));
const daysShort = ['Lu','Ma','Mi','Ju','Vi','Sá','Do'];
const editDialog=$('edit-dialog'), form=$('edit-form'), search=$('search');
let floor=floorById.get('P4'), room=roomById.get('P4-A1'), day=1, mode='floor', flat=false, viewer, viewerFailed=false;
let schedules=[], loadState='loading', serial=0, editRoom, editEntry, saving=false, toastTimer, lastFocus;
const dot = (type) => '<span class="dot" style="--tone:'+categories[type].color+'"></span>';
$('legend').innerHTML='<span class="legend-title">LEYENDA</span>'+Object.entries(categories).map(([type,c])=>'<span class="legend-item">'+dot(type)+esc(c.name)+'</span>').join('');
form.elements.day.innerHTML=dayNames.map((name,i)=>'<option value="'+(i+1)+'">'+name+'</option>').join('');

async function api(url,options) {
  const response=await fetch(url,options);
  const data=await response.json();
  if(!response.ok) throw new Error(data.error || 'No se pudo completar la operación.');
  return data;
}
async function loadSchedule() {
  const request=++serial;
  if(!room?.bookable || mode==='building') return;
  try {
    const data=await api('/api/schedules?room='+encodeURIComponent(room.id));
    if(request!==serial) return;
    schedules=data;loadState='ready';
  } catch {
    if(request!==serial) return;
    loadState='error';
  }
  renderBody();
}

function scheduleMarkup() {
  const items=schedules.filter(e=>e.day===day);
  const itemsMarkup=items.map(e=>'<button type="button" class="entry" data-entry="'+esc(e.id)+'" title="Editar horario">'+
    '<span class="entry-time">'+esc(e.start)+'<small>– '+esc(e.end)+'</small></span>'+
    '<span class="entry-copy"><strong>'+esc(e.subject)+(e.demo?' <em>Ejemplo</em>':'')+'</strong><small>'+
      [e.code,e.group?'Par. '+e.group:'',e.teacher].filter(Boolean).map(esc).join(' · ')+'</small></span>'+icon('edit')+'</button>').join('');
  const tabs=dayNames.map((name,i)=>'<button class="day-tab" data-day="'+(i+1)+'" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(day===i+1)+'" data-has="'+schedules.some(e=>e.day===i+1)+'" type="button">'+daysShort[i]+'</button>').join('');
  const count=items.length, onlyExamples=count>0 && items.every(e=>e.demo);
  const note=schedules.some(e=>e.demo)?'<p class="schedule-note">'+icon('info')+'<span>Horarios de ejemplo. Reemplázalos con datos confirmados.</span></p>':'';
  let content=itemsMarkup || '<div class="empty"><strong>Sin horarios registrados</strong>Agrega un bloque para este día.</div>';
  if(loadState==='loading') content='<div class="empty">Cargando horarios…</div>';
  if(loadState==='error') content='<div class="empty"><strong>No se pudieron cargar los horarios.</strong><button type="button" class="secondary" id="retry">Reintentar</button></div>';
  return '<div class="section-head"><h3>Horario semanal</h3><small>'+ (loadState==='ready'?count+' '+(onlyExamples?'ejemplo':'bloque')+(count===1?'':'s'):'')+'</small></div>'+
    '<div class="day-tabs" role="group" aria-label="Día de la semana">'+tabs+'</div>'+note+
    '<div class="entries" role="region" aria-label="'+dayNames[day-1]+'">'+content+'</div>'+
    '<button id="add-entry" class="primary add-button" type="button"'+(loadState==='loading'?' disabled':'')+'>'+icon('plus')+' Agregar horario</button>';
}
function roomList(wasOpen) {
  return '<details class="room-list"'+(wasOpen?' open':'')+'><summary>Ambientes '+(floor.id==='PB'?'de planta baja':'del '+floor.name.toLowerCase())+' ('+floor.rooms.length+')</summary>'+
    '<div class="room-options">'+[...floor.rooms].sort((a,b)=>Number(b.bookable)-Number(a.bookable)||a.name.localeCompare(b.name,'es',{numeric:true})).map(r=>
      '<button type="button" class="room-option" data-room="'+r.id+'" aria-current="'+(r.id===room?.id)+'">'+dot(r.type)+
      esc(r.name)+'<small>'+esc(r.code?r.id:r.letter)+'</small></button>').join('')+'</div></details>';
}
function renderBody() {
  const host=$('side-body'), focused=host.contains(document.activeElement)?document.activeElement:null;
  const open=host.querySelector('details')?.open ?? !room;
  const text=mode==='building'?'<div class="empty"><strong>Explora el edificio</strong>Elige un nivel para abrir su plano y consultar aulas.</div>':
    room?.bookable?scheduleMarkup():room?'<div class="empty"><strong>Ambiente sin horario de clases</strong>Consulta otros espacios de este piso en la lista.</div>':'';
  host.innerHTML=text+roomList(open);
  if(focused?.dataset.day) host.querySelector('[data-day="'+focused.dataset.day+'"]')?.focus({preventScroll:true});
}
function renderHeader() {
  const host=$('side-header');
  if(mode==='building' || !room) {
    const title=mode==='building'?'Vista exterior':floor.name;
    host.innerHTML='<div class="room-meta"><span class="room-kind"><i class="signal"></i> INFORMÁTICA · UMSA</span></div>'+
      '<div class="room-name" style="--tone:#82bd9f;--room-ink:#255643"><span>'+icon(mode==='building'?'building':'layers')+'</span><h2>'+title+'</h2></div>'+
      '<p class="room-location">'+(mode==='building'?'Maqueta del acceso desde el segundo patio.':esc(floor.subtitle))+'</p>';
    return;
  }
  const cat=categories[room.type];
  host.innerHTML='<div class="room-meta"><span class="room-kind">'+dot(room.type)+esc(cat.singular)+'</span><span class="room-code">'+esc(room.id)+'</span></div>'+
    '<div class="room-name" style="--tone:'+cat.color+';--room-ink:'+cat.ink+'"><span>'+icon(cat.icon)+'</span><h2>'+esc(room.name)+'</h2></div>'+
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
  for(const btn of document.querySelectorAll('[data-floor]')) btn.setAttribute('aria-current',String(mode==='floor' && btn.dataset.floor===floor.id));
  for(const btn of document.querySelectorAll('[data-mode]')) btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
  $('map-subtitle').textContent=mode==='building'?'8 niveles · Fachada del segundo patio':floor.name+' · '+floor.subtitle;
  $('stage-title').innerHTML='<span class="signal"></span>'+esc(mode==='building'?'Vista exterior':floor.name+' · '+floor.rooms.length+' ambientes');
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
function showFloor(nextFloor,nextRoom,scroll=false) {
  const stay=mode==='floor' && floor===nextFloor && room?.id===nextRoom?.id;
  floor=nextFloor;room=nextRoom;mode='floor';
  if(!stay) { schedules=[];loadState='loading'; }
  renderMap();renderHeader();renderBody();
  if(!stay || loadState==='error') loadSchedule();
  if(scroll && matchMedia('(max-width:770px)').matches) $('inspector').scrollIntoView({block:'start'});
}
function pick(r,scroll=true) { showFloor(floorById.get(r.floor),r,scroll); }
function selectFloor(id) {
  const f=floorById.get(id);
  showFloor(f, f===floor && room ? room : f.rooms.find(r=>r.bookable));
}
$('floor-buttons').addEventListener('click',e=>{if(e.target.dataset.floor) selectFloor(e.target.dataset.floor);});
$('building-mode').addEventListener('click',()=>{
  if(mode==='building') return;
  mode='building';flat=false;serial++;renderMap();renderHeader();renderBody();
});
$('floor-mode').addEventListener('click',()=>{if(mode!=='floor') selectFloor(floor.id);});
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

$('side-body').addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn) return;
  if(btn.dataset.day) {day=Number(btn.dataset.day);renderBody();}
  else if(btn.dataset.room) {
    pick(roomById.get(btn.dataset.room),false);
    $('side-body').querySelector('[data-room="'+btn.dataset.room+'"]')?.focus({preventScroll:true});
  } else if(btn.dataset.entry) openEdit(schedules.find(x=>x.id===btn.dataset.entry));
  else if(btn.id==='add-entry') openEdit(null);
  else if(btn.id==='retry') loadSchedule();
});

const results=$('search-results');
const searchIndex=rooms.map(r=>[r,normalize(r.name+' '+r.id+' '+r.id.replace('-','')+' '+floorById.get(r.floor).name)]);
function closeSearch(){results.hidden=true;search.setAttribute('aria-expanded','false');}
function searchResults(){
  const tokens=normalize(search.value).split(' ').filter(Boolean);
  if(!tokens.length){closeSearch();return;}
  const hits=searchIndex.filter(([,terms])=>tokens.every(t=>terms.includes(t))).slice(0,16);
  results.innerHTML=hits.map(([r])=>'<button type="button" class="search-result" data-room="'+r.id+'">'+dot(r.type)+
    '<span><strong>'+esc(r.name)+'</strong><small>'+esc(floorById.get(r.floor).name)+' · '+esc(r.id)+'</small></span></button>').join('')||'<p>Sin resultados. Prueba «P4-A1» o «Biblioteca».</p>';
  results.hidden=false;search.setAttribute('aria-expanded','true');
}
function chooseSearch(id){
  search.value='';closeSearch();pick(roomById.get(id));
}
search.addEventListener('input',searchResults);
search.addEventListener('focus',searchResults);
results.addEventListener('click',e=>{const id=e.target.closest('[data-room]')?.dataset.room;if(id) chooseSearch(id);});
document.addEventListener('click',e=>{if(!e.target.closest('.search-wrap')) closeSearch();});
document.addEventListener('focusin',e=>{if(!e.target.closest('.search-wrap')) closeSearch();});
document.addEventListener('keydown',e=>{
  const focus=e.target;
  if(e.key==='/' && !focus.matches('input,textarea,select,[contenteditable]') && !document.querySelector('dialog[open]')){
    e.preventDefault();search.focus();
  }
  if(!focus.closest('.search-wrap') || results.hidden) return;
  const options=[...results.querySelectorAll('button')];
  if(e.key==='Escape'){closeSearch();if(focus!==search){search.focus();closeSearch();}}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    const index=options.indexOf(focus);
    options[(index<0?(e.key==='ArrowDown'?0:options.length-1):(index+options.length+(e.key==='ArrowDown'?1:-1))%options.length)]?.focus();
  }
  if(e.key==='Enter' && focus===search && options[0]){
    e.preventDefault();chooseSearch(options[0].dataset.room);
  }
});

function openEdit(entry){
  editRoom=room;editEntry=entry;lastFocus=document.activeElement;
  form.reset();
  $('form-error').hidden=true;$('delete-entry').hidden=!entry;
  $('edit-title').textContent=entry?'Editar horario':'Agregar horario';
  $('edit-room').textContent=room.id+' · '+room.name;
  form.elements.day.value=entry?.day || day;
  for(const key of ['subject','teacher','code','group','start','end']) form.elements[key].value=entry?.[key] || '';
  editDialog.showModal();form.elements.subject.focus();
}
editDialog.addEventListener('cancel',e=>{if(saving)e.preventDefault();});
editDialog.addEventListener('close',()=>{
  if(lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
  else $('add-entry')?.focus({preventScroll:true});
});
$('sources-button').addEventListener('click',()=>$('sources-dialog').showModal());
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
window.addEventListener('focus',()=>{if(!editDialog.open) loadSchedule();});

renderMap();renderHeader();renderBody();loadSchedule();
try {
  const {createViewer}=await import('./viewer.js');
  viewer=createViewer($('scene'),pick);
} catch(e) {
  console.warn('No se pudo iniciar WebGL.',e);
  flat=viewerFailed=true;
}
renderMap();
