import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspaceLockInputs, resolveLockedPackage } from './lock-inputs.mjs';
const base = {lockfileVersion:3,packages:{
  '':{workspaces:['apps/*','packages/*']},
  'apps/a':{version:'1.0.0',dependencies:{foo:'1',shared:'*'},devDependencies:{vite:'1'}},
  'apps/b':{version:'1.0.0',dependencies:{foo:'2'}},
  'packages/shared':{version:'1.0.0',dependencies:{bar:'1'}},
  'node_modules/shared':{link:true,resolved:'packages/shared'},
  'node_modules/foo':{version:'1.0.0',integrity:'sha512-one',dependencies:{bar:'1'}},
  'apps/b/node_modules/foo':{version:'2.0.0',integrity:'sha512-two'},
  'node_modules/bar':{version:'1.0.0'},
  'node_modules/vite':{version:'1.0.0',optionalDependencies:{native:'1'},peerDependencies:{optionalPeer:'*'},peerDependenciesMeta:{optionalPeer:{optional:true}}},
}};
const a=lock=>workspaceLockInputs(lock,'apps/a'),b=lock=>workspaceLockInputs(lock,'apps/b');
test('isolated workspace version bump does not change unrelated fingerprint',()=>{
 const next=structuredClone(base);next.packages['apps/a'].version='1.1.0';
 assert.notDeepEqual(a(next),a(base));assert.deepEqual(b(next),b(base));
});
test('nested package version and dependency closure are respected',()=>{
 assert.equal(resolveLockedPackage(base.packages,'apps/b','foo'),'apps/b/node_modules/foo');
 const next=structuredClone(base);next.packages['node_modules/bar'].version='1.0.1';
 assert.notDeepEqual(a(next),a(base));assert.deepEqual(b(next),b(base));
 assert.deepEqual(a(base).workspaceSources,['packages/shared']);assert.deepEqual(b(base).workspaceSources,[]);
});
test('dev, optional and peer dependencies affect only consumers',()=>{
 const next=structuredClone(base);next.packages['node_modules/vite'].version='1.1.0';
 assert.notDeepEqual(a(next),a(base));assert.deepEqual(b(next),b(base));
 next.packages['node_modules/native']={version:'1.0.0'};
 assert.notDeepEqual(a(next),a(base));assert.deepEqual(b(next),b(base));
});
test('unknown or missing required dependency uses conservative fallback',()=>{
 const next=structuredClone(base);delete next.packages['node_modules/foo'];
 assert.equal(a(next).conservative,'unresolved dependency foo from apps/a');
 assert(!b(next).conservative);
});
test('static folder without workspace dependencies ignores unrelated packages',()=>{
 const next=structuredClone(base);next.packages['apps/a'].version='2.0.0';
 assert.deepEqual(workspaceLockInputs(next,'apps/static',{hasManifest:false}),workspaceLockInputs(base,'apps/static',{hasManifest:false}));
});
test('root dev dependencies remain shared inputs',()=>{
 const next=structuredClone(base);next.packages[''].devDependencies={vite:'1'};
 assert.notDeepEqual(a(next),a(base));assert.notDeepEqual(b(next),b(base));
});

import { mkdtempSync,mkdirSync,copyFileSync,writeFileSync,readFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
test('real build plan and receipt reuse after a single workspace version bump',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'monorepo-plan-'));
 const git=(...args)=>execFileSync('git',['-c','user.name=Fixture','-c','user.email=fixture@example.invalid',...args],{cwd:dir,stdio:'pipe',encoding:'utf8'});
 const ids=['2610010000_app-a','2610010001_app-b'];
 const projects=ids.map(folder=>({folder,type:'static'}));
 const lock={lockfileVersion:3,packages:{'':{workspaces:['apps/*']}}};
 try{
  mkdirSync(join(dir,'scripts'));for(const name of ['prepare-site.mjs','lock-inputs.mjs'])copyFileSync(new URL(name,import.meta.url),join(dir,'scripts',name));
  writeFileSync(join(dir,'package.json'),JSON.stringify({name:'fixture',private:true,workspaces:['apps/*']}));
  writeFileSync(join(dir,'.gitignore'),'.testlab-cache/\n');
  mkdirSync(join(dir,'.github/workflows'),{recursive:true});writeFileSync(join(dir,'.github/workflows/pages.yml'),'name: first\n');
  for(const [i,folder] of ids.entries()){const key='apps/'+folder;mkdirSync(join(dir,key),{recursive:true});writeFileSync(join(dir,key,'index.html'),'<p>fixture</p>');const pkg={name:'app-'+i,version:'1.0.0',private:true};writeFileSync(join(dir,key,'package.json'),JSON.stringify(pkg));lock.packages[key]=pkg}
  const lockPath=join(dir,'package-lock.json');writeFileSync(lockPath,JSON.stringify(lock));
  git('init','-q');git('add','.');git('commit','-qm','initial fixture');
  const {inputPlan,prepare,withBuildLock}=await import(pathToFileURL(join(dir,'scripts/prepare-site.mjs')).href);
  const first=await inputPlan(projects);await withBuildLock(()=>prepare(first));
  const receipt=folder=>JSON.parse(readFileSync(join(dir,'.testlab-cache',folder,'receipt.json'),'utf8'));
  const oldB=receipt(ids[1]);
  const key='apps/'+ids[0];lock.packages[key]={...lock.packages[key],version:'1.1.0'};
  writeFileSync(join(dir,key,'package.json'),JSON.stringify(lock.packages[key]));writeFileSync(lockPath,JSON.stringify(lock));
  git('add','.');git('commit','-qm','bump only app a');
  const second=await inputPlan(projects);
  assert.notEqual(second.records[0].fingerprint,first.records[0].fingerprint);
  assert.equal(second.records[1].fingerprint,first.records[1].fingerprint);
  await withBuildLock(()=>prepare(second));
  assert.equal(receipt(ids[0]).commit,second.head);assert.deepEqual(receipt(ids[1]),oldB);
  writeFileSync(join(dir,'.github/workflows/pages.yml'),'name: deployment only\n');git('add','.');git('commit','-qm','change deployment configuration');
  const third=await inputPlan(projects);assert.deepEqual(third.records.map(r=>r.fingerprint),second.records.map(r=>r.fingerprint));
 }finally{rmSync(dir,{recursive:true,force:true})}
});
