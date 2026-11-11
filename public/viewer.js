import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { categories, floors } from './plans.js';

export const labelPoint = r => {
  if (r.points.length === 3) return r.points.reduce(([x,z], p) => [x+p[0]/3,z+p[1]/3],[0,0]);
  const xs = r.points.map(p=>p[0]), zs = r.points.map(p=>p[1]);
  return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...zs)+Math.max(...zs))/2];
};
const materialCache = new Map();
const mat = color => {
  if (!materialCache.has(color)) materialCache.set(color,new T.MeshLambertMaterial({ color }));
  return materialCache.get(color);
};
const cube = new T.BoxGeometry(1,1,1);
function box(group,x,y,z,w,h,d,color) {
  const m = new T.Mesh(cube,typeof color === 'string' ? mat(color) : color);
  m.position.set(x,y,z); m.scale.set(w,h,d); m.castShadow = m.receiveShadow = true;
  group.add(m);
  return m;
}
function path(points,kind=T.Shape) {
  const out = new kind();
  points.forEach(([x,z],i)=> i ? out.lineTo(x,-z) : out.moveTo(x,-z));
  out.closePath();
  return out;
}
function slab(group,points,y,h,material,hole) {
  const shape = path(points);
  if (hole) shape.holes.push(path(hole,T.Path));
  const geo = new T.ExtrudeGeometry(shape,{ depth:h, bevelEnabled:false, curveSegments:1 });
  geo.rotateX(-Math.PI/2);
  const m = new T.Mesh(geo,typeof material === 'string' ? mat(material) : material);
  m.position.y = y; m.castShadow = m.receiveShadow = true; group.add(m);
  return m;
}
function wall(group,x1,z1,x2,z2,height=.74,color='#fffdf1') {
  const len = Math.hypot(x2-x1,z2-z1);
  const m = box(group,(x1+x2)/2,height/2+.07,(z1+z2)/2,len,height,.145,color);
  m.rotation.y = -Math.atan2(z2-z1,x2-x1);
}
function stairs(group,points) {
  const x = points[0][0], z = points[0][1];
  const w = points[1][0]-x, d = points[2][1]-z;
  for (let i=0;i<9;i++) box(group,x+w/2,.12+i*.037,z+(i+.5)*d/9,w*.88,.09,d/9+.012,i%2?'#d5dcd9':'#ecede3');
}
function furnish(group,r) {
  const xs=r.points.map(p=>p[0]), zs=r.points.map(p=>p[1]);
  const x=Math.min(...xs), z=Math.min(...zs), w=Math.max(...xs)-x, d=Math.max(...zs)-z;
  if (r.type==='aula' || r.type==='lab') {
    const lab=r.type==='lab', cols=Math.floor((w-1.4)/1.25), rows=Math.min(5,Math.floor((d-1.8)/.95));
    box(group,x+.54,.29,z+d*.5,.13,.42,Math.min(d*.7,3.2),'#f4f2e2');
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      const X=x+(col+.5)*(w-1.1)/cols+.55, Z=z+1.37+row*.91;
      if (!inside(X+.25,Z,r.points)) continue;
      box(group,X,.19,Z,.44,.24,.82,lab?'#cbd3ee':'#e1d6b9');
      box(group,X+.36,.16,Z,.24,.19,.39,lab?'#6776a6':'#63967c');
      if(lab) box(group,X-.07,.38,Z,.08,.22,.39,'#43546f');
    }
  } else if (r.short==='Auditorio') {
    box(group,x+w/2,.22,z+1.4,w-.8,.29,2,'#c79253');
    for(let row=0;row<5;row++) for(let col=0;col<11;col++) {
      if(col===5) continue;
      box(group,x+1.1+col*1.16,.21,z+4.4+row*1.24,.61,.26,.59,'#ac7352');
    }
  } else if (r.short==='Biblioteca') {
    for(let i=0;i<5;i++) box(group,x+2+i*2.55,.39,z+3,1.25,.59,3.4,'#c38d58');
  } else if (r.type==='oficina' && w>3 && d>3) {
    const [X,Z]=labelPoint(r);
    if(inside(X+.5,Z-.55,r.points)) box(group,X+.5,.22,Z-.55,1.2,.3,.62,'#ead8c1');
  }
}
function inside(x,z,points) {
  let inPoly=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const [a,b]=points[i], [c,d]=points[j];
    if ((b>z)!==(d>z) && x<(c-a)*(z-b)/(d-b)+a) inPoly=!inPoly;
  }
  return inPoly;
}
function floorModel(floor) {
  const group = new T.Group(), hits=[], markers=[], outlines=[];
  const selectionMaterial=new T.MeshBasicMaterial({color:'#1d5fbf'});
  slab(group,floor.outline,-.66,.66,'#d9ddd1',floor.hole);
  slab(group,floor.outline,-.69,.11,'#8d9a8f',floor.hole);
  const hall=slab(group,floor.outline,-.01,.045,'#ebeadc',floor.hole);
  hall.castShadow=false;
  if(floor.hole) {
    const [a,b,c,d]=floor.hole;
    wall(group,...a,...b,.22,'#e3e8de'); wall(group,...c,...d,.22,'#e3e8de');
    wall(group,...b,...c,.22,'#e3e8de'); wall(group,...d,...a,.22,'#e3e8de');
    slab(group,floor.hole,-.63,.045,'#b1bdb0').castShadow=false;
  }
  const edges=new Set();
  for(const r of floor.rooms) {
    const cat=categories[r.type];
    const surface=new T.MeshLambertMaterial({color:cat.color});
    const outline=new T.Group();
    outline.name='room-selection';outline.userData.roomId=r.id;outline.visible=false;
    group.add(outline);outlines.push(outline);
    for(const shape of [r.points,...(r.extra || [])]) {
      const m=slab(group,shape,.02,.052,surface);
      m.castShadow=false; m.userData.room=r; hits.push(m);
      if(r.name==='Gradas') stairs(group,shape);
      // El contorno queda sobre los muros para verse desde cualquier ángulo.
      shape.forEach(([x,z],i)=>{
        const [X,Z]=shape[(i+1)%shape.length],length=Math.hypot(X-x,Z-z);
        const edge=box(outline,(x+X)/2,.88,(z+Z)/2,length+.08,.09,.11,selectionMaterial);
        edge.rotation.y=-Math.atan2(Z-z,X-x);edge.castShadow=edge.receiveShadow=false;
      });
    }
    if(r.type!=='servicio') {
      // Abre un hueco en un lado interior cercano al pasillo, conservando las aristas del letrero.
      const links = r.points.map(([x,z],i)=>[x,z,...r.points[(i+1)%r.points.length]]);
      let door = -1, cost = Infinity;
      for(const [i,[x,z,X,Z]] of links.entries()) {
        if(Math.hypot(X-x,Z-z)<2.1) continue;
        const M=(x+X)/2, N=(z+Z)/2;
        const neighborFloor=floor.outline;
        const sides=[inside(M+.25,N,neighborFloor),inside(M-.25,N,neighborFloor),inside(M,N+.25,neighborFloor),inside(M,N-.25,neighborFloor)];
        if(!sides.every(Boolean)) continue;
        const neighbor=floor.rooms.some(t=>t!==r && [[M+.18,N],[M-.18,N],[M,N+.18],[M,N-.18]].some(([a,b])=>inside(a,b,t.points)));
        if(neighbor) continue;
        const rank=Math.min(Math.abs(N-6.25),Math.abs(M-19.9)+.5);
        if(rank<cost){cost=rank;door=i;}
      }
      for(const [i,[x,z,X,Z]] of links.entries()) {
        const key=[[x,z].join(),[X,Z].join()].sort().join(':');
        if(edges.has(key)) continue;
        edges.add(key);
        if(i===door) {
          const t=.55/Math.hypot(X-x,Z-z);
          wall(group,x,z,x+(X-x)*(.5-t),z+(Z-z)*(.5-t));
          wall(group,x+(X-x)*(.5+t),z+(Z-z)*(.5+t),X,Z);
        } else wall(group,x,z,X,Z);
      }
      furnish(group,r);
    }
    const [x,z]=labelPoint(r);
    markers.push({r,point:new T.Vector3(x,1.05,z)});
  }
  return {group,hits,markers,outlines};
}

