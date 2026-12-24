import assert from 'node:assert/strict';
import {test} from 'node:test';
import {point,line,polyline,chord,sample,curveDefinition,tessellateCurve} from '../portable-project/core.ts';
import {lineToVector,move,vector} from '../portable-project/commands.ts';
test('exact segments, explicit displacement and arc-length polyline parameters',()=>{
 const a=point(1,2,0),b=point(4,6,0),ab=line(a,b);
 assert.deepEqual(ab.definition,{type:'line',start:[1,2,0],end:[4,6,0]});
 assert.deepEqual(lineToVector(ab).p,[3,4,0]);assert.deepEqual((move(a,lineToVector(ab))).p,b.p);
 assert.deepEqual(lineToVector(line(b,a)).p,[-3,-4,0]);
 const p=polyline([point(0,0,0),point(3,0,0),point(3,1,0)]);
 assert.deepEqual(sample(p,.5),[2,0,0]);assert.deepEqual(sample(p,0),[0,0,0]);assert.deepEqual(sample(p,1),[3,1,0]);
 assert.equal(p.properties?.length,4);assert.deepEqual(tessellateCurve(curveDefinition(p)),p.points);
 assert.throws(()=>lineToVector(p),/exact straight segment/);assert.deepEqual(lineToVector(chord(p)).p,[3,1,0]);
 const closed=polyline([point(0,0,0),point(3,0,0),point(3,1,0)],'closed');
 assert.deepEqual(sample(closed,0),sample(closed,1));assert.throws(()=>chord(closed));assert.throws(()=>polyline([a,a]));assert.throws(()=>polyline([a,b,a],'closed'));assert.throws(()=>sample(p,1.1));
 const moved=move([p,ab],vector(0,0,2));assert.deepEqual(sample(moved[0],.5),[2,0,2]);assert.equal(moved[0].definition?.type,'polyline');assert.equal(moved[1].definition?.type,'line');
});

import {rail,cubicBezier,interpolateSpline,arc,circle,reverseCurve,plane,curveDerivative,curveLength,evaluateCurve,definedCurve} from '../portable-project/core.ts';
import {rotate,scale} from '../portable-project/commands.ts';
test('control curves, interpolating splines and analytic arcs retain mathematical definitions',()=>{
 const a=point(0,0,0),b=point(1,2,0),c=point(2,0,0),d=point(3,1,0);
 const near=(v:number[],w:number[])=>v.forEach((n,i)=>assert(Math.abs(n-w[i])<1e-8));
 const q=rail(a,b,c),qd=curveDefinition(q);assert.equal(qd.type,'bezier');near(sample(q,.5),[1,1,0]);near(curveDerivative(qd,.5)!,[2,0,0]);
 const cubic=cubicBezier(a,b,c,d),fit=interpolateSpline([a,b,c,d]);near(sample(cubic,0),a.p);near(sample(cubic,1),d.p);for(const [i,p] of [a,b,c,d].entries())near(sample(fit,i/3),p.p);
 assert.notDeepEqual(sample(cubic,1/3),sample(fit,1/3));assert.throws(()=>interpolateSpline([a,b,b]));assert.throws(()=>rail(a,a,c));
 const frame=plane(a,'XY',3,3),quarter=arc(frame,1,0,90),ad=curveDefinition(quarter);near(sample(quarter,1),[0,1,0]);near(sample(quarter,.5),[Math.SQRT1_2,Math.SQRT1_2,0]);
 assert(Math.abs(curveLength(ad)-Math.PI/2)<1e-12);
 const rev=reverseCurve(quarter);near(sample(rev,.3),sample(quarter,.7));near(sample(rotate(quarter,frame,90),.5),[-Math.SQRT1_2,Math.SQRT1_2,0]);near(sample(scale(quarter,a,2),1),[0,2,0]);
 assert.equal(rotate(quarter,frame,90).definition?.type,'arc');
 const ring=circle(frame,1);near(sample(ring,0),sample(ring,1));assert(Math.abs(curveLength(curveDefinition(ring))-2*Math.PI)<1e-12);
 const fine=definedCurve(qd,'quadratic',{tolerance:1e-5,maxSegments:512}),rough=definedCurve(qd,'quadratic',{tolerance:.2,maxSegments:4});
 assert(fine.points.length>rough.points.length);near(sample(fine,.371),sample(rough,.371));assert.equal(fine.properties?.length,rough.properties?.length);
 assert(Math.abs(curveLength(qd)-Math.sqrt(5)-Math.asinh(2)/2)<1e-5); // integral sqrt(4 + (4 - 8t)^2) dt
});

import {evaluateCurveAt,evaluateCurveFrame,measureCurveLength,divideCurve,divideCurveAtParameters,vectorLine,orient} from '../portable-project/commands.ts';
import {dataValue,dot,sub,length} from '../portable-project/core.ts';
import {dataReferences} from '../src/data-references.ts';
test('curve evaluation returns typed addresses, unit tangent and explicit frame validity',()=>{
 const a=point(0,0,0),b=point(1,2,0),c=point(2,0,0),rail1=rail(a,b,c);
 const hit=evaluateCurveAt(rail1,.25),frameHit=evaluateCurveFrame(rail1,.25,vector(0,0,1),1,1);
 const near=(x:number[],y:number[])=>x.forEach((v,i)=>assert(Math.abs(v-y[i])<1e-8));
 near(hit.point.p,[.5,.75,0]);near(hit.tangent!.p,[Math.SQRT1_2,Math.SQRT1_2,0]);assert(Math.abs(length(hit.tangent!.p)-1)<1e-9);
 near(frameHit.frame!.frame.z,hit.tangent!.p);
 const ref=dataReferences({hit:dataValue(hit)!,frameHit:dataValue(frameHit)!});
 assert.equal(ref.resolve('hit.point')?.value.kind,'point');assert.equal(ref.resolve('hit.tangent')?.value.kind,'vector');assert.equal(ref.resolve('frameHit.frame')?.value.kind,'plane');
 const next=vectorLine(hit.point,hit.tangent!,2),moved=orient(line(a,c),plane(a,'XY',1,1),frameHit.frame!);
 near(sample(next,0),hit.point.p);near(sample(moved,0),hit.point.p);
 const edited=rail(a,point(1,3,0),c);assert.notDeepEqual(evaluateCurveAt(edited,.25).tangent!.p,hit.tangent!.p);assert.notDeepEqual(evaluateCurveFrame(edited,.25,vector(0,0,1),1,1).frame!.p,frameHit.frame!.p);
 const arc1=arc(plane(a,'XY',1,1),1,0,90),onArc=evaluateCurveAt(arc1,.25);assert(Math.abs(dot(onArc.point.p,onArc.tangent!.p))<1e-9);assert.equal(measureCurveLength(arc1),Math.PI/2);
 assert.equal(evaluateCurveFrame(line(a,c),.5,vector(1,0,0),1,1).frame,undefined);
 const path=polyline([a,point(3,0,0),point(3,1,0)]);assert.match(evaluateCurveAt(path,.75).tangentStatus,/corner/);assert.equal(evaluateCurveAt(path,.75).tangent,undefined);
 assert.equal(divideCurve(rail1,4).length,5);near(divideCurveAtParameters(path,[.5,.75])[0].p,[2,0,0]);
 assert.throws(()=>divideCurve(rail1,0));assert.throws(()=>divideCurveAtParameters(rail1,[1.5]));
});
