import assert from 'node:assert/strict';
import test from 'node:test';
import {r} from './rhino-fixture.mjs';
import {export3dm} from '../portable-project/rhino-export.ts';
import {point,sample,reverseCurve} from '../portable-project/core.ts';
import {nurbsCurve} from '../portable-project/native.ts';

test('ordinary rational controls, validation, reversal and exact Rhino metadata',()=>{
 const controls=[point(1,0,0),point(1,1,0),point(0,1,0)],weights=[1,Math.SQRT1_2,1];
 const curve=nurbsCurve(controls,2,[0,0,0,1,1,1],weights);
 for(let i=0;i<=20;i++)assert.ok(Math.abs(Math.hypot(...sample(curve,i/20))-1)<1e-8);
 assert.ok(Math.abs(sample(curve,.5)[0]-Math.SQRT1_2)<1e-9);
 assert.deepEqual(sample(reverseCurve(curve),0),[0,1,0]);
 assert.throws(()=>nurbsCurve(controls,2,[],[1,0,1]));
 assert.throws(()=>nurbsCurve(controls,2,[0,0,0,0,0,0]));
 assert.throws(()=>nurbsCurve(controls,3));
 const out=export3dm(r,{curve},{occurrences:[{binding:'curve',path:[]}],units:'meters',fidelity:'native-only'});
 const doc=r.File3dm.fromByteArray(out.bytes),obj=doc.objects().get(0);
 assert.ok(obj.geometry().isRational);
 assert.ok(Math.abs(obj.geometry().pointAt(.5)[1]-Math.SQRT1_2)<1e-9);
 assert.deepEqual(JSON.parse(obj.attributes().getUserString('Lab::definition')).weights,weights);
 doc.delete();
});

import {cubicBezier,surfaceCell} from '../portable-project/core.ts';
import {evaluateSurfaceAt} from '../portable-project/commands.ts';
import {smoothLoft} from '../portable-project/native.ts';

const profiles=[0,3,6].map(y=>cubicBezier(point(0,y,0),point(2,y,y===3?2:1),point(4,y,y===3?2:1),point(6,y,0)));
test('open smooth sections, per-use direction, native UV, frames and Rhino readback',()=>{
 const skin=smoothLoft(profiles),backward=[profiles[0],reverseCurve(profiles[1]),profiles[2]];
 assert.throws(()=>smoothLoft(backward),/directions/);
 const corrected=smoothLoft(backward,[false,true,false],'fine');
 assert.equal(sample(backward[1],0)[0],6);
 assert.equal(skin.properties?.area,corrected.properties?.area);
 assert.ok(skin.geometry!.length<corrected.geometry!.length);
 assert.ok(Number(skin.properties?.sectionResidual)<1e-8);
 assert.ok(Number(skin.properties?.normalGapRadians)<1e-4);
 const hit=evaluateSurfaceAt(skin,.5,.5);
 assert.ok(hit.frame&&Math.abs(hit.point.p[2]-1.5)<1e-8);
 assert.ok(surfaceCell(skin,'cell',0,.5,0,.5).surfaceFrame);
 const out=export3dm(r,{skin},{occurrences:[{binding:'skin',path:[]}],units:'meters',fidelity:'native-only'});
 const doc=r.File3dm.fromByteArray(out.bytes),g=doc.objects().get(0).geometry();
 assert.ok(g instanceof r.NurbsSurface);
 assert.ok(Math.abs(g.pointAt(.5,.5)[2]-1.5)<1e-8);
 g.delete();doc.delete();
});
