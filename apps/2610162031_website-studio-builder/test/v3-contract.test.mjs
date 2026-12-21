import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,mkdir,cp,writeFile,rm,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {validate} from '../src/model.mjs';
import {createProjectHistory} from '../src/project-history.mjs';
import {inspectProject} from '../src/diagnostics.mjs';
import {findUses,fieldUses} from '../src/dependencies.mjs';
import {migratePublication} from '../src/visibility.mjs';
import {collectPages,renderBlocks,resolvePreviewRoute,renderPagePreview} from '../src/render.mjs';
import {publicAssetInventory} from '../src/public-assets.mjs';
const root=path.resolve('.'),canonical=JSON.parse(await readFile(path.join(root,'content/site.json'),'utf8'));
const copy=()=>structuredClone(canonical);
test('V3 typed fields reject wrong values with precise diagnostics and allow optional empties',()=>{
 for(const [key,value] of [['year','2026'],['featured','false'],['tags',42],['cover','unknown']]){
  const d=copy();d.collections[0].records[0][key]=value;
  const report=inspectProject(d);assert.equal(report.valid,false);
  assert.ok(report.diagnostics.some(x=>x.code==='field-value'&&x.path.endsWith('/'+key)));
 }
 const d=copy();d.collections[0].records[0].year='';validate(d);
});
test('V3 schema protects structural/reserved keys, duplicate keys, types and select options',()=>{
 for(const change of [c=>c.fields.push({...c.fields[0]}),c=>c.fields[0].type='script',c=>c.fields=c.fields.filter(f=>f.key!=='slug'),c=>c.fields[0].key='publicationStatus',c=>c.fields.find(f=>f.type==='select').options='Draft,Draft']){
  const d=copy();change(d.collections[0]);assert.throws(()=>validate(d));
 }
 const d=copy();d.collections[0].fields={};assert.equal(inspectProject(d).valid,false);
 const malformed=copy();malformed.collections[0].records.push(null);assert.throws(()=>validate(malformed),{status:400});
});
test('V3 route diagnostics identify the conflicting Page and exact property',()=>{
 const d=copy();d.pages[1].slug='/';const report=inspectProject(d);
 assert.deepEqual(report.diagnostics[0],{severity:'error',code:'route-conflict',scope:'page:'+d.pages[1].id,path:'pages/'+d.pages[1].id+'/slug',message:'Duplicate route: /'});
});
test('V3 bounded history includes metadata, layout and schema; invalid edits never enter history',()=>{
 const d=copy(),history=createProjectHistory(d,validate,{limit:2});
 const a=history.current();a.site.name='First';history.accept(a);
 const bad=history.current();bad.pages[1].slug='/';assert.throws(()=>history.accept(bad));assert.equal(history.current().pages[1].slug,d.pages[1].slug);
 const b=history.current();b.pages[0].composition.padding='x0';history.accept(b);
 const c=history.current();c.collections[0].fields.push({key:'location',label:'Location',type:'text',options:''});history.accept(c);
 assert.equal(history.undo().collections[0].fields.some(f=>f.key==='location'),false);
 assert.equal(history.undo().pages[0].composition.padding,d.pages[0].composition.padding);
 assert.equal(history.undo(),null);assert.equal(history.redo().pages[0].composition.padding,'x0');
 const branch=history.current();branch.site.name='Branch';history.accept(branch);assert.equal(history.canRedo(),false);
 history.reset(d);assert.equal(history.canUndo(),false);
});
test('V3 visibility migration is pure, preserves routes, and decouples Concept from publication',()=>{
 const d=copy();for(const p of d.pages)delete p.publicationStatus;for(const c of d.collections)for(const r of c.records)delete r.publicationStatus;
 const before=JSON.stringify(d),migrated=migratePublication(d);assert.equal(JSON.stringify(d),before);
 assert.deepEqual(collectPages(d).map(p=>p.route),collectPages(migrated).map(p=>p.route));
 const r=migrated.collections[0].records[0];r.status='Concept';r.publicationStatus='Published';validate(migrated);
 assert.ok(collectPages(migrated).some(p=>p.route.endsWith('/'+r.slug+'/')));
 r.status='Complete';r.publicationStatus='Draft';assert.ok(!collectPages(migrated).some(p=>p.route.endsWith('/'+r.slug+'/')));
 const work=collectPages(migrated).find(p=>p.route==='/work/').html;assert.ok(!work.includes('href="/work/'+r.slug+'/"'));
});
test('V3 neutral Boxes and semantic headings use one renderer without touching existing geometry',()=>{
 const d=copy(),box=d.pages[0].composition;box.padding='x0';box.appearance={border:false};validate(d);
 assert.match(renderBlocks([box],d.pages[0],d),/pad-x0.*no-outline/);
 assert.match(renderBlocks([{id:'h',type:'text',style:'body',headingLevel:3,text:'Heading'}],null,d),/^<h3 /);
 const page=d.pages[0];page.composition.children[0].children[0].children[0].text='{{title}}';
 assert.ok(renderPagePreview(d,page.blocks,null,{pageId:page.id}).includes(page.title));
});
test('V3 preview context resolves collection-local IDs correctly and rejects ambiguous copied context',()=>{
 const d=copy(),project=d.collections[0].records[0],post=d.collections[1].records[0];post.id=project.id;
 assert.equal(resolvePreviewRoute(d,[],post),d.collections[1].base+'/'+post.slug+'/');
 assert.throws(()=>resolvePreviewRoute(d,[],structuredClone(post)),/Ambiguous/);
 assert.doesNotThrow(()=>renderPagePreview(d,[],structuredClone(post),{route:d.collections[1].base+'/'+post.slug+'/'}));
});
test('V3 usage scan covers references, query templates, template ownership and bound properties',()=>{
 const d=copy();assert.ok(findUses(d,'template','record-project-layout').some(x=>x.kind==='record'));
 assert.ok(findUses(d,'component','project-tile').some(x=>x.kind==='page'));
 assert.ok(findUses(d,'style','index-root').some(x=>x.kind==='page'));
 assert.ok(fieldUses(d,'projects','title').length>0);
});
test('V3 public media inventory excludes draft-only, unused and arbitrary files; includes resolved galleries',async()=>{
 const temp=await mkdtemp(path.join(tmpdir(),'ta-v3-media-'));
 try{
  await mkdir(path.join(temp,'content'));await cp(path.join(root,'assets'),path.join(temp,'assets'),{recursive:true});
  const d=copy();d.assets.push({id:'private',name:'Draft only',src:'/assets/placeholder/private.svg',alt:'',caption:'',tags:[],properties:{}});
  await writeFile(path.join(temp,'assets/placeholder/private.svg'),'<svg xmlns="http://www.w3.org/2000/svg"/>');
  await writeFile(path.join(temp,'assets/private.txt'),'must never ship');
  const draft=d.pages.find(p=>p.id==='studio');draft.composition.children.push({id:'private-item',type:'image',source:'private',area:{x1:1,y1:1,x2:2,y2:2}});
  const inventory=publicAssetInventory(d,collectPages(d));assert.ok(inventory.some(a=>a.id==='house'));assert.ok(!inventory.some(a=>a.id==='private'));
  await writeFile(path.join(temp,'content/site.json'),JSON.stringify(d));
  const build=spawnSync(process.execPath,['src/build.mjs'],{cwd:root,env:{...process.env,TA_DATA_ROOT:temp,TA_OUTPUT_DIR:path.join(temp,'public'),TA_BASE_PATH:'/',TA_PUBLIC_ORIGIN:''},encoding:'utf8'});
  assert.equal(build.status,0,build.stderr);assert.ok(!(await readdir(path.join(temp,'public/assets'))).includes('private.txt'));
  assert.ok(!(await readdir(path.join(temp,'public/assets/placeholder'))).includes('private.svg'));
  assert.match(await readFile(path.join(temp,'assets/private.txt'),'utf8'),/must never ship/);
 }finally{await rm(temp,{recursive:true,force:true})}
});
test('V3 check CLI is read-only and emits machine-readable route and usage inventories',()=>{
 const result=spawnSync(process.execPath,['scripts/check-project.mjs','--json'],{cwd:root,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);const report=JSON.parse(result.stdout);assert.equal(report.valid,true);assert.equal(report.routes.length,10);assert.ok(report.usages.length>0);
});
