import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {evaluate,type Files} from '../src/portable-eval.ts';
const root=new URL('../portable-project/',import.meta.url);
const files=Object.fromEntries(['runtime.ts','recipes.ts','commands.ts','project.ts','run.ts','package.json','README.md'].map(n=>[n,readFileSync(new URL(n,root),'utf8')])) as Files;
test('ordinary module evaluates the same way outside the Lab and in its evaluator',()=>{
 const directory=mkdtempSync(join(tmpdir(),'compute-project-'));
 try{cpSync(root,directory,{recursive:true});const child=spawnSync(process.execPath,['run.ts'],{cwd:directory,encoding:'utf8'});assert.equal(child.status,0,child.stderr);
 const external=JSON.parse(child.stdout),internal=evaluate(files).values;assert.deepEqual(external,JSON.parse(JSON.stringify(internal)));
 assert.deepEqual(internal.panels.members!.map(m=>[m.id,m.properties.depthMm]),[['left/middle',200],['middle/right',200]]);
 assert.equal(internal.upper.kind,'curve');assert.equal(internal.lower.kind,'curve');assert.equal(internal.skin.kind,'surface');
 assert.equal(internal.analysis.properties!.totalDepthMm,400);
 }finally{rmSync(directory,{recursive:true,force:true})}
});
test('recipe and descriptors are independent and project code can add functions',()=>{
 const edited={...files,'project.ts':files['project.ts'].replace('...panelCommands','').replace('makePanels(cells,200,{})','makePanels(cells,200,{"middle/right":350})')+'\nfunction double(n:number){return n*2}\nexport const extra=point(double(2),0,0);'};
 const r=evaluate(edited);assert(!r.commands.some(c=>c.name==='makePanels'));assert.deepEqual(r.values.panels.members!.map(m=>m.properties.depthMm),[200,350]);assert.equal(r.values.analysis.properties!.totalDepthMm,550);assert.equal(r.values.extra.properties!.x,4);
});


import {definitions,editArgument,appendCommand} from '../src/portable-source.ts';
test('every declared command has an executable spatial example; no hardcoded operation table',()=>{
 const model=evaluate(files),defs=[...definitions(files['project.ts']).values()];
 for(const c of model.commands){const example=defs.find(d=>d.command===c.name);assert(example,c.name);assert(model.values[example!.name],c.name)}
 assert(model.values.assembly.members!.some(m=>m.kind==='fin'&&m.geometry.length));
 assert(model.values.assembly.members!.some(m=>m.kind==='mullion'));
 assert(model.values.assembly.members!.some(m=>m.kind==='transom'));
 assert(model.values.assembly.members!.some(m=>m.kind==='cap'));
 const moved=evaluate({...files,'project.ts':editArgument(files['project.ts'],'B',2,'1.5')});
 assert.notDeepEqual(moved.values.panels.members![1].geometry,model.values.panels.members![1].geometry);
 assert.notDeepEqual(moved.values.analysis.properties!.rows,model.values.analysis.properties!.rows);
});
test('every command can append a fresh invocation with example inputs',()=>{
 const model=evaluate(files),defs=[...definitions(files['project.ts']).values()];
 for(const c of model.commands){
  const d=defs.find(d=>d.command===c.name)!;
  const code=appendCommand(files['project.ts'],'testCommand',c.name,d.args.map(a=>a.text));
  assert(evaluate({...files,'project.ts':code}).values.testCommand,c.name)
 }
});

test('named camera and computed view colors stay independent of generated geometry',()=>{
 const a=evaluate(files),b=evaluate({...files,'project.ts':editArgument(files['project.ts'],'frontCamera',0,'"axon"')});
 assert.deepEqual(a.values.panels,b.values.panels);
 for(const name of ['depthView','facadeAnalysis']){
  assert.equal((a.values[name].properties!.camera as any).properties.preset,'front');
  assert.equal((b.values[name].properties!.camera as any).properties.preset,'axon');
 }
 const changed=evaluate({...files,'project.ts':editArgument(files['project.ts'],'analysis',1,'100')});
 assert.deepEqual(changed.values.panels,a.values.panels);
 assert.notDeepEqual(changed.values.depthView.properties!.colors,a.values.depthView.properties!.colors);
});
