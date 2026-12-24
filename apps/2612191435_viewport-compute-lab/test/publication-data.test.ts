import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {evaluate,type Files} from '../src/portable-eval.ts';
import {geometryJson,publishData,scheduleCsv,revision,type PublicationRequest} from '../portable-project/publish-data.ts';
const root=new URL('../portable-project/',import.meta.url);
const files=Object.fromEntries(readdirSync(root).filter(n=>n.endsWith('.ts')).map(n=>[n,readFileSync(new URL(n,root),'utf8')])) as Files;
const fixture={...files,'project.ts':files['project.ts']+'\nexport const aliasPoint=P1;\nexport const independentPoint=point(-15,-2,.35);\nexport const opaquePoint=point(Math.min(1,2),0,0);\nexport const specialTable={kind:"table",properties:{rows:[{id:"row,1",text:"quote \\" and newline\\nline",zero:0,yes:false},{id:"two",text:"",zero:2,yes:true}]}};\n'};
test('named exact occurrence and partial provenance, independent coincident object and aliases, CSV escaping',async()=>{
 const model=evaluate(fixture),request:PublicationRequest={name:'study',occurrences:[{binding:'panels',path:['left/middle']},{binding:'movedCurves',path:['0']},{binding:'P1',path:[]},{binding:'opaquePoint',path:[]},{binding:'independentPoint',path:[]}],tables:['specialTable','baySchedule']};
 const json=await geometryJson(model,fixture,request);assert.equal(json.objects.length,5);
 const find=(n:string)=>{const found=json.objects.find(o=>o.address.binding===n);assert(found&&'properties' in found);return found};
 assert.equal(find('panels').properties?.depthMm,model.values.panels.members![0].properties.depthMm);assert.deepEqual(find('movedCurves').address.path,['0']);
 assert(find('P1').sharedPrimitiveOccurrences?.some(a=>a.binding==='aliasPoint'));assert(!find('P1').sharedPrimitiveOccurrences?.some(a=>a.binding==='independentPoint'));assert(find('opaquePoint').partial);
 assert(json.sourceDependencies.some((d:any)=>d.binding==='cells'));assert.equal(json.tables.find(t=>t.name==='baySchedule')!.rowAddresses?.[0].expression,'finishedBay');
 const csv=scheduleCsv(model,'specialTable');assert.match(csv,/"row,1","row,1","quote "" and newline\nline",0,false/);
 const artifacts=await publishData(model,fixture,request);assert.deepEqual(artifacts.map(a=>a.name),['study.json','study-specialTable.csv','study-baySchedule.csv']);
 assert.notEqual((await revision(fixture)).sha256,(await revision(files)).sha256);
});
