import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {type V,type Quad,plus,scale,planeCorners,surfacePoint} from './geometry.ts';
import {type Model,type Gizmo} from './model.ts';
import {studyMarks,type StudyFocus} from './study-scene.ts';
export type Pick={name:string,cell?:number,member?:string};
type Hit=Pick & {handle?:number};
const blue=0x408af5, teal=0x16a894, amber=0xf0a02b;
const v=(p:V)=>new T.Vector3(...p);
function points(ps:V[]){return new T.BufferGeometry().setFromPoints(ps.map(v));}

export function makeViewport(host:HTMLElement,onPick:(pick:Pick)=>void,onHandle:(i:number)=>void,
  drag:(state:'start'|'preview'|'end'|'cancel',p:V,d:V)=>void,onGround?:(p:V)=>void){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.domElement.setAttribute('aria-label','Interactive 3D viewport');
  host.prepend(renderer.domElement);
  const labels=document.createElement('div');labels.className='labels';host.append(labels);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,0.05,1200);
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=true;
  orbit.target.set(0,1.4,0);
  camera.position.set(6.7,5,10.4);
  orbit.update();
  const grid=new T.GridHelper(26,26,0x404755,0x303744);scene.add(grid);
  const content=new T.Group(), decorations=new T.Group();
  scene.add(content,decorations);
  const proxy=new T.Object3D();scene.add(proxy);
  const control=new TransformControls(camera,renderer.domElement);
  scene.add(control.getHelper());
  const ray=new T.Raycaster();
  const pointer=new T.Vector2();
  const targets:T.Object3D[]=[];
  const tempColor=new T.Color();
  let color={background:0x141820,text:0xe0e9fa,muted:0x8b98ac};
  let labelData:{point:T.Vector3,element:HTMLElement,nearOnly:boolean}[]=[];
  let isDragging=false,swallowUntil=0,active:Gizmo|undefined;
  let down:{x:number,y:number}|undefined;
  let candidates:Set<string>|undefined;
  const report=(phase:'start'|'preview'|'end'|'cancel')=>{
    drag(phase,proxy.position.toArray(),new T.Vector3(1,0,0).applyQuaternion(proxy.quaternion).toArray());
  };
  control.addEventListener('dragging-changed',event=>{orbit.enabled=!event.value;});
  control.addEventListener('mouseDown',()=>{isDragging=true;report('start');});
  control.addEventListener('objectChange',()=>{if(isDragging)report('preview');});
  control.addEventListener('mouseUp',()=>{if(isDragging){isDragging=false;swallowUntil=performance.now()+160;report('end');}});
  function cancel(){
    if(!isDragging)return;
    control.reset(); isDragging=false; control.dragging=false; control.axis=null;orbit.enabled=true;
    swallowUntil=performance.now()+160; report('cancel');
  }
  renderer.domElement.addEventListener('pointercancel',cancel);
  window.addEventListener('blur',cancel);
  renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};});
  renderer.domElement.addEventListener('pointerup',e=>{
    if(!down||Math.hypot(down.x-e.clientX,down.y-e.clientY)>6||e.button!==0||isDragging||performance.now()<swallowUntil)return;
    const bounds=renderer.domElement.getBoundingClientRect();
    pointer.set(2*(e.clientX-bounds.left)/bounds.width-1,1-2*(e.clientY-bounds.top)/bounds.height);
    ray.setFromCamera(pointer,camera);
    ray.params.Line!.threshold=0.058*camera.position.distanceTo(orbit.target)/11;
    const hits=ray.intersectObjects(targets,false).filter(h=>h.object.visible&&(!candidates||candidates.has(h.object.userData.hit.name)));
    const chosen=hits.find(h=>h.object.userData.hit.handle!==undefined)
      ??hits.find(h=>h.object.userData.priority===2)
      ??hits.find(h=>h.object.userData.priority===1)
      ??hits[0];
    if(!chosen){if(candidates&&onGround){const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3());if(point)onGround(point.toArray());}return;}
    const hit=chosen.object.userData.hit as Hit;
    if(hit.handle!==undefined)onHandle(hit.handle);
    else onPick({name:hit.name,member:hit.member,cell:chosen.object.userData.panelBatch&&chosen.faceIndex!=null?Math.floor(chosen.faceIndex/10):hit.cell});
  });
  function clear(g:T.Group){
    while(g.children.length){const obj=g.children[0] as T.Mesh;g.remove(obj);
      obj.geometry?.dispose();const mat=obj.material;if(Array.isArray(mat))mat.forEach(m=>m.dispose());else mat?.dispose();}
  }
  function put(obj:T.Object3D,hit?:Hit,priority=0,container=content){
    container.add(obj);if(hit){obj.userData={hit,priority};targets.push(obj);}return obj;
  }
  function label(text:string,position:V,selected=false,nearOnly=false){
    const span=document.createElement('span');span.textContent=text;span.classList.toggle('strong',selected);
    labels.append(span);labelData.push({point:v(position),element:span,nearOnly});
  }
  function dot(p:V,c:number,hit:Hit,r=0.085,group=content){
    const mesh=new T.Mesh(new T.SphereGeometry(r,12,8),new T.MeshBasicMaterial({color:c,depthTest:group!==decorations}));
    mesh.position.copy(v(p)); if(group===decorations)mesh.renderOrder=8;
    put(mesh,hit,2,group);
  }
  function stroke(ps:V[],c:number,hit?:Hit,opacity=1){
    return put(new T.Line(points(ps),new T.LineBasicMaterial({color:c,transparent:opacity<1,opacity})),hit,1);
  }
  function quad(q:Quad,c:number,hit?:Hit,opacity=1,edges=false){
    const geom=points(q);geom.setIndex([0,1,2,0,2,3]);
    put(new T.Mesh(geom,new T.MeshBasicMaterial({color:c,side:T.DoubleSide,opacity,transparent:opacity<1,depthWrite:opacity===1})),hit);
    if(edges)stroke([...q,q[0]],c,undefined,Math.min(1,opacity+0.28));
  }
  function solid(faces:{quad:Quad;color:number}[],hit:Hit){
    const positions:number[]=[],colors:number[]=[],indices:number[]=[];
    for(const {quad,color} of faces){
      const i=positions.length/3;tempColor.setHex(color);
      for(const p of quad){positions.push(...p);colors.push(tempColor.r,tempColor.g,tempColor.b);}
      indices.push(i,i+1,i+2,i,i+2,i+3);
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(indices);
    put(new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})),hit);
  }
  // Five quads per cell, two triangles per quad. The raycaster's face index
  // maps to this evaluation's cell order, never to a durable model ID.
  function drawPanels(entry:import('./geometry.ts').Panels,hit:Hit,selectedCell:number|undefined){
    const positions:number[]=[],colors:number[]=[],indices:number[]=[];
    function face(q:Quad,c:number){
      const at=positions.length/3;tempColor.setHex(c);
      for(const p of q){positions.push(...p);colors.push(tempColor.r,tempColor.g,tempColor.b);}
      indices.push(at,at+1,at+2,at,at+2,at+3);
    }
    for(const [i,cell] of entry.items.entries()){
      const center=scale(cell.corners.reduce((sum,p)=>plus(sum,p),[0,0,0] as V),0.25);
      const bottom=cell.corners.map(p=>plus(center,scale([p[0]-center[0],p[1]-center[1],p[2]-center[2]],0.94))) as Quad;
      const top=bottom.map(p=>plus(p,scale(cell.normal,cell.depth))) as Quad;
      const on=i===selectedCell;
      const shade=tempColor.setHSL(0.58,0.22,Math.max(0.20,Math.min(0.73,0.72-cell.depth*0.72))).getHex();
      face(top,on?blue:shade);
      for(let j=0;j<4;j++){const k=(j+1)%4;face([bottom[j],bottom[k],top[k],top[j]],on?0x2b61ad:(j%2?0x4b5969:0x35404f));}
    }
    const mesh=new T.BufferGeometry();
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));mesh.setIndex(indices);
    put(new T.Mesh(mesh,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})),hit).userData.panelBatch=true;
  }
  function draw(model:Model,pick:Pick|undefined,rules:Gizmo[],activeIndex:number|undefined,inputs:Set<string>,picking:Set<string>|undefined,study?:StudyFocus){
    candidates=picking;
    clear(content);clear(decorations);targets.length=0;labelData=[];labels.replaceChildren();
    const all=[...model.entries.values()];
    const gallery=model.source.startsWith('// Command examples - one editable model');
    const loftNames=new Set(all.filter(e=>e.op==='guideGrid').map(e=>e.args[0].target));
    const rails=new Set(all.filter(e=>loftNames.has(e.name)).flatMap(e=>e.args.map(a=>a.target)));
    const railPoints=new Set(all.filter(e=>rails.has(e.name)).flatMap(e=>e.args.map(a=>a.target)));
    const guideStudy=all.some(e=>e.op==='guideGrid');
    const hasPanels=all.some(e=>typeof e.value==='object'&&e.value.kind==='panels');
    const hasGrid=all.some(e=>typeof e.value==='object'&&e.value.kind==='grid');
    for(const e of all){
      if(!e.def)continue;
      const g=e.value, hit={name:e.name};
      if(typeof g!=='object')continue;
      const selected=pick?.name===e.name,related=inputs.has(e.name),candidate=picking?.has(e.name);
      const c=selected?blue:candidate?amber:related?teal:color.text;
      if(g.kind==='point'&&(!guideStudy||!railPoints.has(e.name)||selected||candidate||study?.guides)){
        dot(g.p,c,hit,selected||candidate?0.112:0.083);label(e.name,plus(g.p,[0,0.18,0]),selected||!!candidate,gallery&&!selected);
      }
      if(g.kind==='vector'&&selected){
        const consumer=all.find(x=>x.op==='vectorLine'&&x.args[1].target===e.name);
        const base=consumer?.args[0].target?model.entries.get(consumer.args[0].target)?.value:undefined;
        const origin:V=typeof base==='object'&&base.kind==='point'?base.p:[0,1,0],end=plus(origin,scale(g.p,2));
        stroke([origin,end],c,hit);dot(end,c,hit,.08);label(e.name,plus(end,[0,.16,0]),true);
      }
      if(g.kind==='line'){
        stroke([g.a,g.b],e.op==='intersection'&&!selected?amber:c,hit);
        const mid=scale(plus(g.a,g.b),0.5);label(e.name,plus(mid,[0,0.13,0]),selected,gallery&&!selected);
      }
      if(g.kind==='plane')quad(planeCorners(g),selected||related||candidate?c:color.muted,hit,selected?0.3:0.13,true);
      if(g.kind==='surface'){
        const showing=selected||candidate||!hasGrid;
        if(showing)for(let i=0;i<24;i++){const a=i/24,b=(i+1)/24;quad([surfacePoint(g,a,0),surfacePoint(g,b,0),surfacePoint(g,b,1),surfacePoint(g,a,1)],c,hit,0.22);}
      }
      if(g.kind==='grid'&&(!hasPanels||selected||candidate)){
        for(const cell of g.cells){quad(cell.corners,c,hit,0.17,true);}
      }
      if(g.kind==='panels')drawPanels(g,hit,selected?pick.cell:undefined);
    }
    if(study)for(const m of studyMarks(model,pick,study,picking)){
      if(m.faces)solid(m.faces,m.pick);
      if(m.shape==='line')stroke(m.points,m.color,m.pick,m.opacity);
      if(m.shape==='face')quad(m.points as Quad,m.color,m.pick,m.opacity);
      if(m.shape==='point')dot(m.points[0],m.color,m.pick,.045);
      if(m.label)label(m.label,m.points[Math.floor(m.points.length/2)],pick?.name===m.pick.name,gallery&&pick?.name!==m.pick.name);
    }
    if(gallery){
      label('01 Lines and planes',[-12,5,1]);label('02 Rails and loft',[-5,4,-5]);label('03 Fields and arrays',[0,4.5,0]);label('04 Guide-driven facade',[12,5,0]);
    }
    rules.forEach((g,i)=>{
      if(i!==activeIndex && !picking)dot(g.position,g.mode==='length'?amber:teal,{name:pick!.name,handle:i},0.105,decorations);
    });
  }
  // Generic primitive adapter used by independently executable projects.
  function drawPrimitives(marks:{pick:Pick;primitive:import('../portable-project/runtime.ts').Primitive;label?:string}[],pick?:Pick,eligible?:Set<string>,rules:Gizmo[]=[],activeIndex?:number){
    candidates=eligible;clear(content);clear(decorations);targets.length=0;labelData=[];labels.replaceChildren();
    for(const {pick:hit,primitive:p,label:title} of marks){
      const selected=pick?.name===hit.name&&(!pick.member||hit.member===pick.member);
      const c=selected?blue:eligible?.has(hit.name)?amber:p.color??color.text;
      if(p.type==='point')dot(p.points[0],c,hit,.085);
      if(p.type==='line')stroke(p.points,c,hit,p.opacity??1);
      if(p.type==='quad')quad(p.points as Quad,c,hit,p.opacity??1,true);
      if(title)label(title,p.points[Math.floor(p.points.length/2)],selected);
    }
    rules.forEach((g,i)=>{if(i!==activeIndex&&!eligible&&pick)dot(g.position,teal,{name:pick.name,handle:i},.105,decorations)});
  }
  function setCamera(preset:string){
    const target=orbit.target.clone(),distance=camera.position.distanceTo(target);
    camera.position.copy(target).addScaledVector(preset==='front'?new T.Vector3(0,0,1):new T.Vector3(.09,.58,1).normalize(),distance);orbit.update();
  }
  function useGizmo(g?:Gizmo){
    if(isDragging)return;
    active=g;
    control.detach();if(!g)return;
    proxy.position.copy(v(g.position));proxy.quaternion.identity();
    if(g.direction)proxy.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),v(g.direction));
    control.setMode(g.mode==='vector'?'rotate':'translate');
    control.setSpace(g.mode==='length'?'local':'world');
    control.showX=true;control.showY=g.mode!=='length';control.showZ=g.mode!=='length';
    control.showXY=g.mode!=='length';control.showYZ=g.mode!=='length';control.showXZ=g.mode!=='length';
    control.showXYZE=g.mode!=='length';
    control.setSize(0.67);control.attach(proxy);
  }
  function theme(){
    const style=getComputedStyle(host);
    const hex=(name:string,fallback:number)=>{const s=style.getPropertyValue(name).trim();return /^#[\da-f]{6}$/i.test(s)?parseInt(s.slice(1),16):fallback;};
    color={background:hex('--scene',0x141820),text:hex('--scene-ink',0xe0e9fa),muted:hex('--scene-muted',0x8b98ac)};
    scene.background=new T.Color(color.background);
    grid.material.color.setHex(hex('--scene-grid',0x303744));grid.material.transparent=true;grid.material.opacity=0.27;
  }
  let fitWide=false;
  function fitProjection(w:number,h:number){
    camera.aspect=w/h;camera.zoom=fitWide?Math.min(1,camera.aspect/1.28):1;
    camera.updateProjectionMatrix();
  }
  const size=new ResizeObserver(()=>{
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    renderer.setSize(w,h,false);fitProjection(w,h);
  });size.observe(host);
  renderer.setAnimationLoop(()=>{
    orbit.update();renderer.render(scene,camera);
    for(const a of labelData){const p=a.point.clone().project(camera);
      a.element.hidden=p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1||a.nearOnly&&camera.position.distanceTo(orbit.target)>22;
      if(!a.element.hidden)a.element.style.transform='translate('+
        ((p.x+1)*host.clientWidth/2)+'px,'+((1-p.y)*host.clientHeight/2)+'px) translate(-50%, -100%)';
    }
  });
  theme();
  return {draw,drawPrimitives,setCamera,useGizmo,theme,cancel,frameAll(){
    const box=new T.Box3().setFromObject(content);if(box.isEmpty())return;
    const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
    fitWide=true;if(host.clientWidth&&host.clientHeight)fitProjection(host.clientWidth,host.clientHeight);
    const fov=2*Math.atan(Math.tan(camera.fov*Math.PI/360)/camera.zoom);
    const horizontal=2*Math.atan(Math.tan(fov/2)*camera.aspect);
    const dist=Math.max(size.x/(2*Math.tan(horizontal/2)),size.y/(2*Math.tan(fov/2)),size.z)*1.22+4;
    orbit.target.copy(center);camera.position.copy(center).addScaledVector(new T.Vector3(.09,.58,1).normalize(),dist);
    grid.scale.setScalar(2);orbit.update();
  },frame(facade:boolean,wide=false){
    grid.scale.setScalar(1);
    fitWide=wide;
    if(host.clientWidth&&host.clientHeight)fitProjection(host.clientWidth,host.clientHeight);
    orbit.target.set(0,facade?1.75:1.4,0);
    camera.position.set(facade?5.7:6.7,facade?4.7:5,facade?10.8:10.4);
    orbit.update();
  }};
}
