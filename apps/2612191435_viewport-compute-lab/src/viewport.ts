import * as T from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {TransformControls} from 'three/addons/controls/TransformControls.js';
import {keyPath,containsPath,type V,type Quad,type Primitive} from '../portable-project/core.ts';
import {selectionBlue,editableOrange,interactionAppearance} from './focus-colors.ts';
import {closestSnap,snapReason,fixedPlacement,type PointPlacement,type PlacementHit} from './point-placement.ts';

 type CornerMode='sharp'|'smooth'|'radius';
 export type CornerControl={index:number;position:V;mode:CornerMode;radius:number;detail?:string;step:number;action:(phase:'tap'|'start'|'preview'|'end'|'cancel',value:number)=>void};

export type Gizmo={direct?:boolean;detail?:string;label:string;mode:'point'|'vector'|'length';position:V;direction?:V;measure?:{origin:V;factor:number;minimum:number}};
import {type Pick,pickContains} from '../portable-project/occurrence.ts';
export {type Pick,pickContains,picksOverlap} from '../portable-project/occurrence.ts';
type Hit=Pick & {handle?:number};
const pickKey=(p:Pick)=>JSON.stringify([p.name,p.member??'']);
const allowed=(candidates:Set<string>|undefined,p:Pick)=>!candidates||candidates.has(p.name)||candidates.has(pickKey(p));

const v=(p:V)=>new T.Vector3(...p);
function points(ps:V[]){return new T.BufferGeometry().setFromPoints(ps.map(v));}

