import {api, describe, esc, formatDate, payload, post, shiftDate, slotFields, states} from './reports.js';

const $ = id => document.getElementById(id);
const login=$('admin-login'), panel=$('admin-panel'), list=$('admin-reports'), detail=$('report-detail');
const filters=[...$('report-filters').querySelectorAll('button')];
const statusTitles={pending:'Pendientes',approved:'Aprobados',rejected:'Rechazados'};
const receivedDate=new Intl.DateTimeFormat('es-BO',{day:'numeric',month:'short',timeZone:'America/La_Paz'});
let scope='pending', offset=0, sequence=0, reports=[], selected, loading=false;
const roleName = role => role==='teacher'?'Docente (declarado)':'Estudiante';
const formatSlot = (slot,date) => esc(describe(slot)+' · '+formatDate(date));

function renderSelection() {
  for (const button of list.querySelectorAll('button')) {
    button.setAttribute('aria-pressed',String(button.dataset.report===selected));
  }
  const report=reports.find(item=>item.id===selected);
  if(!report) {
    detail.innerHTML='<p class="admin-empty">El detalle aparecerá aquí cuando haya reportes.</p>';
    return;
  }
  const {source,proposal}=report;
  const destination=shiftDate(report.week,proposal.day-1);
  const pending=report.status==='pending';
  detail.innerHTML='<header class="report-detail-heading"><h2>'+esc(source.subject)+'</h2>'+
    '<span class="review-status" data-status="'+report.status+'">'+states[report.status]+'</span></header>'+
    '<p class="report-byline">'+esc(roleName(report.role)+' · Recibido el '+receivedDate.format(new Date(report.created_at)))+'</p>'+
    '<dl class="review-comparison"><div><dt>Horario reportado</dt><dd>'+formatSlot(source,source.date)+'</dd></div>'+
    '<div><dt>'+(report.status==='approved'?'Cambio publicado':'Propuesta recibida')+'</dt><dd>'+
    formatSlot(proposal,destination)+'<small>'+(proposal.kind==='once'?'Solo esta clase':'Cada semana')+'</small></dd></div></dl>'+
    (report.contact || report.message?'<div class="review-context">'+
      (report.contact?'<p><strong>Contacto</strong> '+esc(report.contact)+'</p>':'')+
      (report.message?'<p>'+esc(report.message)+'</p>':'')+'</div>':'')+
    (pending?'<form data-review="'+esc(report.id)+'"><h3>Revisar propuesta</h3>'+
      '<div class="form-grid">'+slotFields(proposal,report.week)+'</div>'+
      '<label class="review-note">Respuesta al reporte<textarea name="decision" maxlength="600" rows="2"></textarea></label>'+
      '<p class="form-error" role="alert" hidden></p><div class="dialog-actions">'+
      '<button class="secondary" type="submit" value="rejected" formnovalidate>Rechazar</button>'+
      '<button class="primary" type="submit" value="approved">Aprobar y publicar</button></div></form>':
      (report.decision?'<div class="review-context"><strong>Respuesta al reporte</strong><p>'+esc(report.decision)+'</p></div>':''));
}

function setSession({admin,enabled}, message='') {
  $('admin-access').hidden=admin;
  $('admin-logout').hidden=!admin;
  panel.hidden=!admin;
  login.hidden=admin || !enabled;
  $('access-feedback').textContent=message || (enabled?'':'Configura ATLAS_ADMIN_PASSWORD en el servidor y vuelve a iniciarlo.');
  if(!admin) {
    sequence++;
    loading=false;
    reports=[];
    selected=undefined;
    list.replaceChildren();
    detail.replaceChildren();
  }
}

