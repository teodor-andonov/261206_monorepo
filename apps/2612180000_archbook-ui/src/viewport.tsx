import {useEffect,useRef,useState} from "react";
import * as THREE from "three";
import {OrbitControls} from "three/addons/controls/OrbitControls.js";
import type {Panel} from "./domain";
type Props={objects:Panel[];selection:string[];onSelect:(id:string|null,additive:boolean)=>void;view:string;theme:string};
type Runtime={renderer:THREE.WebGLRenderer;scene:THREE.Scene;camera:THREE.PerspectiveCamera;controls:OrbitControls;mesh:THREE.InstancedMesh;grid:THREE.GridHelper;ids:string[];visible:Panel[];draw:()=>void};
const sizeLimit=20000;
function renderObjects(r:Runtime,objects:Panel[]){
  const dummy=new THREE.Object3D();
  const visible=objects.filter(o=>o.visible).slice(0,sizeLimit);r.visible=visible;r.ids=visible.map(o=>o.id);r.mesh.count=visible.length;
  visible.forEach((o,i)=>{dummy.position.set(...o.position);dummy.rotation.set(0,o.rotation,0);dummy.scale.set(o.width,o.height,.12);dummy.updateMatrix();r.mesh.setMatrixAt(i,dummy.matrix)});
  r.mesh.instanceMatrix.needsUpdate=true;r.mesh.computeBoundingSphere();
}
function renderSelection(r:Runtime,selection:string[]){
  const selected=new Set(selection),color=new THREE.Color();
  r.visible.forEach((o,i)=>{color.set(selected.has(o.id)?0xe39b40:o.material==="Aluminium"?0xb2b2b0:0x788c98);r.mesh.setColorAt(i,color)});
  if(r.mesh.instanceColor)r.mesh.instanceColor.needsUpdate=true;r.draw();
}
export function Viewport({objects,selection,onSelect,view,theme}:Props){
  const host=useRef<HTMLDivElement>(null),runtime=useRef<Runtime|null>(null),selectRef=useRef(onSelect),[error,setError]=useState("");
  selectRef.current=onSelect;
  const modelHeight=objects.reduce((h,p)=>Math.max(h,p.position[1]+p.height/2),0);
  useEffect(()=>{const el=host.current;if(!el)return;let renderer:THREE.WebGLRenderer;try{renderer=new THREE.WebGLRenderer({antialias:true})}catch{setError("WebGL is unavailable. Use the explorer to edit the fixture.");return}
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.domElement.setAttribute("aria-label","3D facade viewport");renderer.domElement.tabIndex=0;el.append(renderer.domElement);
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(42,1,.1,250);camera.position.set(27,20,32);
    const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,5,0);controls.enableDamping=false;controls.update();
    scene.add(new THREE.HemisphereLight(0xffffff,0x89909a,2));const sun=new THREE.DirectionalLight(0xffffff,2.1);sun.position.set(-10,20,15);scene.add(sun);
    const grid=new THREE.GridHelper(60,60,0x777777,0xaaaaaa);scene.add(grid);
    const mesh=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshStandardMaterial({roughness:.76,metalness:.1}),sizeLimit);mesh.count=0;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh);
    const draw=()=>renderer.render(scene,camera);const r:Runtime={renderer,scene,camera,controls,mesh,grid,ids:[],visible:[],draw};runtime.current=r;
    const resize=()=>{const w=Math.max(el.clientWidth,1),h=Math.max(el.clientHeight,1);renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();draw()};const observer=new ResizeObserver(resize);observer.observe(el);resize();controls.addEventListener("change",draw);
    let start:[number,number]|null=null;const down=(e:PointerEvent)=>{if(e.button===0)start=[e.clientX,e.clientY]};const up=(e:PointerEvent)=>{if(!start)return;const moved=Math.hypot(e.clientX-start[0],e.clientY-start[1]);start=null;if(moved>5)return;const rect=renderer.domElement.getBoundingClientRect(),ray=new THREE.Raycaster();ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2),camera);const hit=ray.intersectObject(mesh)[0];selectRef.current(hit?.instanceId===undefined?null:r.ids[hit.instanceId],e.shiftKey||e.ctrlKey||e.metaKey)};
    renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointerup",up);
    return()=>{observer.disconnect();controls.removeEventListener("change",draw);controls.dispose();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointerup",up);mesh.geometry.dispose();(mesh.material as THREE.Material).dispose();grid.geometry.dispose();(grid.material as THREE.Material).dispose();renderer.dispose();renderer.domElement.remove();runtime.current=null}
  },[]);
  useEffect(()=>{if(runtime.current)renderObjects(runtime.current,objects)},[objects]);
  useEffect(()=>{if(runtime.current)renderSelection(runtime.current,selection)},[objects,selection]);
  useEffect(()=>{const r=runtime.current;if(!r)return;r.scene.background=new THREE.Color(theme==="dark"?0x202226:0xe9ebed);r.draw()},[theme]);
  useEffect(()=>{const r=runtime.current;if(!r)return;const extra=Math.max(0,modelHeight-12);if(view==="elevation")r.camera.position.set(0,6+extra/2,40+extra);else r.camera.position.set(27+extra/2,20+extra/2,32+extra/2);r.controls.target.set(0,5+extra/2,0);r.controls.update();r.draw()},[view,modelHeight]);
  return <div className="viewport" ref={host}>{error&&<p className="viewport-error" role="status">{error}</p>}<div className="view-overlay"><span className="view-tag">{view==="elevation"?"Elevation":"Perspective"}</span><span>Drag to orbit · Scroll to zoom · Shift-click to add</span></div><div className="axis-widget">Y ↑<br/>X ↗　Z →</div></div>
}
