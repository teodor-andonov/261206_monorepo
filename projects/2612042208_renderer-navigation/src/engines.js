import * as THREE from 'three';
import {makeSoftware} from './software.js';

export const rendererNames={webgl:'WebGL 2',webgpu:'WebGPU',cpu:'CPU preview'};
export const backendOrder=preferred=>preferred==='cpu'?['cpu']:preferred==='webgl'?['webgl','cpu']:['webgpu','webgl','cpu'];

export function geometry(p){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(p.positions,3));
  g.setIndex(new THREE.BufferAttribute(p.indices,1));
  if(p.normals.length===p.positions.length)g.setAttribute('normal',new THREE.BufferAttribute(p.normals,3));
  else g.computeVertexNormals();
  return g;
}

export function makeScene(){
  const scene=new THREE.Scene(), bg=new THREE.Color();
  scene.add(new THREE.HemisphereLight(0xffffff,0x777d85,2.1));
  const sun=new THREE.DirectionalLight(0xfff5e9,2.2);sun.position.set(5,12,7);scene.add(sun);
  let selected=null, objects=[];
  const selectedMaterial=new THREE.MeshStandardMaterial({color:0x5088ca,roughness:.8,side:THREE.DoubleSide});
  return {scene,
    setObjects(next){
      for(const m of objects)scene.remove(m);
      objects=next;for(const object of objects)scene.add(object);selected=null;
    },
    update(id,background){
      if(selected!==id){
        for(const m of objects)m.material=m.userData.id===id?selectedMaterial:m.userData.base;
        selected=id;
      }
      scene.background=bg.setStyle(background);
    },
  };
}

export async function makeEngine(canvas,kind){
  if(kind==='cpu')return makeSoftware(canvas);
  if(kind==='webgpu'&&!navigator.gpu)throw new Error('WebGPU is not exposed.');
  const {WebGPURenderer}=await import('three/webgpu');
  const r=new WebGPURenderer({canvas,forceWebGL:kind==='webgl',antialias:true,powerPreference:'high-performance'});
  try{await r.init();}catch(e){try{r.dispose();}catch{}throw e;}
  const actual=r.backend.isWebGPUBackend?'webgpu':'webgl';
  r.setPixelRatio(Math.min(devicePixelRatio||1,1.5));
  let lost=false;
  const markLost=()=>{lost=true;};
  r.onDeviceLost=markLost;
  canvas.addEventListener('webglcontextlost',markLost);
  return {
    kind:actual,resize:(w,h)=>r.setSize(w,h,false),
    setObjects(){},
    draw(state,camera){
      if(lost)throw new Error('Graphics device lost.');
      r.render(state.scene,camera);
      return r.info.render.drawCalls;
    },
    dispose(){canvas.removeEventListener('webglcontextlost',markLost);r.dispose();},
  };
}
