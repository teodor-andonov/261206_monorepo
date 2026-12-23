import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {keyPath,containsPath,type V,type Quad,type Primitive} from '../portable-project/core.ts';
import {selectionBlue,selectionFillBlue,editableOrange} from './focus-colors.ts';
export type Gizmo={label:string;mode:'point'|'vector'|'length';position:V;direction?:V};
export type Pick={name:string,cell?:number,member?:string,output?:boolean};
export const pickContains=(parent:Pick,child:Pick)=>parent.name===child.name&&(!parent.member||!!child.member&&containsPath(keyPath(parent.member),keyPath(child.member)));
export const picksOverlap=(a:Pick,b:Pick)=>pickContains(a,b)||pickContains(b,a);
type Hit=Pick & {handle?:number};
const pickKey=(p:Pick)=>JSON.stringify([p.name,p.member??'']);
const allowed=(candidates:Set<string>|undefined,p:Pick)=>!candidates||candidates.has(p.name)||candidates.has(pickKey(p));

const v=(p:V)=>new T.Vector3(...p);
function points(ps:V[]){return new T.BufferGeometry().setFromPoints(ps.map(v));}

export function makeViewport(host:HTMLElement,onPick:(pick:Pick,additive?:boolean)=>void,onHandle:(i:number)=>void,
  drag:(state:'start'|'preview'|'end'|'cancel',p:V,d:V)=>void,onGround?:(p:V)=>void,onEmpty?:()=>void,onDouble?:(pick:Pick)=>void){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.domElement.setAttribute('aria-label','Interactive 3D viewport');
  host.prepend(renderer.domElement);
  const labels=document.createElement('div');labels.className='labels';host.append(labels);
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,0.05,1200);
  camera.up.set(0,0,1);
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=false;
  orbit.target.set(0,0,1.4);
  camera.position.set(6.7,-10.4,5);
  orbit.update();
  const grid=new T.GridHelper(26,26,0x404755,0x303744);grid.rotation.x=Math.PI/2;scene.add(grid);
  const content=new T.Group(), decorations=new T.Group();
  scene.add(content,decorations);
  const proxy=new T.Object3D();scene.add(proxy);
  const control=new TransformControls(camera,renderer.domElement);
  scene.add(control.getHelper());
  // The gizmo uses conventional XYZ axis colors, not interaction-role colors.
  const ray=new T.Raycaster();
  const pointer=new T.Vector2();
  const targets:T.Object3D[]=[];
  let color={background:0x141820,text:0xe0e9fa,muted:0x8b98ac};
  let labelData:{point:T.Vector3,element:HTMLElement,nearOnly:boolean}[]=[];
  let dirty=true;orbit.addEventListener('change',()=>{dirty=true});
  let isDragging=false,swallowUntil=0,active:Gizmo|undefined;
  let down:{x:number,y:number}|undefined;
  let candidates:Set<string>|undefined,lastHit:Pick|undefined;
  const report=(phase:'start'|'preview'|'end'|'cancel')=>{
    drag(phase,proxy.position.toArray(),new T.Vector3(1,0,0).applyQuaternion(proxy.quaternion).toArray());
  };
  control.addEventListener('change',()=>{dirty=true});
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
    const hits=ray.intersectObjects(targets,false).filter(h=>h.object.visible&&allowed(candidates,h.object.userData.hit));
    const chosen=hits.find(h=>h.object.userData.hit.handle!==undefined)
      ??hits.find(h=>h.object.userData.priority===2)
      ??hits.find(h=>h.object.userData.priority===1)
      ??hits[0];
    if(!chosen){if(candidates&&onGround){const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3());if(point)onGround(point.toArray());}else onEmpty?.();lastHit=undefined;return;}
    const hit=chosen.object.userData.hit as Hit;
    if(hit.handle!==undefined)onHandle(hit.handle);
    else {lastHit={name:hit.name,member:hit.member};onPick(lastHit,e.ctrlKey||e.metaKey||e.shiftKey);}
  });
  renderer.domElement.addEventListener('dblclick',()=>{if(lastHit&&!candidates)onDouble?.(lastHit)});
  function clear(g:T.Group){
    while(g.children.length){const obj=g.children[0] as T.Mesh;g.remove(obj);
      obj.geometry?.dispose();const mat=obj.material;if(Array.isArray(mat))mat.forEach(m=>m.dispose());else mat?.dispose();}
  }
  function put(obj:T.Object3D,hit?:Hit,priority=0,container=content){
    container.add(obj);if(hit){obj.userData={hit,priority};targets.push(obj);}return obj;
  }
  function label(text:string,position:V,selected=false,nearOnly=false,focusRole?:string){
    const span=document.createElement('span');span.textContent=text;span.classList.toggle('strong',selected);if(focusRole)span.dataset.focusRole=focusRole;
    labels.append(span);labelData.push({point:v(position),element:span,nearOnly});
  }
  function dot(p:V,c:number,hit:Hit|undefined,r=0.085,group=content,opacity=1,overlay=false){
    const mesh=new T.Mesh(new T.SphereGeometry(r,12,8),new T.MeshBasicMaterial({color:c,depthTest:group!==decorations&&!overlay,transparent:opacity<1,opacity,depthWrite:opacity===1&&!overlay}));
    mesh.position.copy(v(p)); if(group===decorations||overlay)mesh.renderOrder=8;
    put(mesh,hit,2,group);
  }
  function stroke(ps:V[],c:number,hit?:Hit,opacity=1,overlay=false){
    const line=new T.Line(points(ps),new T.LineBasicMaterial({color:c,transparent:opacity<1,opacity,depthWrite:opacity===1&&!overlay,depthTest:!overlay}));if(overlay)line.renderOrder=8;return put(line,hit,1);
  }
  // Generic primitive adapter used by independently executable projects.
  function drawPrimitives(marks:{pick:Pick;primitive:Primitive;label?:string;selectable?:boolean;selected?:boolean;focusRole?:'target'|'context'|'handles'|'inputs'|'derived'}[],pick?:Pick,eligible?:Set<string>,rules:Gizmo[]=[],activeIndex?:number,multi:Pick[]=[] ){
    dirty=true;candidates=eligible;clear(content);clear(decorations);targets.length=0;labelData=[];labels.replaceChildren();
    // One mesh and one edge buffer per member/appearance, instead of a mesh and line per face.
    // Pick identity remains attached to the whole member while geometry batches reduce idle/drag draw calls.
    const batches=new Map<string,{hit:Pick;color:number;opacity:number;quads:Quad[];ghost?:boolean;upstream?:boolean;selected:boolean;selectable:boolean}>();
    for(const {pick:hit,primitive:p,label:title,focusRole,selectable,selected:markSelected} of marks){
      const selected=focusRole!=='context'&&selectable!==false&&(markSelected||[...(pick?[pick]:[]),...multi].some(p=>pickContains(p,hit)));
      const c=selected?(p.type==='quad'?selectionFillBlue:selectionBlue):eligible&&allowed(eligible,hit)&&!focusRole?color.text:p.color??color.text;
      const opacity=selected||focusRole==='target'?1:p.opacity??1;
      const hitTarget=focusRole==='context'||selectable===false?undefined:hit;
      if(p.type==='point')dot(p.points[0],c,hitTarget,.085,content,opacity,focusRole==='handles');
      if(p.type==='line')stroke(p.points,c,hitTarget,opacity,focusRole==='handles'||focusRole==='inputs'||focusRole==='derived');
      if(p.type==='quad'){const key=JSON.stringify([hit.name,hit.member,c,opacity,!!hitTarget]);let batch=batches.get(key);if(!batch){batch={hit,color:c,opacity,selected,selectable:!!hitTarget,quads:[],ghost:!!focusRole&&focusRole!=='target',upstream:focusRole==='inputs'||focusRole==='derived'};batches.set(key,batch)}batch.quads.push(p.points as Quad);}
      if(title)label(title,p.points[Math.floor(p.points.length/2)],selected,false,focusRole);
    }
    for(const {hit,color,opacity,quads,ghost,upstream,selected,selectable} of batches.values()){
      const positions:number[]=[],indices:number[]=[],edges:number[]=[],seenEdges=new Set<string>();
      for(const q of quads){
        const i=positions.length/3;positions.push(...q.flat());indices.push(i,i+1,i+2,i,i+2,i+3);
        for(let j=0;j<4;j++){const a=q[j],b=q[(j+1)%4],key=[a.join(','),b.join(',')].sort().join('|');if(!seenEdges.has(key)){seenEdges.add(key);edges.push(...a,...b)}}
      }
      const mesh=new T.BufferGeometry();mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));mesh.setIndex(indices);
      put(new T.Mesh(mesh,new T.MeshBasicMaterial({color,side:T.DoubleSide,opacity,transparent:opacity<1,depthWrite:opacity===1,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})),selectable?hit:undefined);
      const edgeBuffer=new T.BufferGeometry();edgeBuffer.setAttribute('position',new T.Float32BufferAttribute(edges,3));
      const edgesMesh=new T.LineSegments(edgeBuffer,new T.LineBasicMaterial({color:selected?selectionBlue:new T.Color(color).multiplyScalar(.56),opacity:Math.min(1,opacity+(ghost?.08:.3)),transparent:opacity<.92,depthWrite:opacity===1&&!upstream,depthTest:!upstream}));if(upstream)edgesMesh.renderOrder=3;put(edgesMesh);
    }
    host.dataset.pickableNames=JSON.stringify([...new Set(targets.map(o=>o.userData.hit?.name).filter(Boolean))]);
    const handleColor=editableOrange;
    rules.forEach((g,i)=>{if(i!==activeIndex&&!eligible&&pick)dot(g.position,handleColor,{name:pick.name,handle:i},.105,decorations)});
  }
  function setCamera(preset:string){
    dirty=true;const target=orbit.target.clone(),distance=camera.position.distanceTo(target);
    camera.position.copy(target).addScaledVector(preset==='front'?new T.Vector3(0,-1,0):new T.Vector3(.09,-1,.58).normalize(),distance);orbit.update();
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
    dirty=true;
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
    renderer.setSize(w,h,false);fitProjection(w,h);dirty=true;
  });size.observe(host);
  renderer.setAnimationLoop(()=>{
    const changed=orbit.update();if(!dirty&&!changed)return;dirty=false;renderer.render(scene,camera);host.dataset.cameraDirection=camera.position.clone().sub(orbit.target).normalize().toArray().join(',');host.dataset.cameraPosition=camera.position.toArray().join(',');
    for(const a of labelData){const p=a.point.clone().project(camera);
      a.element.hidden=p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1||a.nearOnly&&camera.position.distanceTo(orbit.target)>22;
      if(!a.element.hidden)a.element.style.transform='translate('+
        ((p.x+1)*host.clientWidth/2)+'px,'+((1-p.y)*host.clientHeight/2)+'px) translate(-50%, -100%)'+(active&&a.element.classList.contains('strong')?' translateY(-16px)':'');
    }
  });
  theme();
  return {drawPrimitives,setCamera,useGizmo,theme,cancel,
    cameraSnapshot(){return {position:camera.position.toArray(),target:orbit.target.toArray(),zoom:camera.zoom,fitWide,gridScale:grid.scale.x}},
    restoreCamera(snapshot:{position:V;target:V;zoom:number;fitWide:boolean;gridScale:number}){camera.position.fromArray(snapshot.position);orbit.target.fromArray(snapshot.target);camera.zoom=snapshot.zoom;fitWide=snapshot.fitWide;grid.scale.setScalar(snapshot.gridScale);if(host.clientWidth&&host.clientHeight)fitProjection(host.clientWidth,host.clientHeight);orbit.update();dirty=true},
    frameAll(picks:Pick[]=[]){
    const box=picks.length?targets.filter(o=>picks.some(p=>o.userData.hit&&pickContains(p,o.userData.hit))).reduce((b,o)=>b.expandByObject(o),new T.Box3()):new T.Box3().setFromObject(content);if(box.isEmpty())return;
    const center=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
    const back=camera.position.clone().sub(orbit.target).normalize();
    if(back.lengthSq()<1e-10)back.set(.09,-1,.58).normalize();
    const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion),up=new T.Vector3(0,1,0).applyQuaternion(camera.quaternion);
    fitWide=true;if(host.clientWidth&&host.clientHeight)fitProjection(host.clientWidth,host.clientHeight);
    const vertical=2*Math.atan(Math.tan(camera.fov*Math.PI/360)/camera.zoom),horizontal=2*Math.atan(Math.tan(vertical/2)*camera.aspect);
    let dist=4;
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
     const delta=new T.Vector3(x,y,z).sub(center);
     dist=Math.max(dist,delta.dot(back)+1.22*Math.max(Math.abs(delta.dot(right))/Math.tan(horizontal/2),Math.abs(delta.dot(up))/Math.tan(vertical/2))+camera.near);
    }
    orbit.target.copy(center);camera.position.copy(center).addScaledVector(back,dist);
    grid.scale.setScalar(2);dirty=true;orbit.update();
  },frame(facade:boolean,wide=false){
    dirty=true;grid.scale.setScalar(1);
    fitWide=wide;
    if(host.clientWidth&&host.clientHeight)fitProjection(host.clientWidth,host.clientHeight);
    orbit.target.set(0,0,facade?1.75:1.4);
    camera.position.set(facade?5.7:6.7,facade?-10.8:-10.4,facade?4.7:5);
    orbit.update();
  }};
}