async function loadReports(message='') {
  const token=++sequence;
  loading=true;
  $('admin-feedback').textContent='Cargando reportes…';
  $('reports-prev').hidden=$('reports-next').hidden=true;
  $('queue-title').textContent=statusTitles[scope];
  for (const button of filters) button.setAttribute('aria-pressed',String(button.dataset.status===scope));
  try {
    const params=new URLSearchParams({status:scope,offset});
    const data=await api('/api/admin/reports?'+params);
    if(token!==sequence) return;
    if(offset && !data.reports.length) {
      offset=Math.max(0,offset-50);
      return loadReports(message);
    }
    reports=data.reports;
    if(!reports.some(item=>item.id===selected)) selected=reports[0]?.id;
    for (const button of filters) button.querySelector('strong').textContent=data.counts?.[button.dataset.status] ?? '—';
    list.innerHTML=reports.length?reports.map(report=>
      '<button type="button" data-report="'+esc(report.id)+'" aria-pressed="false"><strong>'+esc(report.source.subject)+'</strong>'+
      '<span>'+esc(report.source.room+' · '+formatDate(report.source.date))+'</span>'+
      '<small>'+esc(roleName(report.role))+'</small></button>'
    ).join(''):'<p class="admin-empty">No hay reportes en este estado.</p>';
    renderSelection();
    $('admin-feedback').textContent=message;
    $('reports-prev').hidden=offset===0;
    $('reports-next').hidden=!data.more;
  } catch(error) {
    if(token!==sequence) return;
    if(error.status===401) setSession({admin:false,enabled:true},'Inicia sesión para continuar.');
    else $('admin-feedback').textContent=error.message;
  } finally {
    if(token===sequence) loading=false;
  }
}

login.addEventListener('submit',async event=>{
  event.preventDefault();
  const button=event.submitter;
  button.disabled=true;
  try {
    setSession(await api('/api/session',post(payload(login))));
    login.reset();
    scope='pending';
    offset=0;
    await loadReports();
    if(!panel.hidden) filters[0].focus();
  } catch(error) { $('access-feedback').textContent=error.message; }
  finally { button.disabled=false; }
});
$('admin-logout').addEventListener('click',async ()=>{
  try {
    setSession(await api('/api/session',{method:'DELETE'}),'Sesión cerrada.');
    login.elements.password.focus();
  } catch(error) { $('admin-feedback').textContent=error.message; }
});
for (const button of filters) button.addEventListener('click',()=>{
  scope=button.dataset.status;
  offset=0;
  loadReports();
});
$('report-refresh').addEventListener('click',()=>loadReports());
$('reports-prev').addEventListener('click',()=>{offset=Math.max(0,offset-50);loadReports();});
$('reports-next').addEventListener('click',()=>{offset+=50;loadReports();});
list.addEventListener('click',event=>{
  const button=event.target.closest('[data-report]');
  if(!button || loading) return;
  if(selected!==button.dataset.report) {
    selected=button.dataset.report;
    renderSelection();
  }
  if(matchMedia('(max-width: 720px)').matches) detail.focus();
});
detail.addEventListener('submit',async event=>{
  event.preventDefault();
  if(loading) return;
  const review=event.target, status=event.submitter.value;
  const {decision,...proposal}=payload(review);
  proposal.day=Number(proposal.day);
  const errorBox=review.querySelector('.form-error');
  errorBox.hidden=true;
  for(const button of review.querySelectorAll('button')) button.disabled=true;
  try {
    await api('/api/admin/reports/'+review.dataset.review,post({status,decision,...(status==='approved' && {proposal})},'PATCH'));
    if(!panel.hidden) {
      await loadReports(status==='approved'?'Cambio publicado.':'Reporte rechazado.');
      if(!panel.hidden) filters.find(button=>button.dataset.status===scope).focus();
    }
  } catch(error) {
    if(error.status===401) setSession({admin:false,enabled:true},'Inicia sesión para continuar.');
    else {
      errorBox.textContent=error.message;
      errorBox.hidden=false;
    }
  } finally {
    for(const button of review.querySelectorAll('button')) button.disabled=false;
  }
});

try {
  const session=await api('/api/session');
  setSession(session);
  if(session.admin) await loadReports();
} catch(error) {
  $('access-feedback').textContent=error.status===404?
    'Este servidor está ejecutando una versión anterior. Abre la instancia actualizada de Atlas.' : error.message;
}
