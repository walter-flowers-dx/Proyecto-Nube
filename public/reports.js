import { dayNames, rooms } from './plans.js';
import {scheduledSubject} from './scheduled-subjects.js';

const $ = id => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat('es-BO',{day:'numeric',month:'short',timeZone:'UTC'});
export const formatDate = date => dateFormat.format(new Date(date+'T00:00:00Z'));
export const shiftDate = (date, days) => new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
export const states = {pending:'Pendiente',approved:'Aprobado',rejected:'Rechazado'};
const roomNames = new Map(rooms.map(room => [room.id,room.name]));
const bookable = rooms.filter(room => room.bookable);
export const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const options = (items, selected) => items.map(([value,label]) =>
  '<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(label)+'</option>').join('');
export const describe = slot => dayNames[slot.day-1]+' '+slot.start+'–'+slot.end+' · '+slot.room+' '+roomNames.get(slot.room);
export const payload = form => Object.fromEntries(new FormData(form));
export const post = (body,method='POST') => ({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

export async function api(url,options) {
  const response=await fetch(url,options);
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(data.error || 'No se pudo completar la operación.'),{status:response.status});
  return data;
}

export function slotFields(slot, monday) {
  return '<label class="wide">Aula propuesta<select name="room" required>'+
    options(bookable.map(room => [room.id,room.id+' · '+room.name]),slot.room)+'</select></label>'+
    '<label>Día propuesto<select name="day" required>'+
    options(dayNames.map((name,i)=>[i+1,name+' '+formatDate(shiftDate(monday,i))]),slot.day)+'</select></label>'+
    '<label>Duración del cambio<select name="kind" required>'+
    options([['once','Solo esta clase'],['weekly','Cada semana']],slot.kind ?? 'once')+'</select></label>'+
    '<label>Hora de inicio<input type="time" name="start" required value="'+esc(slot.start)+'"></label>'+
    '<label>Hora de fin<input type="time" name="end" required value="'+esc(slot.end)+'"></label>';
}

export function setupReports({onSession,onEdit}) {
  const dialog=$('report-dialog'), hub=$('reports-dialog'), form=$('report-form');
  let block, week;
  $('reports-button').addEventListener('click',()=>hub.showModal());

  $('report-status-form').addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget, button=event.submitter;
    button.disabled=true;
    try {
      const code=form.elements.code.value.trim().toLowerCase();
      if(!/^[0-9a-f-]{36}$/.test(code)) throw Error('Revisa el código del reporte.');
      const report=await api('/api/reports/'+code);
      $('report-status').textContent=states[report.status]+(report.decision?' · '+report.decision:'');
    } catch (error) { $('report-status').textContent=error.message; }
    finally { button.disabled=false; }
  });

  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=event.submitter;
    const data=payload(form);
    const sending=block;
    const errorBox=$('report-error');
    errorBox.hidden=true;
    button.disabled=true;
    try {
      const report=await api('/api/reports',post({...data,day:Number(data.day),scheduleId:sending.id,revision:sending.revision,week}));
      $('report-status-form').elements.code.value=report.id;
      if(!dialog.open || block!==sending) return;
      form.hidden=true;
      $('report-receipt').hidden=false;
      const code=$('report-receipt-code');
      code.value=report.id;
      code.focus();
      code.select();
    } catch (error) {
      if(dialog.open && block===sending) {
        errorBox.textContent=error.message;
        errorBox.hidden=false;
      }
    } finally { button.disabled=false; }
  });

  for(const id of ['report-edit','report-edit-past']) $(id).addEventListener('click',()=>{
    dialog.close();
    onEdit(block);
  });
  return {
    open(slot,monday,date,admin) {
      block=slot;
      week=monday;
      form.reset();
      $('report-current').textContent=scheduledSubject(slot).title+' · '+describe(slot)+' · '+formatDate(slot.date);
      $('report-slot').innerHTML=slotFields(block,monday);
      form.hidden=slot.date<date;
      $('report-past').hidden=!form.hidden;
      $('report-edit').hidden=!admin || Boolean(slot.change);
      $('report-edit-past').hidden=!form.hidden || !admin || Boolean(slot.change);
      $('report-error').hidden=$('report-receipt').hidden=true;
      dialog.showModal();
    },
    sync: async () => onSession((await api('/api/session')).admin)
  };
}
