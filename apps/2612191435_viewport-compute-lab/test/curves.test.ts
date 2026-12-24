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
