import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as cad from '@classcad/smlibwasm';
import {r} from './rhino-fixture.mjs';
import {decode3dm} from '../portable-project/rhino-codec.ts';
import {export3dm,type ExportRequest} from '../portable-project/rhino-export.ts';
import {reference3dm,setRhinoAssets,importPayload,importedCurve} from '../portable-project/rhino-reference.ts';
import {importNativeStudy,weightedCurve,weightedSurface} from '../portable-project/smlib-qualification.ts';
import {definedCurve,type Value} from '../portable-project/core.ts';
const tol=1e-8,near=(a:number[],b:number[],eps=tol)=>assert.ok(Math.hypot(...a.map((x,i)=>x-b[i]))<eps,JSON.stringify({a,b}));
const fixture=new URL('../../2612191453_archbook-direction-03/tests/fixtures/canopy.3dm',import.meta.url);
test('qualified native NURBS round-trip using pinned 8.35.0 codec in m/mm; conservatively restrict trims',()=>{
 const values:Record<string,Value>={line:definedCurve({type:'line',start:[0,0,0],end:[2,0,0]}),arc:definedCurve({type:'arc',origin:[0,0,0],x:[1,0,0],y:[0,1,0],radius:1,start:0,sweep:Math.PI/2}),curve:weightedCurve(),surface:weightedSurface()};
 const trimmed=decode3dm(r,'assets/canopy.3dm',readFileSync(fixture));const member=Object.values(trimmed.objects).find(o=>o.properties.nativeType==='Brep')!;
 assert.ok(member);assert.equal(member.nativeStudy,undefined);assert.match(String(member.properties.nativeStudyStatus),/trims not exposed/);
 assert.throws(()=>importNativeStudy(member),/preserve original/);
 values.canopy=member;
 for(const units of ['meters','millimeters'] as const){
  const scale=units==='meters'?1:1000;
  const request:ExportRequest={occurrences:Object.keys(values).map(binding=>({binding,path:[]})),units,fidelity:'native-only'};
  const out=export3dm(r,values,request);
  const outRows=Object.fromEntries(out.report.objects.map(x=>[x.address.binding,x]));
  assert.equal(outRows.canopy.quality,'rejected');
  for(const key of ['line','arc','curve','surface'])assert.equal(outRows[key].quality,'native-exact',outRows[key].detail);
  const doc=r.File3dm.fromByteArray(out.bytes);
  try{
   assert.equal(doc.objects().count,4);
   const decoded=decode3dm(r,'assets/result.3dm',out.bytes);
   for(const key of ['line','arc','curve','surface']){
    const row=outRows[key],obj=decoded.objects[row.guid!];assert.equal(obj.properties.layer,row.layer);assert.equal(obj.properties.name,row.name);
    assert.equal((obj.properties.userText as Record<string,string>)['Lab::logicalId'],row.logicalId);
   }
   const get=(key:string)=>{for(let i=0;i<doc.objects().count;i++){const o=doc.objects().get(i);if(o.attributes().id===outRows[key].guid)return o.geometry()}throw Error('missing '+key)};
   const c=get('curve'),s=get('surface');assert.ok(c instanceof r.NurbsCurve);assert.ok(s instanceof r.NurbsSurface);
   const curve=c as any,surface=s as any;
   assert.equal(curve.isRational,true);assert.equal(surface.isRational,true);
   assert.deepEqual(curve.domain,[2,5]);assert.deepEqual(surface.domain(0),[2,5]);assert.deepEqual(surface.domain(1),[-1,3]);
   near(curve.pointAt(3.5).map((v:number)=>v/scale),[Math.SQRT1_2,Math.SQRT1_2,0]);
   for(const t of [0,.2,.5,.8,1])assert.ok(Math.abs(Math.hypot(...curve.pointAt(2+3*t))/scale-1)<tol);
   cad.scope(()=>{
    const study=weightedSurface().nativeStudy;assert.equal(study.type,'nurbs-surface');if(study.type!=='nurbs-surface')throw Error('wrong type');
    const native=cad.Shell.fromNurbs({...study,points:study.points.map(row=>row.map(p=>p.map(x=>x*1000) as [number,number,number]))}).faces()[0];
    for(const u of [0,.3,.5,1])for(const v of [0,.5,.8,1])near(surface.pointAt(2+3*u,-1+4*v).map((x:number)=>x/scale),native.positionAt(u,v).toArray().map(x=>x/1000));
    const du=surface.pointAt(3.50001,1).map((x:number,i:number)=>x-surface.pointAt(3.49999,1)[i]),dv=surface.pointAt(3.5,1.00001).map((x:number,i:number)=>x-surface.pointAt(3.5,.99999)[i]);
    const n=[du[1]*dv[2]-du[2]*dv[1],du[2]*dv[0]-du[0]*dv[2],du[0]*dv[1]-du[1]*dv[0]];assert.ok(n.reduce((sum,x,i)=>sum+x*native.normalAt(native.positionAt(.5,.5)).toArray()[i],0)>0);
   });
   const curveRef=decoded.objects[outRows.curve.guid!],surfRef=decoded.objects[outRows.surface.guid!];
   assert.deepEqual(curveRef.nativeStudy?.weights,[1,Math.SQRT1_2,1]);assert.equal(surfRef.nativeStudy?.type,'nurbs-surface');assert.deepEqual(surfRef.nativeStudy?.weights,[[1,1.3],[.8,1.1],[1,1.2]]);assert.deepEqual(surfRef.nativeStudy?.knots,[[2,2,2,5,5,5],[-1,-1,3,3]]);
   assert.equal((curveRef.properties.userText as Record<string,string>).role,'weighted curve');
   const copied=importNativeStudy(surfRef);assert.ok(Math.abs(Number(copied.properties?.area)-Number(values.surface.properties?.area))<1e-8);
   const before=JSON.stringify(copied);
   const updated=new r.File3dm();updated.settings().modelUnitSystem=doc.settings().modelUnitSystem;
   for(let i=doc.objects().count-1;i>=0;i--){const obj=doc.objects().get(i),attrs=obj.attributes(),geom=obj.geometry();if(attrs.id===outRows.curve.guid)continue;if(attrs.id===outRows.surface.guid){attrs.name='Renamed surface';assert.equal(updated.objects().addSurface(geom as any,attrs),attrs.id)}else{assert.equal(updated.objects().addCurve(geom as any,attrs),attrs.id)}}
   const refreshed=decode3dm(r,'assets/result.3dm',updated.toByteArray());updated.delete();setRhinoAssets({'assets/result.3dm':refreshed});
   const refs=reference3dm('assets/result.3dm',[outRows.surface.guid!,outRows.curve.guid!]);assert.equal(refs.members?.[0].properties.name,'Renamed surface');assert.equal(refs.members?.[1].kind,'rhino-missing');assert.equal(JSON.stringify(copied),before);
   c.delete();s.delete();
  }finally{doc.delete()}
 }
});
