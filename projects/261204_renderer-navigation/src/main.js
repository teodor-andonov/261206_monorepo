import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {demo,prepare} from './model.js';
import {readRhino} from './rhino.js';
import {backendOrder,geometry,makeEngine,makeScene,rendererNames} from './engines.js';
import {firstPersonDirection,createCollision,walkerFromEye,walkStep,flyStep,lookAngles,maxCollisionTriangles} from './navigation.js';
import themeCss from '../testlab-theme.css?inline';
import './style.css';
const themeStyle=document.createElement('style'); themeStyle.textContent=themeCss; document.head.append(themeStyle);

const $=id=>document.getElementById(id);
const viewport=$('viewport'), surface=$('renderSurface'), notice=$('notice');
const sharedScene=makeScene();
let requestedRenderer='webgpu',renderAttempt=0,startingRenderer=false;
const perspective=new T.PerspectiveCamera(48,1,.01,1e5);
const ortho=new T.OrthographicCamera(-10,10,10,-10,.01,1e5);
const orbit=new OrbitControls(perspective,viewport);
orbit.enableDamping=true; orbit.dampingFactor=.14; orbit.zoomToCursor=true;
orbit.minDistance=.06; orbit.maxDistance=1e5; orbit.maxPolarAngle=Math.PI-.02;
let camera=perspective, target=orbit.target;
let model, objects=[], engine, loadAttempt=0, selected=null, yaw=0,pitch=0, walker=null, jump=false;
let frameMotion=null,pivotPoint=null,pivotUntil=0;
let installMs=0, last=performance.now(), metricsAt=last, intervals=[], cpu=[], draws=null, background='#e8e8e6';
const keys=new Set(), ray=new T.Raycaster(), ndc=new T.Vector2();
let navMode='orbit';
const mode=()=>navMode;
const walkAvailable=()=>model.triangles<=maxCollisionTriangles;
let pointer=null;

function theme(){background=getComputedStyle(document.documentElement).getPropertyValue('--view').trim()||'#e8e8e6';}
window.addEventListener('testlab:themechange',theme);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',theme);theme();

function size(){
  const w=Math.max(1,viewport.clientWidth),h=Math.max(1,viewport.clientHeight);
  perspective.aspect=w/h; perspective.updateProjectionMatrix();
  const half=ortho.top;
  ortho.left=-half*w/h;ortho.right=half*w/h;ortho.updateProjectionMatrix();
  engine?.resize(w,h);
}
new ResizeObserver(size).observe(viewport);

function setProjection(kind){
  const previous=camera;
  camera=kind==='orthographic'&&mode()==='orbit'?ortho:perspective;
  if(previous!==camera){
    camera.position.copy(previous.position);
    if(camera===ortho){
      const half=Math.max(.01,previous.position.distanceTo(target)*Math.tan(T.MathUtils.degToRad(perspective.fov/2)));
      ortho.top=half;ortho.bottom=-half;ortho.zoom=1;
    }else{
      const distance=ortho.top/ortho.zoom/Math.tan(T.MathUtils.degToRad(perspective.fov/2));
      perspective.position.copy(target).addScaledVector(previous.position.clone().sub(target).normalize(),distance);
    }
    orbit.object=camera;camera.lookAt(target);size();
  }
}

function fit(bounds=model.bounds,{direction=[1,.65,1.15],smooth=false}={}){
  const center=bounds.getCenter(new T.Vector3()), span=bounds.getSize(new T.Vector3());
  const radius=Math.max(.04,span.length()/2);
  const vertical=T.MathUtils.degToRad(perspective.fov/2), horizontal=Math.atan(Math.tan(vertical)*perspective.aspect);
  const distance=1.16*radius/Math.sin(Math.min(vertical,horizontal));
  const destination=center.clone().addScaledVector(new T.Vector3(...direction).normalize(),distance);
  perspective.near=Math.max(.001,radius/10000); perspective.far=Math.max(1e3,distance*30);
  const half=1.14*radius/Math.min(1,perspective.aspect);
  ortho.near=perspective.near;ortho.far=perspective.far;
  if(smooth){
    frameMotion={at:performance.now(),from:camera.position.clone(),to:destination,start:target.clone(),end:center,zoom:ortho.zoom,half0:ortho.top,half1:half};
  }else{
    frameMotion=null;target.copy(center);camera.position.copy(destination);
    ortho.top=half;ortho.bottom=-half;ortho.zoom=1;size();camera.lookAt(target);orbit.update();
  }
}

