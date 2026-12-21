import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Mesh,MeshStandardMaterial,PerspectiveCamera,Vector3,WebGPUCoordinateSystem,WebGLCoordinateSystem} from 'three';
import {backendOrder,geometry} from './engines.js';
import {makeSoftware,clipNear,drawTriangle} from './software.js';
import {boxPart} from './model.js';
import {createCollision,flyStep,firstPersonDirection,lookAngles,walkerFromEye,walkStep} from './navigation.js';

test('the requested GPU backend is tried first and CPU is always the last resort',()=>{
  assert.deepEqual(backendOrder('webgl'),['webgl','cpu']);
  assert.deepEqual(backendOrder('webgpu'),['webgpu','webgl','cpu']);
  assert.deepEqual(backendOrder('cpu'),['cpu']);
});
test('software depth buffer preserves the nearer surface regardless of draw order',()=>{
  const pixels=new Uint8ClampedArray(64*4), depth=new Float32Array(64).fill(Infinity);
  for(const [z,rgb] of [[-.4,[201,0,0]],[.4,[0,100,0]]])
    drawTriangle(pixels,depth,8,8,[1,1,z],[7,1,z],[1,7,z],rgb);
  assert.deepEqual([...pixels.slice((2*8+2)*4,(2*8+2)*4+3)],[201,0,0]);
  const clipped=clipNear([[0,1,-2,1],[1,0,0,1],[-1,0,0,1]]);
  assert.equal(clipped.length,4);assert.ok(clipped.every(q=>q[2]+q[3]>=0));
});
test('CPU preview draws scene material and resets the camera after WebGPU',()=>{
  let output;
  const canvas={getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:image=>{output=image.data;}
  })};
  const renderer=makeSoftware(canvas);
  const part=boxPart(1,'Box','Layer',[0,0,0],[1,1,1],[1,0,0,1]);
  renderer.setObjects([new Mesh(geometry(part),new MeshStandardMaterial({color:new Color('#ff0000')}))]);
  renderer.resize(64,64);
  const cam=new PerspectiveCamera(48,1,.01,100);
  cam.coordinateSystem=WebGPUCoordinateSystem;
  cam.position.set(1,1,3);cam.lookAt(0,0,0);cam.updateProjectionMatrix();
  assert.equal(renderer.draw(null,cam,null,'#ffffff'),1);
  assert.equal(cam.coordinateSystem,WebGLCoordinateSystem);
  assert.ok(output.some((v,i)=>i%4===0&&v>80&&output[i+1]===0&&output[i+2]===0));
  assert.equal(renderer.draw(null,cam,null,'#ffffff'),null);
});
test('rightward look and rightward strafe agree at neutral heading',()=>{
  assert.ok(firstPersonDirection(lookAngles(0,0,20,0).yaw,0).x>0);
  assert.ok(firstPersonDirection(lookAngles(0,0,-20,0).yaw,0).x<0);
  const pos=new Vector3();
  assert.ok(flyStep(pos,{yaw:0,pitch:0,forward:0,strafe:1,lift:0,dt:.02,speed:2}).x>0);
  assert.ok(flyStep(pos,{yaw:0,pitch:0,forward:0,strafe:-1,lift:0,dt:.02,speed:2}).x<0);
});
test('switching to Walk keeps the eye position, then falls onto the surface directly below',()=>{
  const eye=new Vector3(3,7,2);
  const parts=[boxPart(1,'Platform','Layer',[3,1.9,2],[4,.2,4],[1,1,1,1])];
  const w=walkerFromEye(eye,createCollision(parts),0);
  assert.deepEqual(w.feet.clone().add(new Vector3(0,w.eye,0)).toArray(),eye.toArray());
  const args={yaw:0,forward:0,strafe:0,dt:1/60,speed:3.2,crouch:false,jump:false};
  let pos=walkStep(w,args);
  assert.ok(pos.y<7&&pos.y>6.99);
  for(let i=0;i<140;i++)pos=walkStep(w,args);
  assert.ok(Math.abs(pos.y-3.65)<.01);
  assert.equal(pos.x,3);assert.equal(pos.z,2);assert.ok(w.grounded);
});
