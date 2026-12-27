import test from 'node:test';import assert from 'node:assert/strict';
import {point,line,arc,plane,boundaryPatch,curveDefinition,evaluateCurve,boundaryPoint,boundaryEdgeNormal,length,sub,add,mul,cross,type V,type Point,type Curve} from '../portable-project/core.ts';
const p=(a:V)=>point(...a);
const loop=(v:V[])=>v.map((a,i)=>line(p(a),p(v[(i+1)%v.length])));
const near=(a:V,b:V,t=1e-8)=>assert(length(sub(a,b))<t,`${a} vs ${b}`);
test('planar cube patches are six compact polygons sharing edges',()=>{
 const points:Array<Point>=Array.from({length:8},(_,i)=>point(i&1,(i>>1)&1,(i>>2)&1));
 const edges=new Map<string,Curve>();
 const e=(i:number,j:number)=>{const key=[i,j].sort().join('-');if(!edges.has(key))edges.set(key,line(points[i],points[j]));return edges.get(key)!};
 const faces=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]].map(f=>boundaryPatch(f.map((i,j)=>e(i,f[(j+1)%4]))));
 assert.equal(edges.size,12);assert.equal(faces.length,6);for(const f of faces){assert.equal(f.properties?.method,'planar polygon');assert.equal(f.geometry?.length,2);assert(f.definition.planar)}
});
test('concave five-sided plane triangulates the interior, curvilinear plane stays planar',()=>{
 const f=boundaryPatch(loop([[0,0,0],[2,0,0],[2,2,0],[1,.8,0],[0,2,0]]));
 assert.equal(f.geometry?.length,3);
 const area=f.geometry!.reduce((sum,t)=>sum+length(cross(sub(t.points[1],t.points[0]),sub(t.points[2],t.points[0])))/2,0);
 assert(Math.abs(area-2.8)<1e-9);
 const circ=arc(plane(point(0,0,0),'XY',1,1),1,0,90),curved=boundaryPatch([circ,line(p([0,1,0]),p([0,0,0])),line(p([0,0,0]),p([1,0,0]))]);
 assert.equal(curved.properties?.method,'bounded plane');assert(curved.definition.planar);
 assert.throws(()=>boundaryPatch(loop([[0,0,0],[1,1,0],[1,0,0],[0,1,0]])),/cross|area/);
});
test('spatial triangle quad and pentagon interpolate every curve exactly',()=>{
 for(const vertices of [
 [[0,0,0],[2,0,.2],[1,2,1]],
 [[0,0,0],[2,0,0],[2,2,1],[0,2,0]],
 [[0,0,0],[2,0,.2],[3,1,1],[1.5,2,0],[0,1,.4]]
 ] as V[][]){
  const curves=loop(vertices);
  // Three linear edges always define a plane; introduce a spatial curved rail.
  if(vertices.length===3){const a=vertices[0],b=vertices[1];curves[0]={...curves[0],definition:{type:'bezier',controls:[a,[1,0,1.7],b]}}}
  const f=boundaryPatch(curves),d=f.definition;
  assert.equal(d.planar,undefined);assert(f.geometry!.length>0);
  for(let i=0;i<d.edges.length;i++)for(const t of [0,.17,.5,.91,1]){
   const a=d.domain[i],b=d.domain[(i+1)%d.domain.length];
   near(boundaryPoint(d,a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t),evaluateCurve(d.edges[i],t));
  }
  assert(boundaryPoint(d,.5,.5).every(Number.isFinite));assert(boundaryEdgeNormal(d,0,.5)?.every(Number.isFinite))
 }
});


import {patchNetwork,unit,dot,curveDerivative} from '../portable-project/core.ts';
function measuredJoin(f:ReturnType<typeof boundaryPatch>,i:number,t:number){
 const d=f.definition,a=d.domain[i],b=d.domain[(i+1)%d.domain.length],u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
 const e=[b[0]-a[0],b[1]-a[1]],l=Math.hypot(...e),h=1e-6;
 const p=boundaryPoint(d,u,v),inward=boundaryPoint(d,u-e[1]/l*h,v+e[0]/l*h);
 const tangent=curveDerivative(d.edges[i],t)!;return unit(cross(tangent,sub(inward,p)));
}
test('explicit patch group preserves boundaries and matches actual inward derivatives',()=>{
 const A=p([0,0,0]),B=p([1,0,0]),C=p([1,1,0]),D=p([0,1,0]),E=p([2,0,.5]),F=p([2,1,.7]);
 const shared=line(B,C);
 const left=boundaryPatch([line(A,B),shared,line(C,D),line(D,A)],[{},{mode:'smooth'}]);
 const right=boundaryPatch([line(B,E),line(E,F),line(F,C),shared],[{},{},{},{mode:'smooth'}]);
 const [L,R]=patchNetwork([left,right]);assert(!L.definition.planar);
 for(const t of [.01,.05,.2,.5,.8,.95,.99]){
  const a=measuredJoin(L,1,t),b=measuredJoin(R,3,1-t);const angle=Math.acos(Math.min(1,Math.abs(dot(a,b))))*180/Math.PI;
  assert(angle<.05,'normal angle '+angle);
  const c1=L.definition.edges[1],c2=R.definition.edges[3];near(evaluateCurve(c1,t),evaluateCurve(c2,1-t))
 }
 const mismatch=patchNetwork([left,boundaryPatch(right.sourceCurves)])[0];
 assert.match(JSON.stringify(mismatch.properties?.continuity),/Conflicting requests/);
 assert.throws(()=>patchNetwork([left,right,right]),/Nonmanifold/);
});