function updateHints(){
  const m=mode();
  $('preset').disabled=m!=='orbit';$('projection').disabled=m!=='orbit';$('view').disabled=m!=='orbit';
  $('reticle').hidden=m==='orbit';$('motion').hidden=m==='orbit';$('speedControl').hidden=m==='orbit';
  for(const b of $('motion').querySelectorAll('button'))
    b.hidden=m==='walk'?['KeyQ','KeyE'].includes(b.dataset.key):['Space','KeyC'].includes(b.dataset.key);
  $('hints').textContent=m==='orbit'
    ? ($('preset').value==='rhino'?'Right-drag to orbit · Shift + right-drag to pan.':'Left-drag to orbit · right-drag to pan.')
      +' Scroll or pinch to zoom · double-click a surface for its orbit pivot.'
    : m==='walk'?'Drag or lock pointer to look · WASD / arrows to walk · Shift to sprint · Space to jump · hold C to crouch.'
    :'Drag or lock pointer to look · WASD / arrows to move · Q/E down/up · Shift to boost.';
}

function navigation(next){
  const old=mode(), wasOrbit=orbit.enabled;
  const eye=next==='orbit'?null:camera.position.clone();
  const direction=next==='orbit'?null:camera.getWorldDirection(new T.Vector3());
  if(next==='walk'&&!walkAvailable()){$('navigation').value=old;return;}
  if(next==='orbit'&&document.pointerLockElement===viewport)document.exitPointerLock();
  frameMotion=null;
  $('navigation').value=next;navMode=next;
  orbit.enabled=next==='orbit';
  setProjection($('projection').value);
  if(next!=='orbit'&&next!==old){
    camera.position.copy(eye);
    yaw=Math.atan2(direction.x,-direction.z);
    pitch=Math.max(-1.52,Math.min(1.52,Math.asin(direction.y)));
    if(next==='walk'){
      if(model.walkTree===undefined)model.walkTree=createCollision(model.parts);
      walker=walkerFromEye(eye,model.walkTree,model.bounds.min.y);
    }
    target.copy(eye).add(firstPersonDirection(yaw,pitch));camera.lookAt(target);
    viewport.focus({preventScroll:true});
  }else if(next==='orbit'&&!wasOrbit){
    target.copy(camera.position).addScaledVector(firstPersonDirection(yaw,pitch),6);
    camera.lookAt(target);orbit.update();
  }
  keys.clear();pointer=null;jump=false;updateHints();
}

