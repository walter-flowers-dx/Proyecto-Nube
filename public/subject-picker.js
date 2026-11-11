import {mentions,searchSubjects} from './courses.js';

export function setupSubjectPicker(form){
 const mention=document.getElementById('course-mention');
 const input=form.elements.subject,results=document.getElementById('course-results');
 const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 let matches=[],active=-1,picked=null,lastMention='';
 const shortNames={software:'Desarrollo de software',seguridad:'Seguridad de la información',redes:'Redes y TIC',sistemas:'Ingeniería de sistemas',industrial:'Informática industrial',computacion:'Ciencias de la computación',datos:'Inteligencia artificial y datos'};
 for(const item of [...mentions].sort((a,b)=>shortNames[a.id].localeCompare(shortNames[b.id],'es'))){
  const option=document.createElement('option');option.value=item.id;option.textContent=shortNames[item.id];option.title=item.name;mention.append(option);
 }
 function describeMention(){
  document.getElementById('mention-description').textContent=mentions.find(item=>item.id===mention.value)?.name || 'Elige una mención para buscar las materias de su plan.';
  input.placeholder=mention.value?'Busca por nombre o sigla…':'Selecciona primero una mención';
 }
 describeMention();
 function close(){results.hidden=true;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
 function render(){
  if(!mention.value){matches=[];close();return;}
  matches=searchSubjects(mention.value,input.value);active=-1;
  const groups=new Map();
  for(const [index,subject] of matches.entries()){
   const title=subject.shared?'Formación común · '+subject.section:subject.section;
   if(!groups.has(title))groups.set(title,[]);
   groups.get(title).push({subject,index});
  }
  results.innerHTML=[...groups].map(([title,items])=>'<div role="group" aria-label="'+esc(title)+'"><div class="course-group-title" aria-hidden="true">'+esc(title)+'</div>'+items.map(({subject,index})=>
   '<button type="button" tabindex="-1" role="option" aria-selected="false" id="course-option-'+index+'" class="course-option" data-index="'+index+'" data-course="'+esc(subject.id)+'"><span>'+esc(subject.name)+'</span><small>'+esc(subject.code)+'</small></button>'
  ).join('')+'</div>').join('') || '<div class="course-no-results" role="presentation">Sin coincidencias. Puedes guardar el nombre escrito como otra actividad.</div>';
  results.hidden=false;input.setAttribute('aria-expanded','true');input.removeAttribute('aria-activedescendant');
 }
 function choose(index){
  const subject=matches[index];if(!subject)return;
  input.value=subject.name;form.elements.code.value=subject.code;picked=subject;
  if(mention.value)lastMention=mention.value;
  close();form.elements.teacher.focus();
 }
 input.addEventListener('focus',render);
 input.addEventListener('input',()=>{
  if(picked && picked.name!==input.value){form.elements.code.value='';picked=null;}
  render();
 });
 mention.addEventListener('change',()=>{
  lastMention=mention.value;input.disabled=false;describeMention();picked=null;input.value='';form.elements.code.value='';input.focus();render();
 });
 input.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!results.hidden){event.preventDefault();event.stopPropagation();close();return;}
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
   event.preventDefault();if(results.hidden)render();if(!matches.length)return;
   const options=[...results.querySelectorAll('[role="option"]')];
   const current=options.findIndex(option=>Number(option.dataset.index)===active);
   const position=current<0?(event.key==='ArrowDown'?0:options.length-1):(current+options.length+(event.key==='ArrowDown'?1:-1))%options.length;
   for(const option of options)option.setAttribute('aria-selected','false');
   const option=options[position];active=Number(option.dataset.index);option.setAttribute('aria-selected','true');
   input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});
  }
  if(event.key==='Enter'&&!results.hidden&&matches.length){event.preventDefault();choose(active<0?0:active);}
 });
 results.addEventListener('mousedown',event=>{if(event.target.closest('[data-index]'))event.preventDefault();});
 results.addEventListener('click',event=>{const option=event.target.closest('[data-index]');if(option)choose(Number(option.dataset.index));});
 form.addEventListener('focusin',event=>{if(event.target!==input&&!results.contains(event.target))close();});
 document.addEventListener('pointerdown',event=>{if(!event.target.closest('.course-field'))close();});
 return {close,reset(entry){
  close();picked=entry?searchSubjects('',entry.code).find(subject=>subject.code===entry.code&&subject.name===entry.subject)||null:null;
  mention.value=picked&&!picked.shared?picked.mention:lastMention;
  mention.required=!entry;
  input.disabled=!entry&&!mention.value;
  describeMention();
 }};
}
