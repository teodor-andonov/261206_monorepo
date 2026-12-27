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


import {intersectLinePatch,setBoundaryMeshCache,boundaryCacheMetrics} from '../portable-project/core.ts';
test('line and boundary intersection refines against mathematical evaluator, not preview',()=>{
 const flat=boundaryPatch(loop([[0,0,0],[2,0,0],[2,2,0],[0,2,0]]));
 const result=intersectLinePatch(line(p([1,1,-1]),p([1,1,2])),flat,1e-6);
 assert.equal(result.hits.length,1);near(result.hits[0].point.p,[1,1,0]);
 assert.equal(intersectLinePatch(line(p([4,4,-1]),p([4,4,2])),flat).hits.length,0);
 assert.match(intersectLinePatch(line(p([0,0,0]),p([1,0,0])),flat).status,/Parallel or coincident/);
 const spatial=boundaryPatch(loop([[0,0,0],[2,0,0],[2,2,1],[0,2,0]])),q=boundaryPoint(spatial.definition,.5,.5);
 const vertical=line(p(add(q,[0,0,-2])),p(add(q,[0,0,2])));
 const hit=intersectLinePatch(vertical,spatial,1e-6);assert(hit.hits.length>0);assert(hit.hits.some(h=>length(sub(h.point.p,q))<=1e-6));assert(hit.hits.every(h=>h.residual<=1e-6));
 assert.throws(()=>intersectLinePatch(vertical,spatial,0),/tolerance/);
 setBoundaryMeshCache(new Map());const before=boundaryCacheMetrics.hits;const one=boundaryPatch(flat.sourceCurves),two=boundaryPatch(flat.sourceCurves);assert.equal(one.geometry,two.geometry);assert(boundaryCacheMetrics.hits>before);
});

import {mixedCurve} from '../portable-project/core.ts';
test('curved shared seam retains exact curve and compatible tangent plane',()=>{
 const A=p([0,0,0]),B=p([1,0,0]),C=p([1,1,0]),D=p([0,1,0]),E=p([2,0,.6]),F=p([2,1,.7]);
 const shared=mixedCurve([B,p([1,.5,.2]),C],'open',[0,'smooth',0]);
 const left=boundaryPatch([line(A,B),shared,line(C,D),line(D,A)],[{},{mode:'smooth'}]);
 const right=boundaryPatch([line(B,E),line(E,F),line(F,C),shared],[{},{},{},{mode:'smooth'}]);
 const [L,R]=patchNetwork([left,right]);
 for(const t of [.03,.15,.33,.5,.67,.85,.97]){
  const a=measuredJoin(L,1,t),b=measuredJoin(R,3,1-t);
  const angle=Math.acos(Math.min(1,Math.abs(dot(a,b))))*180/Math.PI;
  assert(angle<.05,'curved seam normal angle '+angle);
  near(evaluateCurve(L.definition.edges[1],t),evaluateCurve(R.definition.edges[3],1-t))
 }
});
test('bounded planar curved outline accepts evaluated edge points, not its coarse chords',()=>{
 const c=arc(plane(point(0,0,0),'XY',1,1),1,0,90);
 const patch=boundaryPatch([c,line(point(0,1,0),point(0,0,0)),line(point(0,0,0),point(1,0,0))]),d=patch.definition,chart=d.planar!;
 for(const t of [.0234,.12345,.34567,.78901,.9325]){
  const p0=evaluateCurve(curveDefinition(c),t),q=sub(p0,chart.frame.origin);
  const u=(dot(q,chart.frame.x)-chart.min[0])/chart.size[0],v=(dot(q,chart.frame.y)-chart.min[1])/chart.size[1];
  near(boundaryPoint(d,u,v),p0,1e-8)
 }
});

import {discoverPatches} from '../portable-project/core.ts';
test('unordered nested network, straight crossings and a cube discover actual bounded faces',()=>{
 const square=loop([[0,0,0],[2,0,0],[2,2,0],[0,2,0]]);
 const a=line(p([1,0,0]),p([1,2,0])),b=line(p([0,1,0]),p([2,1,0]));
 const faces=discoverPatches([[square[2],a],square[0],square[3],b,square[1]]);
 assert.equal(faces.length,4);for(const f of faces)assert.equal(f.geometry!.length,2);
 const pts=Array.from({length:8},(_,i)=>point(i&1,(i>>1)&1,(i>>2)&1));
 const edges=pts.flatMap((pt,i)=>[1,2,4].filter(bit=>!(i&bit)).map(bit=>line(pt,pts[i|bit])));
 assert.equal(discoverPatches(edges.reverse()).length,6);
 const pent=loop([[0,0,0],[2,0,.2],[3,1,1],[1.5,2,0],[0,1,.4]]);assert.equal(discoverPatches([pent[3],pent[1],pent[4],pent[0],pent[2]]).length,1);
 assert.equal(discoverPatches([mixedCurve([p([0,0,0]),p([2,0,0]),p([2,2,0]),p([0,2,0])],'closed',[.2,'smooth',0,.3])]).length,1);
 assert.throws(()=>discoverPatches([a,b]),/No closed regions/);
});

