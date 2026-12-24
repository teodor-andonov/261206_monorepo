import assert from 'node:assert/strict';
import {test} from 'node:test';
import {synthetic,refreshed,r} from './rhino-fixture.mjs';
import {decode3dm} from '../portable-project/rhino-codec.ts';
import {reference3dm,setRhinoAssets} from '../portable-project/rhino-reference.ts';
import {validateProject,sameFiles,syncDirection} from '../src/project-folder.ts';
test('Rhino asset bytes, metre conversion, metadata, GUID based refresh',()=>{
 const f=synthetic(),path='assets/fixture.3dm',original=f.bytes.slice();
 const asset=decode3dm(r,path,f.bytes),p=asset.objects[f.point];
 assert.deepEqual(p.geometry[0].points,[[1,2,3]]);assert.equal(p.properties.name,'Fixture point');
 assert.equal(p.properties.layer,'Synthetic layer');assert.equal(p.properties.material,'Synthetic material');assert.equal((p.properties.userText as any).role,'Fixture point');assert.equal((p.properties.groups as any[])[0].name,'Synthetic group');
 assert.equal(asset.objects[f.poly].geometry[0].points.length,3);assert.equal(asset.objects[f.curve].geometry[0].points.length,129);
 assert.equal(asset.objects[f.face].geometry[0].type,'quad');assert(asset.objects[f.box].geometry.length);
 setRhinoAssets({[path]:asset});const v=reference3dm(path,[f.point,f.poly]);assert.equal(v.members![0].id,f.point);
 const changed=decode3dm(r,path,refreshed(f));setRhinoAssets({[path]:changed});const refreshedResult=reference3dm(path,[f.point,f.poly]);assert.deepEqual(refreshedResult.members![0].geometry[0].points,[[5,2,3]]);assert.equal(refreshedResult.members![1].kind,'rhino-missing');
 assert.deepEqual(original,f.bytes);assert.throws(()=>reference3dm('assets/missing.3dm',[]),/Missing/);
 const wrong=new r.File3dm();wrong.settings().modelUnitSystem=r.UnitSystem.None;assert.throws(()=>decode3dm(r,path,wrong.toByteArray()),/units/);wrong.delete();
 const files={'project.ts':'export const x=1',[path]:f.bytes},copy=validateProject({'project.ts':'export const x=1',[path]:f.bytes.slice()});
 assert(sameFiles(files,copy));assert.equal(syncDirection(files,{...copy,[path]:refreshed(f)},{app:files,disk:copy}),'pull');assert.throws(()=>validateProject({'project.ts':'x','../fixture.3dm':f.bytes}));
});

import {importPayload,importedCurve,importedMesh,importedPoint} from '../portable-project/rhino-reference.ts';
import {evaluateCurve,type CurveDefinition} from '../portable-project/core.ts';
test('explicit imported native definitions match original geometry independently; unsupported stays reference',()=>{
 const f=synthetic(),asset=decode3dm(r,'assets/fixture.3dm',f.bytes),d=r.File3dm.fromByteArray(f.bytes);
 const pointData=importPayload(asset.objects[f.point]),p=importedPoint(...pointData.args as [number,number,number,Record<string,unknown>]);assert.deepEqual(p.p,[1,2,3]);assert.equal(p.properties.rhino.guid,f.point);
 for(const [id,index] of [[f.poly,1],[f.curve,2]] as const){const converted=importPayload(asset.objects[id]),curve=importedCurve(...converted.args as [CurveDefinition,Record<string,unknown>]),native=d.objects().get(index).geometry();const [a,b]=native.domain;for(const t of [0,.25,.5,.75,1]){const expected=native.pointAt(a+(b-a)*t).map((x:number)=>x/1000);const actual=evaluateCurve(curve.definition!,t);assert(Math.hypot(...actual.map((x,i)=>x-expected[i]))<1e-8)}}
 const mesh=importPayload(asset.objects[f.face]);assert.equal(mesh.command,'importedMesh');assert.equal(importedMesh(...mesh.args as Parameters<typeof importedMesh>).geometry!.length,1);
 assert.throws(()=>importPayload(asset.objects[f.box]),/Unsupported/);assert.throws(()=>importPayload(asset.objects[f.box],true),/Unsupported/);
 assert.throws(()=>importedCurve({type:'line',start:[0,0,0],end:[0,0,0]},{}));assert.throws(()=>importedMesh([{type:'triangle',points:[[0,0,0],[1,0,0],[2,0,0]]}],{}));
 d.delete();
 const arcDoc=new r.File3dm();arcDoc.settings().modelUnitSystem=r.UnitSystem.Millimeters;const arcId=arcDoc.objects().addArc(new r.Arc([0,0,0],2000,Math.PI/2),new r.ObjectAttributes());const arcAsset=decode3dm(r,'assets/arc.3dm',arcDoc.toByteArray()),arc=importPayload(arcAsset.objects[arcId]);const c=importedCurve(...arc.args as [CurveDefinition,Record<string,unknown>]);assert.equal(c.definition!.type,'arc');const mid=evaluateCurve(c.definition!,.5);assert(Math.hypot(mid[0]-Math.SQRT2,mid[1]-Math.SQRT2,mid[2])<1e-8);arcDoc.delete();
});
