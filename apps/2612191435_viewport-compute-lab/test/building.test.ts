import assert from 'node:assert/strict';
import {test} from 'node:test';
import {level,wallType,wall,wallPlane,openingType,door,window,opening,cutOpenings,buildingSchedule} from '../portable-project/commands.ts';
import {line,point,rail,plane,planeFromPoints,dataValue} from '../portable-project/core.ts';
import {dataReferences} from '../src/data-references.ts';
import {definitions,editArgumentPath} from '../portable-project/portable-source.ts';
import {computeGraph} from '../portable-project/compute-graph.ts';
import {architecturalCommands} from '../portable-project/commands.ts';

const makeAxis=(length=6)=>line(point(0,0,0),point(length,0,0));
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-9, a+' != '+b);
const base=level('Ground',0),top=level('Ceiling',3),wt=wallType('Wall 200',.2),d=openingType('Door','door',1,2.1),w=openingType('Window','window',1.2,1.2);
test('straight wall is usable geometry with explicit levels, baseline and shared type',()=>{
 const body=wall('Bay',makeAxis(),base,top,wt);
 near(Number(body.properties!.grossVolumeM3),3.6);
 assert.equal(body.kind,'wall');assert.equal(body.geometry!.length,6);assert.equal(body.wallType,wt);
 assert.deepEqual(body.frame.origin,[0,0,0]);assert.deepEqual(body.frame.x,[1,0,0]);assert.deepEqual(body.frame.z,[0,0,1]);
 const bounds=[0,1,2].map(i=>{const v=body.geometry!.flatMap(p=>p.points.map(q=>q[i]));return [Math.min(...v),Math.max(...v)]});
 bounds.flat().forEach((v,i)=>near(v,[0,6,-.1,.1,0,3][i]));
 near(Number(wall('Bay',makeAxis(7),base,level('Higher',4),wt).properties!.grossVolumeM3),5.6);
 const thicker=wallType('Wall 300',.3);
 near(Number(wall('Bay',makeAxis(),base,top,thicker).properties!.grossVolumeM3),5.4);
 near(Number(wall('Return',line(point(6,0,0),point(6,2,0)),base,top,thicker).properties!.grossVolumeM3),1.8);
 assert.equal(wt.thickness,.2);
 assert.throws(()=>wall('Bad',makeAxis(),base,base,wt),/Wall height/);
 assert.throws(()=>wall('Bad',makeAxis(),top,base,wt),/Wall height/);
 assert.throws(()=>wallType('Bad',0),/Wall thickness/);
 assert.throws(()=>wallType('Bad',-1),/Wall thickness/);
 assert.throws(()=>wall('Bad',line(point(0,0,0),point(0,0,1)),base,top,wt),/horizontal/);
 assert.throws(()=>wall('Bad',rail(point(0,0,0),point(3,1,0),point(6,0,0)),base,top,wt),/straight/);
 assert.throws(()=>line(point(0,0,0),point(0,0,0)),/Degenerate|zero|distinct/i);
});

test('standalone door and window resolve placement in any valid plane, with no wall association',()=>{
 const place=plane(point(12,-4,5),'XZ',4,3),freeDoor=door('D',place,d,{finish:'oak'}),freeWindow=window('W',place,w);
 assert.equal(freeDoor.kind,'door');assert.equal(freeDoor.placement,place);assert.equal(freeDoor.properties!.finish,'oak');assert.equal(freeWindow.kind,'window');
 assert(!Object.hasOwn(freeDoor,'host'));assert(!Object.hasOwn(freeDoor.properties!,'stationM'));
 const bounds=[0,1,2].map(i=>{const v=freeDoor.geometry!.flatMap(p=>p.points.map(q=>q[i]));return [Math.min(...v),Math.max(...v)]});
 bounds.flat().forEach((v,i)=>near(v,[11.5,12.5,-4.035,-3.965,5,7.1][i]));
 assert.throws(()=>window('Wrong type',place,d),/window opening type/);
 assert.throws(()=>door('Invalid frame',{...place,frame:{...place.frame,y:place.frame.x}},d),/valid orthonormal/);
 const diagonal=wall('Diagonal',line(point(2,3,9),point(5,7,9)),level('Upper',4),level('Top',7),wt),located=wallPlane(diagonal,2,1);
 near(located.p[0],3.2);near(located.p[1],4.6);near(located.p[2],5);
 near(Number(cutOpenings(diagonal,[window('W',located,w)]).properties!.netVolumeM3),2.712);
});