test('reject unresolved curve networks and nested planar holes rather than silently omit spans',()=>{
 const outer=loop([[0,0,0],[4,0,0],[4,4,0],[0,4,0]]);
 const inset=loop([[1,1,0],[3,1,0],[3,3,0],[1,3,0]]);
 assert.throws(()=>discoverPatches([...outer,...inset]),/Nested closed regions/);
 assert.throws(()=>discoverPatches([...outer,line(p([1,1,0]),p([2,2,0]))]),/Some selected curves/);
 assert.equal(discoverPatches([...outer,...loop([[5,0,0],[6,0,0],[6,1,0],[5,1,0]])]).length,2);
});

test('curved overhanging divider is restricted to exact bounded regions',()=>{
 const outline=mixedCurve([p([0,0,0]),p([4,0,0]),p([4,4,0]),p([0,4,0])],'closed',[0,0,0,0]);
 const vertical=line(p([2,0,0]),p([2,4,0]));
 for(const mode of ['smooth',.7] as const){
  const curved=mixedCurve([p([-1,1,0]),p([1,3,0]),p([5,2,0])],'open',[0,mode,0]);
  const faces=discoverPatches([outline,vertical,curved]);assert.equal(faces.length,4);
  const area=faces.flatMap(f=>f.geometry??[]).reduce((sum,t)=>sum+length(cross(sub(t.points[1],t.points[0]),sub(t.points[2],t.points[0])))/2,0);
  assert(Math.abs(area-16)<.015,'area '+area);
  for(const f of faces)for(const e of f.definition.edges)for(const t of [0,.25,.5,.75,1]){const q=evaluateCurve(e,t);assert(q[0]>=-1e-6&&q[0]<=4+1e-6&&q[1]>=-1e-6&&q[1]<=4+1e-6)}
  assert(faces.some(f=>f.definition.edges.some(e=>e.type==='pieces'||e.type==='bezier'||e.type==='arc')));
  // Evaluate the derived curved portions against the original evaluator.
  const original=curveDefinition(curved);
  for(const edge of faces.flatMap(f=>f.definition.edges).filter(e=>e.type==='pieces'||e.type==='bezier'||e.type==='arc'))for(const t of [.2,.5,.8]){
   const q=evaluateCurve(edge,t),dist=(u:number)=>length(sub(q,evaluateCurve(original,u)));
   let best=0;for(let i=1;i<=128;i++)if(dist(i/128)<dist(best))best=i/128;
   let lo=Math.max(0,best-1/128),hi=Math.min(1,best+1/128);
   for(let j=0;j<40;j++){const x=(2*lo+hi)/3,y=(lo+2*hi)/3;if(dist(x)<dist(y))hi=y;else lo=x}
   assert(dist((lo+hi)/2)<1e-6,'restricted curve changed shape');
  }
 }
 const horizontal=mixedCurve([p([-1,1,0]),p([1,3,0]),p([5,2,0])],'open',[0,'smooth',0]);
 const bentVertical=mixedCurve([p([1,-1,0]),p([3,2,0]),p([2,5,0])],'open',[0,'smooth',0]);
 assert.equal(discoverPatches([outline,horizontal,bentVertical]).length,4);
 const lifted=mixedCurve([p([-1,1,.1]),p([1,3,.1]),p([5,2,.1])],'open',[0,'smooth',0]);
 assert.throws(()=>discoverPatches([outline,vertical,lifted]),/Some selected curves/);
});
test('curved 3D canopy returns four nonplanar patches with shared exact inputs',async()=>{
 const {canopyPatches}=await import('../portable-project/boundary-demo.ts');
 assert.equal(canopyPatches.length,4);assert(canopyPatches.every(p=>!p.definition.planar&&p.geometry!.every(t=>t.shaded&&t.showEdges===false)));
 const incidence=new Map<Curve,number>();for(const patch of canopyPatches)for(const c of patch.sourceCurves)incidence.set(c,(incidence.get(c)??0)+1);
 assert.equal([...incidence.values()].filter(n=>n===2).length,4);
 assert.equal([...incidence.values()].filter(n=>n===1).length,8);
});