function look(dx,dy){
  ({yaw,pitch}=lookAngles(yaw,pitch,dx,dy));
}
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===viewport&&mode()!=='orbit')look(e.movementX,e.movementY);});
document.addEventListener('pointerlockchange',()=>{keys.clear();pointer=null;});
function lockPointer(){
  if(!viewport.requestPointerLock){setNotice('Pointer lock is unavailable. Drag to look instead.');return;}
  if(mode()==='orbit')navigation('fly');
  viewport.focus({preventScroll:true});
  try{
    const pending=viewport.requestPointerLock?.();
    if(pending?.catch)pending.catch(()=>{notice.textContent='Pointer lock is unavailable. Drag to look instead.';});
  }catch{notice.textContent='Pointer lock is unavailable. Drag to look instead.';}
}
function setControlPreset(){
  orbit.mouseButtons.LEFT=$('preset').value==='rhino'?null:T.MOUSE.ROTATE;
  orbit.mouseButtons.MIDDLE=T.MOUSE.PAN;
  orbit.mouseButtons.RIGHT=$('preset').value==='rhino'?T.MOUSE.ROTATE:T.MOUSE.PAN;
  updateHints();
}
function hit(event){
  if(!engine)return;
  const r=viewport.getBoundingClientRect();
  ndc.set(2*(event.clientX-r.left)/r.width-1,1-2*(event.clientY-r.top)/r.height);
  camera.updateMatrixWorld(true);ray.setFromCamera(ndc,camera);
  return ray.intersectObjects(objects,false)[0];
}
function pick(event){
  const item=hit(event);select(item?.object.userData.id??null);
  return item;
}
viewport.addEventListener('contextmenu',e=>e.preventDefault());
viewport.addEventListener('pointerdown',e=>{
  if(e.target.closest('button')||(e.button!==0&&mode()!=='orbit')||document.pointerLockElement===viewport)return;
  frameMotion=null; $('view').value='';
  if(pointer){pointer.multi=true;return;}
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,button:e.button,moved:false};
  if(mode()!=='orbit')viewport.setPointerCapture(e.pointerId);
});
viewport.addEventListener('pointermove',e=>{
  if(pointer?.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-pointer.sx,e.clientY-pointer.sy)>5)pointer.moved=true;
  if(mode()!=='orbit'){
    look(e.clientX-pointer.x,e.clientY-pointer.y);
    pointer.x=e.clientX;pointer.y=e.clientY;
  }
});
viewport.addEventListener('pointerup',e=>{
  if(pointer?.id!==e.pointerId)return;
  if(!pointer.moved&&!pointer.multi&&pointer.button===0)pick(e);
  pointer=null;
});
viewport.addEventListener('pointercancel',()=>pointer=null);
viewport.addEventListener('wheel',()=>{frameMotion=null;}, {passive:true});
viewport.addEventListener('dblclick',e=>{
  if(mode()!=='orbit')return;
  const item=pick(e);
  if(item){
    pivotPoint=item.point.clone();pivotUntil=performance.now()+1350;
    frameMotion={at:performance.now(),from:camera.position.clone(),to:camera.position.clone(),start:target.clone(),end:pivotPoint.clone(),zoom:ortho.zoom,half0:ortho.top,half1:ortho.top,keepZoom:true};
  }
});

const groupRows=new Map();
function renderTree(){
  const root=$('tree');root.replaceChildren();groupRows.clear();
  for(const e of model.entities.values()){
    let entry=groupRows.get(e.group);
    if(!entry){
      const details=document.createElement('details'), summary=document.createElement('summary');
      summary.textContent=e.group.replaceAll('::',' › ');
      details.open=model.entities.size<100&&groupRows.size<4;
      details.append(summary);root.append(details);entry={details,summary,entities:[],built:false};
      groupRows.set(e.group,entry);
      details.addEventListener('toggle',()=>details.open&&buildRows(entry));
    }
    entry.entities.push(e);
  }
  for(const entry of groupRows.values()){
    entry.summary.textContent+=` (${entry.entities.length})`;
    if(entry.details.open)buildRows(entry);
  }
}
function buildRows(entry){
  if(entry.built)return;entry.built=true;
  const chunk=document.createDocumentFragment();
  for(const e of entry.entities){
    const b=document.createElement('button');b.type='button';b.className='row';b.dataset.id=e.id;
    b.textContent=e.name;b.setAttribute('aria-pressed',String(e.id===selected));
    b.onclick=()=>select(e.id); b.ondblclick=()=>frameSelection();chunk.append(b);
  }
  entry.details.append(chunk);
}
function select(id){
  selected=id;
  for(const b of $('tree').querySelectorAll('button[data-id]'))b.setAttribute('aria-pressed',String(Number(b.dataset.id)===id));
  const inspector=$('inspector');inspector.replaceChildren();
  const e=model?.entities.get(id);
  if(!e){inspector.textContent='Select an object.';return;}
  const title=document.createElement('strong');title.textContent=e.name;inspector.append(title);
  const list=(pairs,parent)=>{
    const dl=document.createElement('dl');
    for(const [key,val] of pairs){
      const a=document.createElement('dt'),b=document.createElement('dd');a.textContent=key;b.textContent=val;dl.append(a,b);
    }
    parent.append(dl);
  };
  list([['ID',e.id],['Class',e.type??'Mesh'],['Layer',e.group]],inspector);
  for(const p of e.properties??[]){
    const d=document.createElement('details'),s=document.createElement('summary');s.textContent=p.name;
    d.open=p.name==='Rhino user text';d.append(s);list(p.properties,d);inspector.append(d);
  }
}