function buildingModel() {
  const group=new T.Group(), hits=[], markers=[], levelHits=[];
  const ochre='#c89163', edge='#bd8456', fascia='#e3aa72', dark='#4c4842';
  const roof='#b69d83', paving='#ccc5b4', glass=['#789bb2','#85a8be','#8fb0c0','#7290a9','#9cbaca','#698aa1'];
  box(group,14,0,9.25,36,.55,27,paving);
  box(group,12,10,6,24,19.6,12,ochre);
  box(group,25.7,10.3,9.1,6.4,20,10.3,ochre);
  box(group,9,19.85,6,18.2,.4,12.2,roof);
  box(group,23.65,20.5,7.7,10.6,.55,13.15,roof);
  box(group,18.5,11,11.7,3.75,21.8,3.85,edge);
  box(group,20.1,22.1,10.6,7.1,.4,5.5,roof);
  box(group,25.6,1.55,12.6,7.2,3,6.2,dark);
  box(group,9.4,2.4,12.03,11.8,4.1,.16,'#313b3b');
  const facade=(x,z,w,bottom,h,cols,rows) => {
    const cw=w/cols, ch=h/rows;
    box(group,x+w/2,bottom+h/2,z-.06,w,h,.12,'#536573');
    for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
      box(group,x+(col+.5)*cw,bottom+(row+.5)*ch,z,cw-.045,ch-.05,.085,glass[(row*3+col*5+Math.floor(row/2))%glass.length]);
    }
  };
  facade(4.2,12.17,11.9,4.3,14.8,9,11);
  facade(20.35,13.73,2.65,1.25,20.7,3,14);
  facade(26.05,14.29,2.7,13.6,5.9,3,5);
  for(let row=0;row<6;row++) {
    for(const x of [1.5,3.05,17.3,24.5,27.4]) {
      if(x>26 && row>3) continue;
      const z=x>23?14.32:12.14;
      facade(x-.52,z,1.08,3.1+row*2.52,1.33,2,2);
      box(group,x,3.07+row*2.52,z+.02,1.16,.09,.22,'#93775c');
    }
    for(let i=0;i<5;i++) {
      const z=4.8+i*1.82, y=3.7+row*2.52;
      box(group,28.95,y,z,.11,1.27,1.03,glass[(row+i)%glass.length]);
      box(group,29.01,y,z,.05,1.27,.05,'#526a77');
    }
  }
  for(let i=0;i<8;i++) {
    box(group,9.45,.31+i*.13,17.5-i*.54,14.1-i*.39,.18,5.35-i*.53,i%2?paving:'#d9d2c1');
  }
  const ramp=box(group,20.5,.71,16.3,8.9,.2,1.45,paving);
  ramp.rotation.z=-.09;
  const rail=box(group,20.5,1.34,17.04,8.9,.045,.045,'#59645d');
  rail.rotation.z=-.09;
  for(let i=0;i<6;i++) box(group,16.15+i*1.7,1.01-i*.16,17.04,.055,.73,.055,'#59645d');
  for(const x of [4.5,8,11.5,15]) box(group,x,2.69,12.3,.24,3.63,.3,dark);
  box(group,18.56,12.1,13.8,2.35,15.7,.28,'#dc9d60');
  const cv=document.createElement('canvas'); cv.width=128;cv.height=1024;
  const ctx=cv.getContext('2d');
  ctx.translate(64,512);ctx.rotate(-Math.PI/2);ctx.font='bold 43px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff3db';
  ctx.fillText('C A R R E R A   D E   I N F O R M Á T I C A',0,0);
  const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;
  const sign=new T.Mesh(new T.PlaneGeometry(2.3,15.3),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
  sign.position.set(18.56,12.1,13.96);group.add(sign);
  // Las bandas siguen las alturas esquemáticas de la fachada, no cotas certificadas.
  for(const [index,f] of floors.filter(f=>f.id!=='SS').entries()) {
    const material=new T.MeshBasicMaterial({color:'#1d5fbf',transparent:true,opacity:0,depthWrite:false});
    const hit=box(group,14.5,1.6+index*2.52,7.1,29.2,2.48,14.7,material);
    hit.castShadow=hit.receiveShadow=false;
    hit.userData.floor=f;levelHits.push(hit);
  }
  return {group,hits,markers,levelHits};
}
export function createViewer(container,onPick,onFloor) {
  const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.65));
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene();
  scene.add(new T.HemisphereLight('#fffdf2','#869c91',2.2));
  const sun=new T.DirectionalLight('#fff8e9',2.1);
  sun.position.set(-9,40,32);sun.target.position.set(14,0,9);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-29,right:29,top:30,bottom:-30,far:110});
  sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.04;
  scene.add(sun,sun.target);
  const ground=new T.Mesh(new T.PlaneGeometry(140,140),new T.ShadowMaterial({opacity:.22}));
  ground.rotation.x=-Math.PI/2;ground.position.set(14,-.72,10);ground.receiveShadow=true;scene.add(ground);
  const camera=new T.OrthographicCamera(-20,20,14,-14,.1,300);
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-label','Maqueta 3D interactiva. Usa la lista de ambientes para navegar con el teclado.');
  canvas.setAttribute('role','img');
  container.append(canvas);
  const labels=document.createElement('div');labels.className='scene-labels';labels.setAttribute('aria-hidden','true');container.append(labels);
  const tooltip=document.createElement('div');tooltip.className='building-tooltip';tooltip.hidden=true;tooltip.setAttribute('aria-hidden','true');container.append(tooltip);
  const orbit=new OrbitControls(camera,canvas);
  orbit.maxPolarAngle=Math.PI*.44;orbit.minPolarAngle=.04;orbit.enableDamping=false;
  orbit.minZoom=.57;orbit.maxZoom=3;orbit.enablePan=true;orbit.zoomToCursor=true;
  const cache=new Map(), ray=new T.Raycaster(), cursor=new T.Vector2(), screen=new T.Vector3();
  let model, mode='floor', floor=floors[0], selected, hovered, frame=0, start, cameraMove;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const request=()=>{ if(!frame) frame=requestAnimationFrame(draw); };
  const changeColor=()=>{
    for(const hit of model?.hits || []) {
      const r=hit.userData.room;
      hit.material.color.set(categories[r.type].color);
      if(r.id===selected) hit.material.color.set('#559cf2');
      else if(r.id===hovered) hit.material.color.lerp(new T.Color('#efffe5'),.37);
    }
    for(const {el,r} of model?.markers || []) {
      const active = r.id===selected;
      el.classList.toggle('selected',active);
      el.textContent = active ? r.name : r.short;
    }
    for(const outline of model?.outlines || []) outline.visible=outline.userData.roomId===selected;
    for(const hit of model?.levelHits || []) hit.material.opacity=hovered==='floor:'+hit.userData.floor.id ? .2 : 0;
  };
  function draw() {
    frame=0;
    if(container.hidden || !model) return;
    if(cameraMove) {
      const progress=Math.min(1,(performance.now()-cameraMove.at)/240);
      const eased=1-(1-progress)**3;
      camera.position.lerpVectors(cameraMove.from,cameraMove.to,eased);
      camera.lookAt(orbit.target);
      if(progress===1) cameraMove=null;else request();
    }
    renderer.render(scene,camera);
    const w=container.clientWidth,h=container.clientHeight;
    const taken=[];
    for(const m of [...model.markers].sort((a,b)=>Number(b.r.id===selected)-Number(a.r.id===selected))) {
      if(!m.el) continue;
      screen.copy(m.point).project(camera);
      const x=(screen.x*.5+.5)*w,y=(-screen.y*.5+.5)*h;
      const major=m.r.bookable || ['Biblioteca','Museo','Dirección','Lectura','Comedor'].includes(m.r.short);
      const active=m.r.id===selected;
      const labeled=m.r.type!=='servicio' || ['Baños','Gradas'].includes(m.r.name);
      const shown=screen.z<1 && x>17 && x<w-23 && y>22 && y<h-21 && (active || (labeled && (w>=520 || major))) &&
        !taken.some(p=>Math.abs(p.x-x)<(w<520?39:61) && Math.abs(p.y-y)<15);
      m.el.hidden=!shown;
      if(shown) {
        taken.push({x,y});
        m.el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
      }
    }
  }
  function resize() {
    const w=container.clientWidth,h=container.clientHeight;
    if(!w || !h) return;
    renderer.setSize(w,h,false);
    const a=w/h, span=mode==='building'?35:27;
    const height=Math.max(span, (mode==='building'?45:36)/a);
    camera.left=-height*a/2;camera.right=height*a/2;camera.top=height/2;camera.bottom=-height/2;
    camera.updateProjectionMatrix();request();
  }
  function reset(animate=false) {
    const from=camera.position.clone();
    const building=mode==='building';
    const target=building?[13.5,9.7,9]:[floor.id==='SS'||floor.id==='PB'||floor.id==='P1'||floor.id==='P2'?12.3:14,0,9.3];
    orbit.target.set(...target);
    camera.position.set(target[0]+(building?23:17),target[1]+(building?19:39),target[2]+(building?43:37));
    camera.zoom=1;camera.updateProjectionMatrix();orbit.update();resize();
    cameraMove=animate && !reducedMotion.matches && !container.closest('[data-keyboard="true"]')?{from,to:camera.position.clone(),at:performance.now()}:null;
    if(cameraMove) camera.position.copy(from);
  }
  function set(nextMode,nextFloor,nextRoom) {
    const key=nextMode==='building'?'building':nextFloor.id;
    selected=nextRoom;
    if(model!==cache.get(key) || !model) {
      const animate=!!model;
      if(model) scene.remove(model.group);
      if(!cache.has(key)) cache.set(key,nextMode==='building'?buildingModel():floorModel(nextFloor));
      model=cache.get(key); mode=nextMode; floor=nextFloor; hovered=null;
      canvas.title='';canvas.style.cursor='';
      scene.add(model.group);
      labels.replaceChildren(...model.markers.map(m=>{
        const el=document.createElement('span');el.className='scene-label';m.el=el;return el;
      }));
      tooltip.hidden=true;reset(animate);
    }
    changeColor();request();
  }
  function roomAt(e) {
    const hits=mode==='building'?model?.levelHits:model?.hits;
    if(!hits?.length) return;
    const b=canvas.getBoundingClientRect();
    cursor.set((e.clientX-b.left)/b.width*2-1,-(e.clientY-b.top)/b.height*2+1);
    ray.setFromCamera(cursor,camera);
    const data=ray.intersectObjects(hits,false)[0]?.object.userData;
    return data?.room || (data?.floor?{floor:data.floor}:null);
  }
  canvas.addEventListener('pointerdown',e=>{start=[e.clientX,e.clientY];});
  canvas.addEventListener('pointerup',e=>{
    if(start && e.button===0 && Math.hypot(e.clientX-start[0],e.clientY-start[1])<5) {
      const r=roomAt(e);
      if(r?.floor && mode==='building') onFloor?.(r.floor.id);
      else if(r) onPick(r);
    }
    start=null;
  });
  canvas.addEventListener('pointermove',e=>{
    const r=!e.buttons && roomAt(e), id=mode==='building' && r?.floor?'floor:'+r.floor.id:r?.id;
    if(hovered!==id){hovered=id;canvas.title=r?.name || '';canvas.style.cursor=id?'pointer':'';changeColor();request();}
    tooltip.hidden=!(mode==='building' && r?.floor);
    if(!tooltip.hidden) {
      const bounds=container.getBoundingClientRect();
      tooltip.textContent=r.floor.name+' · Ver ambientes';
      tooltip.style.left=Math.min(Math.max(8,e.clientX-bounds.left-65),Math.max(8,bounds.width-185))+'px';
      tooltip.style.top=Math.max(8,e.clientY-bounds.top-42)+'px';
    }
  });
  canvas.addEventListener('pointerleave',()=>{hovered=null;canvas.title='';tooltip.hidden=true;changeColor();request();});
  orbit.addEventListener('start',()=>{cameraMove=null;});
  orbit.addEventListener('change',request);
  new ResizeObserver(resize).observe(container);
  return {set,reset,resize,highlightFloor(id){if(mode!=='building')return;hovered=id?'floor:'+id:null;changeColor();request();},zoom(factor){camera.zoom=T.MathUtils.clamp(camera.zoom*factor,orbit.minZoom,orbit.maxZoom);camera.updateProjectionMatrix();request();}, show(visible){canvas.hidden=labels.hidden=!visible;if(visible){resize();request();}}};
}
