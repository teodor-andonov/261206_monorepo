import {Triangle,Vector3} from 'three';
import {Octree} from 'three/addons/math/Octree.js';
import {Capsule} from 'three/addons/math/Capsule.js';

const up=new Vector3(0,1,0);
const radius=.23, standing=1.65, crouched=1.05, gravity=9.81;
export const maxCollisionTriangles=60000;

export function firstPersonDirection(yaw,pitch){
  return new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
}
export function createCollision(parts){
  const octree=new Octree();
  let count=0;
  for(const p of parts){
    for(let i=0;i<p.indices.length;i+=3){
      const [a,b,c]=[0,1,2].map(j=>new Vector3().fromArray(p.positions,p.indices[i+j]*3));
      const t=new Triangle(a,b,c);
      if(t.getArea()<1e-9)continue;
      octree.addTriangle(t);count++;
    }
  }
  if(count)octree.build();
  return count?octree:null;
}
export function lookAngles(yaw,pitch,dx,dy){
  return {yaw:yaw+dx*.0038,pitch:Math.max(-1.52,Math.min(1.52,pitch-dy*.0038))};
}
export function walkerFromEye(eye,tree,floor){
  return createWalker(eye.clone().addScaledVector(up,-standing),tree,floor);
}
const capsuleAt=(feet,height)=>new Capsule(
  feet.clone().addScaledVector(up,radius),feet.clone().addScaledVector(up,height-radius),radius);
function displacement(yaw,pitch,forward,strafe,lift=0){
  const ahead=firstPersonDirection(yaw,pitch);
  const right=new Vector3().crossVectors(ahead,up).normalize();
  const result=ahead.multiplyScalar(forward).addScaledVector(right,strafe).addScaledVector(up,lift);
  return result.lengthSq()>1?result.normalize():result;
}
export function flyStep(pos,{yaw,pitch,forward,strafe,lift,dt,speed}){
  return pos.clone().addScaledVector(displacement(yaw,pitch,forward,strafe,lift),Math.min(.05,Math.max(0,dt))*speed);
}
export function createWalker(feet,tree,floor){
  return {feet:feet.clone(),tree,floor,velocity:0,grounded:false,height:standing,eye:standing};
}
export function walkStep(w,{yaw,forward,strafe,dt,speed,crouch,jump}){
  const tick=Math.min(.05,Math.max(0,dt));
  const desired=crouch?crouched:standing;
  if(desired<w.height||(desired>w.height&&!w.tree?.capsuleIntersect(capsuleAt(w.feet.clone().addScaledVector(up,.004),desired))))w.height=desired;
  if(jump&&w.grounded){w.velocity=4.1;w.grounded=false;}
  const delta=displacement(yaw,0,forward,strafe).multiplyScalar(speed*(w.height===crouched?.52:1));
  const steps=Math.max(1,Math.ceil(tick/(1/120)));
  const step=tick/steps;
  for(let s=0;s<steps;s++){
    const feet=w.feet, wasGrounded=w.grounded;
    w.grounded=false;
    // Test a short lift before moving to step over a curb, not through a wall.
    const travel=delta.clone().multiplyScalar(step);
    feet.add(travel);
    const wall=w.tree?.capsuleIntersect(capsuleAt(feet,w.height));
    if(wasGrounded&&wall&&wall.normal.y<.35&&travel.lengthSq()>0){
      const lifted=feet.clone().addScaledVector(up,.22);
      const clear=!w.tree.capsuleIntersect(capsuleAt(lifted,w.height));
      if(clear){
        const probe=lifted.clone().addScaledVector(up,-.23);
        const support=w.tree.capsuleIntersect(capsuleAt(probe,w.height));
        if(support&&support.normal.y>.5){feet.copy(probe).addScaledVector(support.normal,support.depth+.0001);}
      }
    }
    w.velocity-=gravity*step;
    feet.y+=w.velocity*step;
    for(let pass=0;pass<3;pass++){
      const hit=w.tree?.capsuleIntersect(capsuleAt(feet,w.height));
      if(!hit)break;
      feet.addScaledVector(hit.normal,hit.depth+.0001);
      if(hit.normal.y>.45&&w.velocity<=0){w.grounded=true;w.velocity=0;}
      if(hit.normal.y<-.45&&w.velocity>0)w.velocity=0;
    }
    if(feet.y<w.floor){feet.y=w.floor;w.velocity=0;w.grounded=true;}
  }
  w.eye+=(w.height-w.eye)*(1-Math.exp(-20*tick));
  return w.feet.clone().addScaledVector(up,w.eye);
}