function frameSelection(){
  if(mode()!=='orbit')navigation('orbit');
  fit(model.entities.get(selected)?.bounds??model.bounds,{smooth:true});
}
function updateRendererStatus(){
  $('rendererPicker').querySelectorAll('button').forEach(button=>{
    button.setAttribute('aria-pressed',String(button.dataset.renderer===requestedRenderer));
  });
  $('rendererStatus').textContent=startingRenderer?`Starting ${rendererNames[requestedRenderer]}…`
    : engine?`Active: ${rendererNames[engine.kind]}${engine.kind===requestedRenderer?'':' (fallback)'}`
    :'Renderer unavailable';
}
function setBackendNotice(){
  if(!engine){setNotice('No rendering backend is available. The project browser and inspector still work.');return;}
  if(engine.kind==='cpu'){
    const message=requestedRenderer==='cpu'?'CPU preview uses simplified lighting.'
      :requestedRenderer==='webgl'?'WebGL 2 could not start. Using CPU preview.'
      :'Neither WebGPU nor WebGL 2 could start. Using CPU preview.';
    setNotice(message+(engine.simplified?' Dense models show bounding boxes for up to 2,000 parts.':''));
  }else if(engine.kind!==requestedRenderer)setNotice(`${rendererNames[requestedRenderer]} was unavailable. Using ${rendererNames[engine.kind]}.`);
  else setNotice();
}
async function startRenderer(preference=requestedRenderer,skip=null){
  const run=++renderAttempt,start=performance.now();
  requestedRenderer=preference;startingRenderer=true;updateRendererStatus();
  for(const candidate of backendOrder(preference)){
    if(candidate===skip)continue;
    const stage=document.createElement('canvas');
    try{
      const next=await makeEngine(stage,candidate);
      if(run!==renderAttempt){next.dispose();return;}
      if(next.kind===skip){next.dispose();continue;}
      next.setObjects(objects);
      const previous=engine;engine=next;
      surface.replaceChildren(stage);
      try{previous?.dispose();}catch{}
      installMs=performance.now()-start;size();
      intervals=[];cpu=[];draws=null;
      break;
    }catch{}
  }
  if(run!==renderAttempt)return;
  startingRenderer=false;updateRendererStatus();setBackendNotice();
}
for(const button of $('rendererPicker').querySelectorAll('button'))button.onclick=()=>{
  startRenderer(button.dataset.renderer);
};
let renderMessage='';
function setNotice(message=''){
  renderMessage=message; showNotice();
}
function showNotice(){
  const missing=model?.omitted?`${model.omitted} hidden or unsupported Rhino objects omitted.`:'';
  const units=model?.unitsAssumed?'Rhino file units were unspecified or unsupported; assuming metres.':'';
  notice.textContent=[renderMessage,missing,units].filter(Boolean).join(' ');
}

function setModel(next){
  model=prepare(next);walker=null;pivotPoint=null;
  const previous=objects;
  for(const m of previous){m.geometry.dispose();m.userData.base.dispose();}
  objects=model.parts.map(p=>{
    const base=new T.MeshStandardMaterial({
      color:new T.Color().setRGB(...p.color.slice(0,3),T.SRGBColorSpace),
      roughness:.86,side:T.DoubleSide,opacity:p.color[3],transparent:p.color[3]<1,
    });
    const m=new T.Mesh(geometry(p),base);
    m.userData={id:p.id,base};m.updateMatrixWorld();return m;
  });
  $('navigation').querySelector('[value=walk]').disabled=!walkAvailable();
  navigation('orbit');$('view').value='';fit();renderTree();select(null);
  sharedScene.setObjects(objects);
  if(engine){engine.setObjects(objects);setBackendNotice();}else if(!startingRenderer)startRenderer();
  intervals=[];cpu=[];draws=null;
}

