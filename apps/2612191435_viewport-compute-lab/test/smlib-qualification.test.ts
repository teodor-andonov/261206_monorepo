import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {evaluate,type ProjectFiles} from '../src/portable-eval.ts';
import {declaredEngine,SMLIB_VERSION,SMLIB_PACKAGE} from '../src/smlib-host.ts';
const root=new URL('../portable-project/',import.meta.url);
const read=(name:string)=>readFileSync(new URL(name,root),'utf8');
export function qualificationFiles():ProjectFiles{return {'project.ts':read('smlib-demo.ts'),'core.ts':read('core.ts'),'native-geometry.ts':read('native-geometry.ts'),'smlib-qualification.ts':read('smlib-qualification.ts'),'qualification-canopy.ts':read('qualification-canopy.ts'),'package.json':JSON.stringify({type:'module',dependencies:{[SMLIB_PACKAGE]:SMLIB_VERSION}})}}
test('declared SMLib stays inside the evaluator and produces plain values',async()=>{
 const files=qualificationFiles();
 await assert.rejects(declaredEngine(files,async()=>{throw Error('test unavailable')}),/SMLib startup failed/);
 assert.throws(()=>evaluate(files),/engine unavailable/);
 const cad=await declaredEngine(files);
 assert.ok(cad);
 const before=cad.memoryUsage().handles;
 const result=evaluate(files,undefined,{},false,cad);
 assert.equal(result.values.rail.properties?.units,'m');
 assert.ok(Math.abs(Number(result.values.rail.properties?.length)-6)<1e-9);
 assert.ok(Math.abs(Number(result.values.sheet.properties?.area)-24)<1e-9);
 assert.equal(cad.memoryUsage().handles,before);
 assert.deepEqual(structuredClone(result),result);
 const next={...files,'project.ts':String(files['project.ts']).replace('nativeFace(6,4)','nativeFace(6,5)')};
 assert.ok(Math.abs(Number(evaluate(next,undefined,{},true,cad).values.sheet.properties?.area)-30)<1e-9);
 assert.throws(()=>evaluate({...files,'package.json':'{}'},undefined,{},false,cad),/Declare the pinned/);
 assert.throws(()=>evaluate({...files,'project.ts':"import 'some-package';"}),/relative local/);
 assert.equal(await declaredEngine({'project.ts':'export const n=1;'}),undefined);
 await assert.rejects(declaredEngine({...files,'package.json':JSON.stringify({dependencies:{[SMLIB_PACKAGE]:'latest'}})}),/Unsupported SMLib version/);
});