test('explicit rectangular cuts have actual holes and no hidden matching or duplicated fill results',()=>{
 const host=wall('Bay',makeAxis(),base,top,wt);
 const placements=[door('D-01',wallPlane(host,1,0),d),window('W-01',wallPlane(host,3,.9),w),window('W-02',wallPlane(host,5,.9),w)];
 const before=JSON.stringify([host,placements]),resolved=cutOpenings(host,placements);
 near(Number(resolved.properties!.grossVolumeM3),3.6);near(Number(resolved.properties!.openingVolumeM3),.996);near(Number(resolved.properties!.netVolumeM3),2.604);
 assert.equal(JSON.stringify([host,placements]),before);assert.equal(resolved.kind,'wall');assert(!resolved.members);assert(!Object.hasOwn(resolved,'fills'));
 assert.deepEqual(resolved.cuts!.map(c=>c.mark),['D-01','W-01','W-02']);
 const front=resolved.geometry!.filter(p=>p.points.every(q=>Math.abs(q[1]-.1)<1e-9));
 const covers=(x:number,z:number)=>front.some(f=>x>Math.min(...f.points.map(q=>q[0]))&&x<Math.max(...f.points.map(q=>q[0]))&&z>Math.min(...f.points.map(q=>q[2]))&&z<Math.max(...f.points.map(q=>q[2])));
 assert(!covers(1,1));assert(!covers(3,1.5));assert(!covers(5,1.5));assert(covers(2,1.5));
 assert(resolved.geometry!.some(f=>f.points.every(q=>Math.abs(q[0]-2.4)<1e-9)&&new Set(f.points.map(q=>q[1])).size===2),'window reveal');
 const newWindow=window('W-01',wallPlane(host,3.2,1),w),changed=cutOpenings(host,[placements[0],newWindow,placements[2]]);
 assert.notDeepEqual(changed.geometry,resolved.geometry);assert.notDeepEqual(newWindow.geometry,placements[1].geometry);
 const short=wall('Short',makeAxis(5),base,top,wt);
 assert.throws(()=>cutOpenings(short,placements),/W-02.*outside wall/);
 assert.throws(()=>cutOpenings(host,[placements[0],placements[0]]),/duplicate opening mark/);
 assert.throws(()=>cutOpenings(host,[placements[1],window('W-03',wallPlane(host,3.1,.9),w)]),/W-03.*overlaps W-01/);
 assert.throws(()=>cutOpenings(host,[window('W-04',wallPlane(host,2,2.5),w)]),/W-04.*outside wall/);
 assert.throws(()=>cutOpenings(host,[window('Off axis',plane(point(2,.2,1),'XZ',1,1),w)]),/wall centre plane/);
 assert.throws(()=>cutOpenings(host,[window('Wrong normal',plane(point(2,0,1),'YZ',1,1),w)]),/wall centre plane/);
 assert.throws(()=>cutOpenings(resolved,placements),/original uncut wall/);
 const independent=window('Free',planeFromPoints(point(2,0,1),point(1,0,1),point(2,0,2),1,1),w);
 near(Number(cutOpenings(host,[independent]).properties!.netVolumeM3),3.312);
 const empty=cutOpenings(host,[opening('V-01',wallPlane(host,2,1),openingType('Empty','void',1,1))]);near(Number(empty.properties!.netVolumeM3),3.4);
 near(Number(cutOpenings(host,[]).properties!.netVolumeM3),3.6);
});

test('shared opening dimensions, relative station, local sill and schedule address independent values',()=>{
 const build=(length:number,width:number,sill:number)=>{
  const host=wall('Bay',makeAxis(length),base,top,wt),type=openingType('Window','window',width,1.2);
  const D01=door('D-01',wallPlane(host,1,0),d),W01=window('W-01',wallPlane(host,3,.9),type),W02=window('W-02',wallPlane(host,host.length-1,sill),type);
  const result=cutOpenings(host,[D01,W01,W02]);
  return {result,D01,W01,W02,schedule:buildingSchedule(result,'finishedBay',{'D-01':'D01','W-01':'W01','W-02':'W02'})}
 };
 const a=build(6,1.2,.9),b=build(6,1.4,.75),c=build(7,1.4,.75);
 assert.equal(b.W01.properties!.widthM,1.4);assert.equal(b.W02.properties!.widthM,1.4);
 assert.equal(b.W01.properties!.sillM,.9);assert.equal(b.W02.properties!.sillM,.75);
 assert.equal(c.W01.properties!.stationM,3);assert.equal(c.W02.properties!.stationM,6);
 assert.deepEqual(a.result.cuts!.map(c=>c.mark),c.result.cuts!.map(c=>c.mark));
 near(Number(c.schedule.properties!.grossVolumeM3),4.2);near(Number(c.schedule.properties!.openingVolumeM3),1.092);near(Number(c.schedule.properties!.netVolumeM3),3.108);
 const refs=dataReferences(Object.fromEntries(Object.entries({finishedBay:c.result,D01:c.D01,W01:c.W01,W02:c.W02}).map(([k,v])=>[k,dataValue(v)!])));
 assert.deepEqual(c.schedule.properties!.rowAddresses,['finishedBay','D01','W01','W02']);
 for(const address of c.schedule.properties!.rowAddresses as string[])assert(refs.resolve(address));
 assert.equal(refs.resolve('W02')!.value.properties!.mark,'W-02');
 assert.equal((c.schedule.properties!.rows as Record<string,unknown>[])[3].mark,'W-02');
 assert.throws(()=>buildingSchedule(c.result,'finishedBay',{'D-01':'D01'}),/each opening mark/);
});
test('inline known wall plane exposes literal paths and explicit dependencies without editing computed station',()=>{
 const source='export const W02=window("W-02",wallPlane(bay,bay.length-1,.9),windowType);';
 const args=definitions(source).get('W02')!.args;
 assert.equal(args[1].call!.command,'wallPlane');assert.equal(args[1].call!.args[0].ref,'bay');
 assert.throws(()=>editArgumentPath(source,'W02',[1,1],'3'),/not directly editable/);
 assert.match(editArgumentPath(source,'W02',[1,2],'0.75'),/wallPlane\(bay,bay.length-1,0.75\)/);
 const host=wall('Bay',makeAxis(),base,top,wt),W02=window('W-02',wallPlane(host,host.length-1,.9),w);
 const g=computeGraph(source,{values:{bay:host,windowType:w,W02},commands:architecturalCommands,display:[],groups:{}}).find(n=>n.name==='W02')!;
 assert(g.inputs[1].refs.some(r=>r.expression==='bay'));assert(g.inputs[1].partial);assert(g.inputs[2].refs.some(r=>r.expression==='windowType'));
});
