import assert from 'node:assert/strict';
import {test} from 'node:test';
import {level,wallType,wallHost,wallBody,openingType,openingRequest,resolveWall} from '../portable-project/commands.ts';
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

test('rectangular openings cut actual closed wall faces; marks and host relationships remain explicit',()=>{
 const base=level('Ground',0),top=level('Ceiling',3),wt=wallType('Wall 200',.2),host=wallHost('Bay',makeAxis(),base,top,wt);
 const d=openingType('Door','door',1,2.1),w=openingType('Window','window',1.2,1.2);
 const requests=[openingRequest('D-01',host,d,1,0),openingRequest('W-01',host,w,3,.9),openingRequest('W-02',host,w,5,.9)];
 const resolved=resolveWall(host,requests);
 near(Number(resolved.wall.properties!.grossVolumeM3),3.6);
 near(Number(resolved.wall.properties!.openingVolumeM3),.996);
 near(Number(resolved.wall.properties!.netVolumeM3),2.604);
 assert.deepEqual(Object.keys(resolved.fills),['D-01','W-01','W-02']);
 assert.equal(resolved.fills['W-02'].kind,'window');assert.equal(resolved.openings['W-02'].kind,'opening');
 const front=resolved.wall.geometry!.filter(p=>p.points.every(q=>Math.abs(q[1]-.1)<1e-9));
 const covers=(x:number,z:number)=>front.some(f=>x>Math.min(...f.points.map(q=>q[0]))&&x<Math.max(...f.points.map(q=>q[0]))&&z>Math.min(...f.points.map(q=>q[2]))&&z<Math.max(...f.points.map(q=>q[2])));
 assert(!covers(1,1));assert(!covers(3,1.5));assert(!covers(5,1.5));assert(covers(2,1.5));
 assert(resolved.wall.geometry!.some(f=>f.points.every(q=>Math.abs(q[0]-2.4)<1e-9)&&new Set(f.points.map(q=>q[1])).size===2),'window reveal');
 const changed=resolveWall(host,[requests[0],openingRequest('W-01',host,w,3.2,1),requests[2]]);
 assert.notDeepEqual(changed.wall.geometry,resolved.wall.geometry);assert.notDeepEqual(changed.fills['W-01'],resolved.fills['W-01']);assert.deepEqual(changed.fills['W-02'],resolved.fills['W-02']);
 const short=wallHost('Bay',makeAxis(5),base,top,wt);
 assert.throws(()=>resolveWall(short,requests.map(r=>openingRequest(r.mark,short,r.openingType,r.station,r.sill))),/W-02.*outside host/);
 assert.throws(()=>resolveWall(short,requests),/D-01.*different host/);
 assert.throws(()=>resolveWall(host,[requests[0],requests[0]]),/duplicate opening mark/);
 assert.throws(()=>resolveWall(host,[requests[1],openingRequest('W-03',host,w,3.1,.9)]),/W-03.*overlaps W-01/);
 assert.throws(()=>resolveWall(host,[openingRequest('W-04',host,w,2,2.5)]),/W-04.*outside host/);
 const empty=resolveWall(host,[openingRequest('V-01',host,openingType('Empty','void',1,1),2,1)]);
 assert.equal(Object.keys(empty.fills).length,0);near(Number(empty.wall.properties!.netVolumeM3),3.4);
});

import {buildingSchedule} from '../portable-project/commands.ts';
import {dataValue} from '../portable-project/core.ts';
import {dataReferences} from '../src/data-references.ts';
test('ordinary shared opening type, host-relative station, local sill and schedule from the same resolved data',()=>{
 const base=level('Ground',0),top=level('Ceiling',3),wt=wallType('Wall 200',.2),d=openingType('Door','door',1,2.1);
 const build=(length:number,width:number,sill:number)=>{
  const host=wallHost('Bay',makeAxis(length),base,top,wt),w=openingType('Window','window',width,1.2);
  const result=resolveWall(host,[openingRequest('D-01',host,d,1,0),openingRequest('W-01',host,w,3,.9),openingRequest('W-02',host,w,host.length-1,sill)]);
  return {result,schedule:buildingSchedule(result,'bay')};
 };
 const a=build(6,1.2,.9),b=build(6,1.4,.75),c=build(7,1.4,.75);
 assert.equal(b.result.fills['W-01'].properties!.widthM,1.4);assert.equal(b.result.fills['W-02'].properties!.widthM,1.4);
 assert.equal(b.result.fills['W-01'].properties!.sillM,.9);assert.equal(b.result.fills['W-02'].properties!.sillM,.75);
 assert.equal(c.result.fills['W-01'].properties!.stationM,3);assert.equal(c.result.fills['W-02'].properties!.stationM,6);
 assert.deepEqual(Object.keys(a.result.fills),Object.keys(c.result.fills));assert.deepEqual(a.result.fills['W-01'].properties!.stationM,c.result.fills['W-01'].properties!.stationM);
 near(Number(c.schedule.properties!.grossVolumeM3),4.2);near(Number(c.schedule.properties!.openingVolumeM3),1.092);near(Number(c.schedule.properties!.netVolumeM3),3.108);
 const refs=dataReferences({bay:dataValue(c.result)!});
 assert.equal((c.schedule.properties!.rowAddresses as string[]).length,4);
 for(const address of c.schedule.properties!.rowAddresses as string[])assert(refs.resolve(address));
 assert.equal(refs.resolve('bay.fills["W-02"]')!.value.properties!.mark,'W-02');
 assert.equal((c.schedule.properties!.rows as Record<string,unknown>[])[3].mark,'W-02');
});