let activeScene='pavilion';
async function loadScene(kind,file){
  const run=++loadAttempt;
  if(kind==='pavilion'||kind==='stress'){
    activeScene=kind;await setModel(demo(kind));return;
  }
  try{
    notice.textContent='Reading Rhino meshes locally…';
    const {getRhino}=await import('./rhino-runtime.js');
    const bytes=file?await file.arrayBuffer():await fetch(new URL('rhino-demo.3dm',new URL(import.meta.env.BASE_URL,location.href))).then(r=>{
      if(!r.ok)throw new Error('Could not fetch the bundled demo.');
      return r.arrayBuffer();
    });
    const rhino=await getRhino();
    const result=readRhino(rhino,new Uint8Array(bytes),file?.name??'Rhino pavilion');
    if(run!==loadAttempt)return;
    setModel(result);
    if(run===loadAttempt)activeScene=kind;
  }catch(e){if(run===loadAttempt){notice.textContent=e.message;$('scene').value=activeScene;}}
}
$('scene').onchange=()=>loadScene($('scene').value);
$('navigation').onchange=()=>{navigation($('navigation').value);viewport.focus();};
$('preset').onchange=setControlPreset;
$('projection').onchange=()=>{frameMotion=null;setProjection($('projection').value);};
const views={iso:[1,.65,1.15],top:[0,1,.001],front:[0,0,1],right:[1,0,0]};
$('view').onchange=()=>{const direction=views[$('view').value];if(direction)fit(model.bounds,{direction,smooth:true});};
$('speed').oninput=()=>{$('speedValue').textContent=Number($('speed').value).toFixed(2)+'×';};
$('file').onchange=()=>{
  const file=$('file').files[0];
  if(file){
    let option=$('scene').querySelector('[value=local]');
    if(!option){option=new Option('Local Rhino file','local');option.disabled=true;$('scene').append(option);}
    option.textContent=file.name;$('scene').value='local';loadScene('local',file);
  }
  $('file').value='';
};