export function makeViewport(host:HTMLElement,onPick:(pick:Pick,additive?:boolean,exact?:boolean)=>void,onHandle:(i:number)=>void,
  drag:(state:'start'|'preview'|'end'|'cancel',p:V,d:V)=>void,onGround?:(hit:PlacementHit)=>void,onEmpty?:()=>void,onDouble?:(pick:Pick,exact?:boolean)=>void,describePick?:(pick:Pick,exact:boolean)=>string){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:false});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.domElement.setAttribute('aria-label','Interactive 3D viewport');
  host.prepend(renderer.domElement);
  const labels=document.createElement('div');labels.className='labels';host.append(labels);
 const snapMarker=document.createElement('div');snapMarker.className='snap-marker';snapMarker.hidden=true;host.append(snapMarker);
 const preselection=document.createElement('div');preselection.className='snap-marker';preselection.hidden=true;host.append(preselection);
 const handleReadout=document.createElement('div');handleReadout.className='handle-readout';handleReadout.hidden=true;host.append(handleReadout);

  const cornerLayer=document.createElement('div');cornerLayer.className='corner-controls';host.append(cornerLayer);
  let cornerData:{point:V;button:HTMLButtonElement}[]=[];
  let cornerGesture:{id:number;start:number;value:number;moving:boolean;control:CornerControl;button:HTMLButtonElement}|undefined;
  const caption=(c:CornerControl,value=c.radius)=>c.mode==='sharp'?'Sharp':c.mode==='smooth'?'Smooth':'R '+Number(value.toFixed(3))+' m';
  function setCornerControls(items:CornerControl[]){
   if(cornerGesture)return;
   cornerLayer.replaceChildren();cornerData=[];
   for(const c of items){
    const button=document.createElement('button');button.type='button';button.className='corner-control';button.dataset.mode=c.mode;button.dataset.corner=String(c.index);
    button.textContent=caption(c);button.setAttribute('aria-label','Curve corner '+(c.index+1)+': '+caption(c));button.title=(c.detail?c.detail+' — ':'')+'Tap to cycle Sharp, Smooth, Radius. Drag Radius left/right.';
    button.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.stopPropagation();button.setPointerCapture(e.pointerId);cornerGesture={id:e.pointerId,start:e.clientX,value:c.radius,moving:false,control:c,button}});
    button.addEventListener('pointermove',e=>{const g=cornerGesture;if(!g||g.id!==e.pointerId||c.mode!=='radius')return;
     const dx=e.clientX-g.start;if(!g.moving&&Math.abs(dx)<4)return;
     if(!g.moving){g.moving=true;c.action('start',c.radius)}
     g.value=Math.max(.0001,c.radius+dx*c.step);button.textContent=caption(c,g.value);c.action('preview',g.value)
    });
    button.addEventListener('pointerup',e=>{const g=cornerGesture;if(!g||g.id!==e.pointerId)return;e.stopPropagation();cornerGesture=undefined;
     if(g.moving)c.action('end',g.value);else c.action('tap',c.radius)
    });
    button.addEventListener('pointercancel',()=>{const g=cornerGesture;if(!g)return;cornerGesture=undefined;if(g.moving)c.action('cancel',c.radius)});
    button.addEventListener('click',e=>{e.stopPropagation();if(e.detail===0&&!e.pointerType)c.action('tap',c.radius)});
    cornerLayer.append(button);cornerData.push({point:c.position,button})
   }
   dirty=true;
  }

  const scene=new T.Scene(), camera=new T.PerspectiveCamera(43,1,0.05,1200);
  camera.up.set(0,0,1);
  // Small generated studio environment: no external texture or project dependency.
  const studio=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer);
  const reflections=pmrem.fromScene(studio,.04,.1,100, {size:128});
  scene.environment=reflections.texture;studio.dispose();pmrem.dispose();
  const orbit=new OrbitControls(camera,renderer.domElement);
  orbit.enableDamping=false;orbit.zoomToCursor=true;
  orbit.target.set(0,0,1.4);
  camera.position.set(6.7,-10.4,5);
  orbit.update();
  const grid=new T.GridHelper(26,26,0x404755,0x303744);grid.rotation.x=Math.PI/2;grid.position.z=-.01;grid.renderOrder=-10;scene.add(grid);
  const content=new T.Group(), decorations=new T.Group();
  scene.add(content,decorations);const ambient=new T.HemisphereLight(0xffffff,0x777d88,2);const light=new T.DirectionalLight(0xffffff,1.6);light.position.set(3,-4,8);scene.add(ambient,light);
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
  let candidates:Set<string>|undefined,lastHit:Pick|undefined,lastExact=false,placement:PointPlacement|undefined,previousGridScale=1;
 const screen=(p:V)=>{const q=v(p).project(camera);return q.z< -1||q.z>1?undefined:[(q.x+1)*host.clientWidth/2,(1-q.y)*host.clientHeight/2] as const};
 function placementHit(clientX:number,clientY:number):PlacementHit|undefined{
  if(!placement)return;const bounds=renderer.domElement.getBoundingClientRect(),x=clientX-bounds.left,y=clientY-bounds.top;
  const nearest=closestSnap(placement.snaps,screen,p=>Math.hypot(p[0]-x,p[1]-y),placement);
  if(nearest)return {point:nearest.snap.point,local:nearest.local,snap:nearest.snap,reason:snapReason(nearest.snap,nearest.local)};
  pointer.set(2*x/bounds.width-1,1-2*y/bounds.height);ray.setFromCamera(pointer,camera);const hit=ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(v(placement.frame.z),v(placement.frame.origin)),new T.Vector3());
  return hit?fixedPlacement(placement,hit.toArray()):undefined
 }
 function showPlacement(hit?:PlacementHit){const projected=hit&&screen(hit.point);snapMarker.hidden=!projected;if(!hit||!projected){delete host.dataset.snapReason;return}snapMarker.style.left=projected[0]+'px';snapMarker.style.top=projected[1]+'px';snapMarker.textContent=hit.reason+' · U '+Number(hit.local[0].toFixed(4))+' V '+Number(hit.local[1].toFixed(4));host.dataset.snapReason=hit.reason;}
 function setPointPlacement(config?:PointPlacement){
  if(config&&!placement)previousGridScale=grid.scale.x;
  if(config){const f=config.frame;grid.position.copy(v(f.origin)).addScaledVector(v(f.z),-.01);grid.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(v(f.x),v(f.z),v(f.y).negate()));grid.scale.setScalar(config.gridStep||1)}
  else if(placement){grid.position.set(0,0,-.01);grid.rotation.set(Math.PI/2,0,0);grid.scale.setScalar(previousGridScale)}
  if(config||placement)dirty=true;placement=config;showPlacement();
 }
  const report=(phase:'start'|'preview'|'end'|'cancel')=>{
    const position=proxy.position.toArray(),direction=new T.Vector3(1,0,0).applyQuaternion(proxy.quaternion).toArray(),fmt=(n:number)=>Number(n.toFixed(4));
    handleReadout.hidden=phase==='end'||phase==='cancel'||!active;
    if(active&&!handleReadout.hidden){const m=active.measure;const value=m&&active.direction?Math.max(m.minimum,v(position).sub(v(m.origin)).dot(v(active.direction))*m.factor):undefined;
      handleReadout.textContent=active.label+' · '+(value!==undefined?fmt(value)+' m':active.mode==='vector'?direction.map(fmt).join(', ')+' unit direction':position.map(fmt).join(', ')+' m')
    }
    drag(phase,position,direction);
  };
  control.addEventListener('change',()=>{dirty=true});
  control.addEventListener('dragging-changed',event=>{orbit.enabled=!event.value;});
  control.addEventListener('mouseDown',()=>{isDragging=true;report('start');});
  control.addEventListener('objectChange',()=>{if(isDragging)report('preview');});
  control.addEventListener('mouseUp',()=>{if(isDragging){isDragging=false;swallowUntil=performance.now()+160;report('end');}});
  function cancel(){
    if(cornerGesture){const g=cornerGesture;cornerGesture=undefined;if(g.button.hasPointerCapture(g.id))g.button.releasePointerCapture(g.id);if(g.moving)g.control.action('cancel',g.control.radius);return}
    if(!isDragging)return;
    control.reset(); isDragging=false; control.dragging=false; control.axis=null;orbit.enabled=true;
    swallowUntil=performance.now()+160; report('cancel');
  }
  renderer.domElement.addEventListener('pointercancel',cancel);
  window.addEventListener('blur',cancel);
  // Pick points/curves in CSS screen pixels, not a camera-distance world threshold.
  // Eligibility is resolved before geometric ranking; coincident visible aliases retain
  // the controller's occurrence identity. Faces use the existing depth-sorted raycast.
  const projected=(p:T.Vector3)=>{const q=p.clone().project(camera);return q.z< -1||q.z>1?undefined:{x:(q.x+1)*host.clientWidth/2,y:(1-q.y)*host.clientHeight/2,z:q.z}};
  function hitAt(clientX:number,clientY:number,alternate=false):Hit|undefined{
    const bounds=renderer.domElement.getBoundingClientRect(),x=clientX-bounds.left,y=clientY-bounds.top;
    camera.updateMatrixWorld();
    type Candidate={hit:Hit;distance:number;depth:number;priority:number};
    const hits=new Map<string,Candidate>(),surfaces:T.Object3D[]=[];
    const compare=(a:Candidate,b:Candidate)=>b.priority-a.priority||a.distance-b.distance||a.depth-b.depth;
    const consider=(hit:Hit,distance:number,depth:number,priority:number)=>{
      const key=hit.handle===undefined?pickKey(hit):'grip:'+hit.handle;
      const candidate={hit,distance,depth,priority},previous=hits.get(key);
      if(!previous||compare(candidate,previous)<0)hits.set(key,candidate);
    };
    for(const obj of targets){const hit=obj.userData.hit as Hit;if(!obj.visible||!allowed(candidates,hit))continue;
      if(obj.userData.priority===2){
        const p=projected(obj.position);if(!p)continue;const r=(obj as T.Mesh<T.SphereGeometry>).geometry.parameters.radius;
        const side=new T.Vector3(r,0,0).applyQuaternion(camera.quaternion).add(obj.position),q=projected(side);
        const tolerance=Math.max(9,q?Math.hypot(q.x-p.x,q.y-p.y):0),distance=Math.hypot(x-p.x,y-p.y);
        if(distance<=tolerance)consider(hit,distance,p.z,hit.handle!==undefined?2:3);
      }else if(obj.userData.priority===1){
        const positions=(obj as T.Line).geometry.getAttribute('position');let a=projected(new T.Vector3().fromBufferAttribute(positions,0));
        for(let i=1;i<positions.count;i++){const b=projected(new T.Vector3().fromBufferAttribute(positions,i));
          if(a&&b&&x>=Math.min(a.x,b.x)-7&&x<=Math.max(a.x,b.x)+7&&y>=Math.min(a.y,b.y)-7&&y<=Math.max(a.y,b.y)+7){
            const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/den)):0;
            const distance=Math.hypot(x-a.x-t*dx,y-a.y-t*dy);if(distance<=7)consider(hit,distance,a.z+t*(b.z-a.z),1);
          }a=b;
        }
      }else surfaces.push(obj);
    }
    pointer.set(2*x/bounds.width-1,1-2*y/bounds.height);ray.setFromCamera(pointer,camera);
    for(const face of ray.intersectObjects(surfaces,false))consider(face.object.userData.hit,0,face.distance,0);
    const ranked=[...hits.values()].sort(compare).map(c=>c.hit);
    host.dataset.pickCandidates=JSON.stringify(ranked);
    if(!alternate)return ranked[0];
    const addresses=ranked.filter(h=>h.handle===undefined);
    const index=addresses.findIndex(h=>lastHit&&pickKey(lastHit)===pickKey(h));
    return addresses[(index<0?1:index+1)%addresses.length];
  }
  function clearPreselection(){preselection.hidden=true;delete host.dataset.preselection;renderer.domElement.style.cursor=''}
  let controls:Gizmo[]=[];
  let hovered:{x:number;y:number;exact:boolean}|undefined,hoverFrame=0;
  function showPreselection(){hoverFrame=0;if(!hovered||placement||isDragging){clearPreselection();return}
    const {x,y,exact}=hovered,hit=hitAt(x,y,exact);if(!hit){clearPreselection();return}
    const address=hit.handle!==undefined?controls[hit.handle]?.detail??'Edit handle':describePick?.(hit,exact)??hit.name;
    const rect=renderer.domElement.getBoundingClientRect();preselection.style.left=x-rect.left+'px';preselection.style.top=y-rect.top+'px';preselection.textContent=address;preselection.hidden=false;host.dataset.preselection=address;renderer.domElement.style.cursor='pointer';
  }
  renderer.domElement.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};hovered=undefined;clearPreselection()});
  renderer.domElement.addEventListener('pointermove',e=>{if(placement){if(!e.buttons&&!isDragging)showPlacement(placementHit(e.clientX,e.clientY));else showPlacement();return}
    if(e.buttons||isDragging){hovered=undefined;clearPreselection();return}
    hovered={x:e.clientX,y:e.clientY,exact:e.altKey};if(!hoverFrame)hoverFrame=requestAnimationFrame(showPreselection);
  });
  renderer.domElement.addEventListener('pointerleave',()=>{showPlacement();hovered=undefined;clearPreselection()});
  renderer.domElement.addEventListener('pointerup',e=>{
    const start=down;down=undefined;
    if(!start||Math.hypot(start.x-e.clientX,start.y-e.clientY)>6||e.button!==0||isDragging||performance.now()<swallowUntil)return;
    if(placement&&onGround){const hit=placementHit(e.clientX,e.clientY);if(hit){showPlacement(hit);onGround(hit)}else showPlacement();lastHit=undefined;return;}
    const hit=hitAt(e.clientX,e.clientY,e.altKey);
    if(!hit){if(candidates&&onGround){const bounds=renderer.domElement.getBoundingClientRect();pointer.set(2*(e.clientX-bounds.left)/bounds.width-1,1-2*(e.clientY-bounds.top)/bounds.height);ray.setFromCamera(pointer,camera);const point=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),0),new T.Vector3());if(point)onGround({point:point.toArray(),local:point.toArray(),reason:'Fixed XY point'});}else onEmpty?.();lastHit=undefined;return;}
    if(hit.handle!==undefined)onHandle(hit.handle);
    else {lastHit={name:hit.name,member:hit.member};lastExact=e.altKey;onPick(lastHit,e.ctrlKey||e.metaKey||e.shiftKey,lastExact);}
  });
  renderer.domElement.addEventListener('dblclick',()=>{if(lastHit&&!candidates)onDouble?.(lastHit,lastExact)});
  // Retain buffers by source occurrence class, never by the currently chosen hit or color.
  type Drawable=T.Mesh<T.BufferGeometry,T.MeshBasicMaterial|T.MeshStandardMaterial>|T.Line<T.BufferGeometry,T.LineBasicMaterial>|T.LineSegments<T.BufferGeometry,T.LineBasicMaterial>;
  type Entry={object:Drawable;refs:V[][];radius?:number};
  const cache=new Map<string,Entry>();
  let previousRevision:object|undefined;
  const metrics={allocations:0,disposals:0,updates:0,draws:0,drawMs:0,live:0};
  function allocate(geometry:T.BufferGeometry){metrics.allocations++;return geometry}
  function release(entry:Entry){entry.object.removeFromParent();entry.object.geometry.dispose();entry.object.material.dispose();metrics.disposals++}
  function reportMetrics(){metrics.live=cache.size;host.dataset.geometryMetrics=JSON.stringify(metrics)}
  function put(obj:Drawable,hit?:Hit,priority=0,container=content){
    container.add(obj);obj.userData=hit?{hit,priority}:{};if(hit)targets.push(obj);
  }
  function label(text:string,position:V,selected=false,nearOnly=false,focusRole?:string){
    const span=document.createElement('span');span.textContent=text;span.classList.toggle('strong',selected);if(focusRole)span.dataset.focusRole=focusRole;
    labels.append(span);labelData.push({point:v(position),element:span,nearOnly});
  }
  function buffers(positions:number[],indices?:number[]){const g=allocate(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(positions,3));if(indices)g.setIndex(indices);return g}
  function updateBuffer(entry:Entry,positions:number[],indices?:number[]){
    const g=entry.object.geometry,a=g.getAttribute('position'),index=g.getIndex();
    if(a.array.length!==positions.length||(index?.array.length??0)!==(indices?.length??0)){
      g.dispose();metrics.disposals++;entry.object.geometry=buffers(positions,indices);metrics.updates++;return
    }
    let changed=false;for(let i=0;i<positions.length;i++)if(a.array[i]!==Math.fround(positions[i])){a.array[i]=positions[i];changed=true}
    if(changed){a.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere()}
    if(index&&indices){let dirty=false;for(let i=0;i<indices.length;i++)if(index.array[i]!==indices[i]){index.array[i]=indices[i];dirty=true}if(dirty){index.needsUpdate=true;changed=true}}
    if(changed)metrics.updates++
  }
  function sameRefs(a:V[][],b:V[][]){return a.length===b.length&&a.every((p,i)=>p===b[i])}
  function appearance(object:Drawable,c:number|T.Color,opacity:number,depthTest:boolean,depthWrite:boolean,order=0,transparent=opacity<1){
    const m=object.material;m.color.set(c);m.opacity=opacity;
    if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true}
    m.depthTest=depthTest;m.depthWrite=depthWrite;object.renderOrder=order;
  }
  // Generic primitive adapter used by independently executable projects.
  function drawPrimitives(marks:{pick:Pick;primitive:Primitive;sourcePrimitive?:Primitive;provenance?:Pick[];label?:string;selectable?:boolean;selected?:boolean;focusRole?:'target'|'context'|'handles'|'derived'|'downstream';contextOpacity?:number}[],pick?:Pick,eligible?:Set<string>,rules:Gizmo[]=[],activeIndex?:number,multi:Pick[]=[],revision?:object){
    const start=performance.now(),revisionChanged=revision!==previousRevision;previousRevision=revision;metrics.draws++;
    dirty=true;candidates=eligible;clearPreselection();content.clear();decorations.clear();targets.length=0;labelData=[];labels.replaceChildren();
    const used=new Set<string>(),ordinals=new Map<string,number>();
    function retain(key:string,create:()=>Entry){let entry=cache.get(key);if(!entry){entry=create();cache.set(key,entry)}else{cache.delete(key);cache.set(key,entry)}used.add(key);return entry}
    function dot(key:string,p:V,c:number,hit?:Hit,r=.085,group=content,opacity=1,overlay=false){
      const entry=retain(key,()=>({object:new T.Mesh(allocate(new T.SphereGeometry(r,12,8)),new T.MeshBasicMaterial()),refs:[],radius:r}));
      if(entry.radius!==r){entry.object.geometry.dispose();metrics.disposals++;entry.object.geometry=allocate(new T.SphereGeometry(r,12,8));entry.radius=r}
      entry.object.position.copy(v(p));appearance(entry.object,c,opacity,group!==decorations&&!overlay,opacity===1&&!overlay,group===decorations||overlay?8:0);
      put(entry.object,hit,2,group)
    }
    function stroke(key:string,ps:V[],c:number,hit?:Hit,opacity=1,overlay=false){
      const refs=[ps],entry=retain(key,()=>({object:new T.Line(buffers(ps.flat()),new T.LineBasicMaterial()),refs}));
      if(!sameRefs(entry.refs,refs)){updateBuffer(entry,ps.flat());entry.refs=refs}
      appearance(entry.object,c,opacity,!overlay,opacity===1&&!overlay,overlay?8:0);put(entry.object,hit,1)
    }
    type Batch={hit:Pick;color:number;opacity:number;quads:V[][];shaded:boolean;showEdges:boolean;ghost?:boolean;upstream?:boolean;selected:boolean;selectable:boolean};
    const batches=new Map<string,Batch>(),selectedPicks=[...(pick?[pick]:[]),...multi];
    for(const {pick:hit,primitive:p,sourcePrimitive,provenance,label:title,focusRole,contextOpacity,selectable,selected:markSelected} of marks){
      const selected=!!(markSelected||selectedPicks.some(p=>pickContains(p,hit)));
      const {color:c,opacity}=interactionAppearance(p.color??color.text,p.opacity??1,focusRole,selected,contextOpacity,p.type==='quad'||p.type==='triangle');
      const hitTarget=selectable===false?undefined:hit;
      const base=JSON.stringify([p.type,(provenance??[hit]).map(pickKey),sourcePrimitive?.color,sourcePrimitive?.opacity,p.shaded,p.showEdges]);
      if(p.type==='point'||p.type==='line'){
        const ordinal=ordinals.get(base)??0;ordinals.set(base,ordinal+1);const key=base+':'+ordinal;
        if(p.type==='point')dot(key,p.points[0],c,hitTarget,.085,content,opacity,focusRole==='handles');
        else stroke(key,p.points,c,hitTarget,opacity,focusRole==='handles'||focusRole==='derived')
      }
      if(p.type==='quad'||p.type==='triangle'){
        // The usual case is one appearance per occurrence class; preserve separate rendering
        // for an exceptional mixed projection rather than assigning the wrong hit or color.
        let key=base,part=0,batch=batches.get(key);
        while(batch&&(pickKey(batch.hit)!==pickKey(hit)||batch.color!==c||batch.opacity!==opacity||batch.selectable!==!!hitTarget)){
          key=base+':'+ ++part;batch=batches.get(key)
        }
        if(!batch){batch={hit,color:c,opacity,selected,selectable:!!hitTarget,quads:[],shaded:!!p.shaded,showEdges:p.showEdges!==false,ghost:!!focusRole&&focusRole!=='target',upstream:focusRole==='handles'||focusRole==='derived'};batches.set(key,batch)}
        batch.quads.push(p.points)
      }
      if(title)label(title,p.points[Math.floor(p.points.length/2)],selected,false,focusRole)
    }
    for(const [key,{hit,color,opacity,quads,shaded,showEdges,ghost,upstream,selected,selectable}] of batches){
      let mesh=cache.get(key+':faces'),edgesMesh=cache.get(key+':edges');
      if(!mesh||!edgesMesh||!sameRefs(mesh.refs,quads)){
        const positions:number[]=[],indices:number[]=[],edges:number[]=[],seenEdges=new Set<string>();
        for(const q of quads){
          const i=positions.length/3;positions.push(...q.flat());indices.push(i,i+1,i+2);if(q.length===4)indices.push(i,i+2,i+3);
          if(showEdges)for(let j=0;j<q.length;j++){const a=q[j],b=q[(j+1)%q.length],key=[a.join(','),b.join(',')].sort().join('|');if(!seenEdges.has(key)){seenEdges.add(key);edges.push(...a,...b)}}
        }
        if(mesh){updateBuffer(mesh,positions,indices);mesh.refs=quads}else mesh=retain(key+':faces',()=>({object:new T.Mesh(buffers(positions,indices),shaded?new T.MeshStandardMaterial({side:T.DoubleSide,metalness:.65,roughness:.40,envMapIntensity:.65,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}):new T.MeshBasicMaterial({side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1})),refs:quads}));
        if(shaded){
          // Smooth display normals by coincident vertices within this patch.
          // The mathematical seam diagnostics are independently evaluated.
          const normals=new Map<string,T.Vector3>();
          for(const q of quads){const n=v(q[1]).sub(v(q[0])).cross(v(q[2]).sub(v(q[0])));for(const p of q){const key=p.map(x=>x.toFixed(9)).join(',');const a=normals.get(key)??new T.Vector3();a.add(n);normals.set(key,a)}}
          const values=quads.flatMap(q=>q.flatMap(p=>(normals.get(p.map(x=>x.toFixed(9)).join(','))??new T.Vector3(0,0,1)).clone().normalize().toArray()));
          mesh.object.geometry.setAttribute('normal',new T.Float32BufferAttribute(values,3));
        }
        if(edgesMesh){updateBuffer(edgesMesh,edges);edgesMesh.refs=quads}else edgesMesh=retain(key+':edges',()=>({object:new T.LineSegments(buffers(edges),new T.LineBasicMaterial()),refs:quads}));
      }
      mesh=retain(key+':faces',()=>mesh!);edgesMesh=retain(key+':edges',()=>edgesMesh!);
      appearance(mesh.object,color,opacity,true,opacity===1);put(mesh.object,selectable?hit:undefined);
      appearance(edgesMesh.object,selected?selectionBlue:new T.Color(color).multiplyScalar(.56),selected?Math.min(.88,opacity+.22):Math.min(1,opacity+(ghost?.08:.3)),!upstream,opacity===1&&!upstream,upstream?3:0,opacity<.92);put(edgesMesh.object)
    }
    controls=rules;const handleColor=editableOrange;
    // A direct point already has a selectable marker at the grip position.
    rules.forEach((g,i)=>{if(g.direct&&g.mode==='point')return;if(i!==activeIndex&&!eligible&&pick)dot('handle:'+i,g.position,handleColor,{name:pick.name,handle:i},.105,decorations)});
    // Temporary hide/reveal reuses buffers within a revision. On evaluation change, discard
    // absent resources; cap retained hidden entries so repeated context switches stay bounded.
    for(const [key,entry] of cache)if(!used.has(key)&&(revisionChanged||cache.size>used.size+2000)){release(entry);cache.delete(key)}
    host.dataset.pickableNames=JSON.stringify([...new Set(targets.map(o=>o.userData.hit?.name).filter(Boolean))]);
    metrics.drawMs+=performance.now()-start;reportMetrics();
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
    grid.material.color.setHex(hex('--scene-grid',0x303744));grid.material.transparent=true;grid.material.depthWrite=false;grid.material.opacity=0.27;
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
    for(const a of cornerData){const p=screen(a.point);a.button.hidden=!p||p[0]<0||p[0]>host.clientWidth||p[1]<0||p[1]>host.clientHeight;if(p)a.button.style.transform='translate('+p[0]+'px,'+p[1]+'px) translate(7px, 7px)'}
    for(const a of labelData){const p=a.point.clone().project(camera);
      a.element.hidden=p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1||a.nearOnly&&camera.position.distanceTo(orbit.target)>22;
      if(!a.element.hidden)a.element.style.transform='translate('+
        ((p.x+1)*host.clientWidth/2)+'px,'+((1-p.y)*host.clientHeight/2)+'px) translate(-50%, -100%)'+(active&&a.element.classList.contains('strong')?' translateY(-16px)':'');
    }
  });
  theme();
  return {drawPrimitives,setCornerControls,setPointPlacement,setCamera,useGizmo,theme,cancel,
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
    // Fit small bounded selections such as the 200 mm canopy. Keep working
    // room for point grips and preserve the full-scene camera default.
    let dist=picks.length&&size.length()>1e-6?camera.near*2:4;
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
