import assert from 'node:assert/strict';
import {test} from 'node:test';
import {point,planeFromPoints,line,polyline} from '../portable-project/core.ts';
import {pointOnCurve,pointOnPlane} from '../portable-project/commands.ts';
import {worldWorkplane,worldCoordinates,localCoordinates,constrainLocal,allowedSnap,snapParameters,closestSnap,fixedPlacement,type PointPlacement} from '../src/point-placement.ts';
const near=(a:number[],b:number[])=>a.forEach((x,i)=>assert(Math.abs(x-b[i])<1e-8));
test('tilted workplane local metres, deterministic exact snap, grid/axis and explicit fixed placement',()=>{
 const a=point(0,0,0),b=point(2,0,2),c=point(0,2,0),p=planeFromPoints(a,b,c,4,4),f=p.frame;
 near(localCoordinates(f,worldCoordinates(f,[2,1,0])),[2,1,0]);near(pointOnPlane(p,2,1,0).p,[Math.SQRT2,1,Math.SQRT2]);
 assert.deepEqual(constrainLocal([2.12,3.1,4],[0,2,0],'U',.25),[2,2,0]);
 const path=polyline([a,point(3,0,0),point(3,1,0)]);assert(snapParameters(path.definition!).some(p=>p.kind==='midpoint'&&p.parameter===.375));
 const curve=line(a,b);near(pointOnCurve(curve,.5).p,[1,0,1]);assert.deepEqual(snapParameters(curve.definition!).map(s=>s.parameter),[0,.5,1]);
 const config:PointPlacement={frame:worldWorkplane('XY'),workplane:'XY',axis:'none',anchor:[0,0,0],objectSnap:true,gridStep:.5,snaps:[{point:[1,0,1],reference:'line1',kind:'midpoint',parameter:.5},{point:[1,0,1],reference:'p1',kind:'point'}]};
 const pick=closestSnap(config.snaps,p=>p,p=>Math.hypot(p[0]-1,p[1]),config);assert.equal(pick?.snap.reference,'p1');assert.equal(pick?.local[2],1);assert(!allowedSnap(pick!.local,[0,0,0],'U'));
 near(fixedPlacement(config,[1.2,2.3,0]).point,[1,2.5,0]);
});