test('quadratic correction reproduces curved analytic 3-, 4-, 5- and 8-sided patches',()=>{
 const graph=(x:number,y:number):V=>[x,y,2-.4*x*x-.6*y*y+.1*x*y+.15*x];
 for(const count of [3,4,5,8]){
  const vertices=Array.from({length:count},(_,i)=>graph(Math.cos(i*2*Math.PI/count),Math.sin(i*2*Math.PI/count)));
  const curves=vertices.map((a,i)=>{
   const b=vertices[(i+1)%count],mid=graph((a[0]+b[0])/2,(a[1]+b[1])/2);
   const c:Curve={...line(p(a),p(b)),definition:{type:'bezier',controls:[a,sub(mul(mid,2),mul(add(a,b),.5)),b]}};
   return c
  });
  const f=boundaryPatch(curves),d=f.definition;
  assert.equal(f.properties?.method,'quadratic fit + exact boundary correction');
  near(boundaryPoint(d,.5,.5),graph(0,0));
  for(let i=0;i<count;i++){
   const a=d.domain[i],b=d.domain[(i+1)%count];
   for(const t of [.03,.23,.5,.77,.97]){
    const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t;
    for(const r of [0,.001,.15,.5,.95,1]){
     const x=.5+(u-.5)*r,y=.5+(v-.5)*r,q=boundaryPoint(d,x,y);
     near(q,graph((x-.5)/.48,(y-.5)/.48),1e-7);
    }
   }
  }
 }
});
test('non-quadratic curves retain boundary limits and canopy does not sink to corners',async()=>{
 const {canopyPatches}=await import('../portable-project/boundary-demo.ts');
 for(const f of canopyPatches){
  const d=f.definition;assert(boundaryPoint(d,.5,.5)[2]>d.center[2]+.3);
  const v=d.edges.map(e=>evaluateCurve(e,0)),normal=v.reduce((s0,p,i)=>add(s0,cross(sub(p,d.center),sub(v[(i+1)%v.length],d.center))),[0,0,0] as V);
  for(const tr of f.geometry!){const [a,b,c]=tr.points;assert(dot(cross(sub(b,a),sub(c,a)),normal)>0,'folded canopy triangle')}
  for(let i=0;i<d.edges.length;i++){
   const a=d.domain[i],b=d.domain[(i+1)%d.domain.length];
   for(const t of [.03,.2,.5,.8,.97]){
    const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t,q=evaluateCurve(d.edges[i],t);
    near(boundaryPoint(d,u,v),q);
    near(boundaryPoint(d,u+(.5-u)*1e-7,v+(.5-v)*1e-7),q,2e-6);
   }
  }
 }
});

test('concave spatial chart warns about projected folds rather than claiming valid topology',()=>{
 const f=boundaryPatch(loop([[0,0,0],[2,0,0],[2,2,.4],[1,.8,.2],[0,2,0]]));
 assert.match(String(f.properties?.shapeWarning),/folds in average-plane projection/);
});

test('generalized Coons and thin-plate bending evaluate exact boundary limits for n-gons',()=>{
 for(const count of [3,4,5,8]){
  const v=Array.from({length:count},(_,i):V=>[Math.cos(i*2*Math.PI/count),Math.sin(i*2*Math.PI/count),.2*Math.sin(3*i*2*Math.PI/count)]);
  const curves=v.map((a,i):Curve=>{
   const b=v[(i+1)%count],c=mul(add(a,b),.5);c[2]+=.6;
   return {...line(p(a),p(b)),definition:{type:'bezier',controls:[a,c,b]}}
  });
  for(const method of ['coons','minimum-bending'] as const){
   const f=boundaryPatch(curves,[],1e-6,method),d=f.definition;
   assert.equal(d.method,method);assert(f.geometry!.every(t=>t.points.every(p=>p.every(Number.isFinite))));
   for(let i=0;i<count;i++){
    const a=d.domain[i],b=d.domain[(i+1)%count];
    for(const t of [.03,.17,.5,.89,.97]){
     const u=a[0]+(b[0]-a[0])*t,v=a[1]+(b[1]-a[1])*t,q=evaluateCurve(d.edges[i],t);
     near(boundaryPoint(d,u,v),q);
     near(boundaryPoint(d,u+(.5-u)*1e-7,v+(.5-v)*1e-7),q,4e-6);
    }
   }
  }
 }
});
test('comparison uses identical translated dome and five-sided boundaries; planar fast path is retained',async()=>{
 const demo=await import('../portable-project/boundary-demo.ts');
 for(const [base,coons,bending] of [[demo.canopyPatches,demo.canopyCoons,demo.canopyBending],[demo.pentagonQuadratic,demo.pentagonCoons,demo.pentagonBending]]){
  assert.equal(base.length,coons.length);assert.equal(base.length,bending.length);
  for(const [i,a] of base.entries()){
   for(const [other,offset] of [[coons[i],5.5],[bending[i],11]] as const){
    assert(!other.properties?.shapeWarning);
    assert.equal(a.definition.edges.length,other.definition.edges.length);
    for(const [j,c] of a.definition.edges.entries())for(const t of [0,.13,.5,.9,1])near(add(evaluateCurve(c,t),[offset,0,0]),evaluateCurve(other.definition.edges[j],t),1e-7);
    assert(length(sub(add(boundaryPoint(a.definition,.5,.5),[offset,0,0]),boundaryPoint(other.definition,.5,.5)))>1e-4);
   }
  }
 }
 for(const method of ['quadratic','coons','minimum-bending'] as const){
  const f=boundaryPatch(loop([[0,0,0],[2,0,0],[2,2,0],[0,2,0]]),[],1e-6,method);
  assert.equal(f.properties?.method,'planar polygon');assert.equal(f.geometry?.length,2)
 }
});