const palette=$('palette'), search=$('search');
const actions={
  'Open local Rhino .3dm':()=>$('file').click(),
  'Fit model':()=>{if(mode()!=='orbit')navigation('orbit');fit(model.bounds,{smooth:true});},
  'Frame selection':frameSelection,
  'Reset orbit':()=>{navigation('orbit');fit();},
  'Walk':()=>navigation('walk'),
  'Lock pointer for first-person look':lockPointer,
  'Fly':()=>navigation('fly'),
};
function showActions(){
  const dest=$('actions');dest.replaceChildren();
  for(const [name,fn] of Object.entries(actions)){
    if(!name.toLowerCase().includes(search.value.trim().toLowerCase()))continue;
    if(name==='Walk'&&!walkAvailable())continue;
    const b=document.createElement('button');b.textContent=name;b.onclick=()=>{palette.close();fn();};dest.append(b);
  }
}
$('commands').onclick=()=>{search.value='';showActions();palette.showModal();search.focus();};search.oninput=showActions;
search.onkeydown=e=>{if(e.key==='Enter')$('actions').querySelector('button')?.click();};
const movement=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','Space','KeyC'];
window.addEventListener('keydown',e=>{
  if(e.target.closest('input,select,button,textarea')||palette.open)return;
  if(e.code==='KeyK'&&(e.metaKey||e.ctrlKey||!e.altKey)){e.preventDefault();$('commands').click();return;}
  if(mode()!=='orbit'&&movement.includes(e.code)){e.preventDefault();if(e.code==='Space'&&!e.repeat)jump=true;keys.add(e.code);}
  if(['Digit1','Digit2','Digit3'].includes(e.code)){const modes={Digit1:'orbit',Digit2:'walk',Digit3:'fly'};navigation(modes[e.code]);}
  if(e.code==='KeyL')lockPointer();
  if(e.code==='KeyF')frameSelection();
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>keys.clear());
for(const b of $('motion').querySelectorAll('button')){
  b.addEventListener('pointerdown',e=>{e.stopPropagation();b.setPointerCapture(e.pointerId);if(b.dataset.key==='Space')jump=true;keys.add(b.dataset.key);});
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(ev,e=>{e.stopPropagation();keys.delete(b.dataset.key);});
}
const held=(...options)=>+options.some(k=>keys.has(k));
function tick(now){
  requestAnimationFrame(tick);
  const dt=(now-last)/1000;last=now;
  if(mode()==='orbit'){
    if(frameMotion){
      const m=frameMotion,t=Math.min(1,(now-m.at)/300),ease=t*t*(3-2*t);
      camera.position.lerpVectors(m.from,m.to,ease);target.lerpVectors(m.start,m.end,ease);
      if(camera.isOrthographicCamera&&!m.keepZoom){
        ortho.top=T.MathUtils.lerp(m.half0,m.half1,ease);ortho.bottom=-ortho.top;
        ortho.zoom=T.MathUtils.lerp(m.zoom,1,ease);
        const halfWidth=ortho.top*perspective.aspect;ortho.left=-halfWidth;ortho.right=halfWidth;
        ortho.updateProjectionMatrix();
      }
      if(t===1)frameMotion=null;
    }
    orbit.update();
  }else if(model){
    const walking=mode()==='walk';
    const input={yaw,pitch,dt,forward:held('KeyW','ArrowUp')-held('KeyS','ArrowDown'),
      strafe:held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'),
      lift:held('KeyE')-held('KeyQ'),speed:(walking?3.2:5)*Number($('speed').value)*(held('ShiftLeft','ShiftRight')?1.9:1),
      crouch:keys.has('KeyC'),jump};
    const pos=walking?walkStep(walker,input):flyStep(camera.position,input);
    jump=false;
    camera.position.copy(pos);target.copy(pos).add(firstPersonDirection(yaw,pitch));camera.lookAt(target);
  }
  if(engine){
    const start=performance.now();
    try{
      sharedScene.update(selected,background);
      const count=engine.draw(sharedScene,camera,selected,background);
      if(count!==null){draws=count;if(dt<.25){intervals.push(dt*1000);cpu.push(performance.now()-start);}}
    }catch(e){
      const failed=engine.kind;try{engine.dispose();}catch{}engine=null;
      if(!startingRenderer)startRenderer(requestedRenderer,failed);
    }
  }
  const pivot=$('pivot');
  if(pivotPoint&&now<pivotUntil&&mode()==='orbit'&&engine){
    camera.updateMatrixWorld();
    const p=pivotPoint.clone().project(camera);
    pivot.hidden=p.z>1||p.z< -1||Math.abs(p.x)>1||Math.abs(p.y)>1;
    pivot.style.left=`${(p.x+1)*50}%`;pivot.style.top=`${(1-p.y)*50}%`;
  }else pivot.hidden=true;
  if(model&&now-metricsAt>500){
    const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN;
    const f=mean(intervals),c=mean(cpu);
    $('metrics').textContent=`${model.entities.size.toLocaleString()} elements · ${model.triangles.toLocaleString()} triangles\n`
      +(engine?`${Math.round(1000/f)||'–'} fps · ${Number.isFinite(c)?c.toFixed(2):'–'} ms CPU/frame\n${draws??'–'} ${engine.kind==='cpu'?'software objects':'draw calls'} · ${Math.round(installMs)} ms startup`:'Renderer inactive');
    intervals=[];cpu=[];metricsAt=now;
  }
}
loadScene('pavilion');setControlPreset();requestAnimationFrame(tick);
if(import.meta.env.PROD&&'serviceWorker' in navigator)
  navigator.serviceWorker.register(new URL('offline.js',new URL(import.meta.env.BASE_URL,location.href))).catch(()=>{});
