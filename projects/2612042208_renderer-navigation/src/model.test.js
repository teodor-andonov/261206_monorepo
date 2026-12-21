import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import rhino3dm from 'rhino3dm';
import {Vector3} from 'three';
import {boxPart,demo,prepare} from './model.js';
import {readRhino} from './rhino.js';
import {createCollision,createWalker,walkStep,flyStep} from './navigation.js';

test('procedural CAD scenes contain indexed geometry',()=>{
  const scene=prepare(demo());
  assert.equal(scene.entities.size,34);
  assert.equal(scene.triangles,408);
  assert.equal(prepare(demo('stress')).triangles,24000);
});
test('native Rhino reader converts coordinates and preserves its own object properties',async()=>{
  const raw=await readFile(new URL('../public/rhino-demo.3dm',import.meta.url));
  const scene=prepare(readRhino(await rhino3dm(),raw,'Pavilion'));
  assert.equal(scene.entities.size,34);
  assert.equal(scene.triangles,408);
  assert.equal(scene.omitted,0);
  assert.equal(scene.unitsAssumed,false);
  assert.ok(scene.bounds.max.y>7);
  assert.equal(scene.bounds.min.z,-7.5);
  const part=[...scene.entities.values()].find(p=>p.name==='Ground slab');
  assert.equal(part.group,'Structure');
  assert.deepEqual(part.properties,[{name:'Rhino user text',properties:[['Element','1'],['Zone','Structure']]}]);
});
const testBox=(center,size)=>boxPart(1,'Test box','Test',center,size,[1,1,1,1]);
const floor=()=>testBox([0,-.15,0],[25,.3,25]);
const input={yaw:0,pitch:0,forward:0,strafe:0,lift:0,dt:1/60,speed:3.2,crouch:false,jump:false};

test('walking stops at a wall that flying crosses',()=>{
  const world=createCollision([floor(),testBox([0,1.5,-2],[10,3,.4])]);
  const w=createWalker(new Vector3(0,0,0),world,-.3);
  const moving={...input,forward:1};
  let fly=new Vector3(0,1.65,0);
  for(let i=0;i<90;i++){walkStep(w,moving);fly=flyStep(fly,moving);}
  assert.ok(w.feet.z>=-1.59&&w.feet.z<=-1.45,`walker Z: ${w.feet.z}`);
  assert.ok(fly.z < -2.4);
});
test('walker settles under gravity, jumps and crouches',()=>{
  const w=createWalker(new Vector3(0,1.3,0),createCollision([floor()]),-.30);
  for(let i=0;i<70;i++)walkStep(w,input);
  assert.ok(w.grounded&&Math.abs(w.feet.y)<.01);
  walkStep(w,{...input,jump:true});
  for(let i=0;i<18;i++)walkStep(w,input);
  assert.ok(w.feet.y>.5);
  for(let i=0;i<95;i++)walkStep(w,{...input,crouch:true});
  assert.ok(w.grounded&&w.eye<1.10);
  for(let i=0;i<40;i++)walkStep(w,input);
  assert.ok(w.eye>1.6);
});
test('walker climbs a shallow step but not a vertical wall',()=>{
  const w=createWalker(new Vector3(0,0,0),createCollision([floor(),testBox([0,.08,-2],[2,.16,2])]),-.3);
  for(let i=0;i<30;i++)walkStep(w,{...input,forward:1});
  assert.ok(w.feet.y>.15,`walker Y: ${w.feet.y}, Z: ${w.feet.z}`);
});
