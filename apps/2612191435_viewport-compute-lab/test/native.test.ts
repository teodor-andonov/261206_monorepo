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
