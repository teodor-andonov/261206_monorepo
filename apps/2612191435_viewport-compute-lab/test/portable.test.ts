import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {evaluate,type Files} from '../src/portable-eval.ts';
const root=new URL('../portable-project/',import.meta.url);
const files=Object.fromEntries(['runtime.ts','recipes.ts','project.ts','run.ts','package.json','README.md'].map(n=>[n,readFileSync(new URL(n,root),'utf8')])) as Files;
test('ordinary module evaluates the same way outside the Lab and in its evaluator',()=>{
 const directory=mkdtempSync(join(tmpdir(),'compute-project-'));
 try{cpSync(root,directory,{recursive:true});const child=spawnSync(process.execPath,['run.ts'],{cwd:directory,encoding:'utf8'});assert.equal(child.status,0,child.stderr);
 const external=JSON.parse(child.stdout),internal=evaluate(files).values;assert.deepEqual(external,internal);
 assert.deepEqual(internal.panels.members!.map(m=>[m.id,m.properties.depthMm]),[['left/middle',200],['middle/right',200]]);
 assert.equal(internal.upper.kind,'curve');assert.equal(internal.lower.kind,'curve');assert.equal(internal.skin.kind,'surface');
 assert.equal(internal.analysis.properties!.totalDepthMm,400);
 }finally{rmSync(directory,{recursive:true,force:true})}
});
test('recipe and descriptors are independent and project code can add functions',()=>{
 const edited={...files,'project.ts':files['project.ts'].replace('...panelCommands','').replace('makePanels(cells,200,{})','makePanels(cells,200,{"middle/right":350})')+'\nfunction double(n:number){return n*2}\nexport const extra=point(double(2),0,0);'};
 const r=evaluate(edited);assert(!r.commands.some(c=>c.name==='makePanels'));assert.deepEqual(r.values.panels.members!.map(m=>m.properties.depthMm),[200,350]);assert.equal(r.values.analysis.properties!.totalDepthMm,550);assert.equal(r.values.extra.properties!.x,4);
});

