import assert from 'node:assert/strict';
import {test} from 'node:test';
import {level,wallType,wallHost,wallBody} from '../portable-project/commands.ts';
import {line,point,rail} from '../portable-project/core.ts';

const makeAxis=(length=6)=>line(point(0,0,0),point(length,0,0));
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test('straight host uses explicit levels, baseline orientation and shared wall type without a registry',()=>{
 const base=level('Ground',0),top=level('Ceiling',3),type=wallType('Wall 200',.2);
 const host=wallHost('Bay',makeAxis(),base,top,type),body=wallBody(host);
 near(Number(body.properties!.grossVolumeM3),3.6);
 assert.equal(body.kind,'wall');assert(body.geometry!.length>0);assert.equal(host.wallType,type);
 assert.deepEqual(host.frame.origin,[0,0,0]);assert.deepEqual(host.frame.x,[1,0,0]);assert.deepEqual(host.frame.z,[0,0,1]);
 const bounds=[0,1,2].map(i=>{const v=body.geometry!.flatMap(p=>p.points.map(q=>q[i]));return [Math.min(...v),Math.max(...v)]});
 bounds.flat().forEach((v,i)=>near(v,[0,6,-.1,.1,0,3][i]));
 const taller=wallHost('Bay',makeAxis(7),base,level('Higher',4),type);
 near(Number(wallBody(taller).properties!.grossVolumeM3),5.6);
 const thicker=wallType('Wall 200',.3);
 near(Number(wallBody(wallHost('Bay',makeAxis(),base,top,thicker)).properties!.grossVolumeM3),5.4);
 near(Number(wallBody(wallHost('Return',line(point(6,0,0),point(6,2,0)),base,top,thicker)).properties!.grossVolumeM3),1.8);
 assert.equal(type.thickness,.2);
 assert.throws(()=>wallHost('Bad',makeAxis(),base,base,type),/Wall height/);
 assert.throws(()=>wallHost('Bad',makeAxis(),top,base,type),/Wall height/);
 assert.throws(()=>wallType('Bad',0),/Wall thickness/);
 assert.throws(()=>wallType('Bad',-1),/Wall thickness/);
 assert.throws(()=>wallHost('Bad',line(point(0,0,0),point(0,0,1)),base,top,type),/horizontal/);
 assert.throws(()=>wallHost('Bad',rail(point(0,0,0),point(3,1,0),point(6,0,0)),base,top,type),/straight/);
 assert.throws(()=>line(point(0,0,0),point(0,0,0)),/Degenerate|zero|distinct/i);
});

