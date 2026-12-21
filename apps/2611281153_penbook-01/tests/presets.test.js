import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, Engine, makeDocument, makeContainer, makeContent, indexBlocks, ResourceStore, builtins, standardPreset, instantiateTemplate, validateConfiguration, newFromPreset, addPage, PresetLibrary } from '../src/index.js';
import { normalizePreset, templateFromBlock, creationOptions } from '../src/presets/config.js';
import { insertionOptions } from '../src/ui/operations.js';
import { note, pages } from './fixtures/spatial.js';
function ids(prefix="new"){let n=0;return ()=>prefix+"-"+(++n);}
function builtin(id){return builtins().find(x=>x.id===id).config;}
function create(id,registry=createRegistry()){return new Engine({registry,...newFromPreset(builtin(id),registry,{idFactory:ids()}),idFactory:ids("edit")});}
function memory(){const map=new Map();return {map,getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};}

test("four immutable built-ins create expected independent compositions",()=>{
  const registry=createRegistry(),idFactory=ids();
  assert.deepEqual(builtins().map(x=>x.id),["standard","note","board","notebook"]);
  const docs=builtins().map(x=>newFromPreset(x.config,registry,{idFactory}).document);
  assert.equal(docs[0].root.children.length,0);
  assert.equal(docs[1].root.children[0].type,"text");
  assert.equal(docs[1].preset.mode,"content");
  assert.equal(docs[2].root.extent.x.mode,"unbounded");
  assert.equal(docs[2].preset.view,"canvas");
  assert.equal(docs[3].root.children[0].extent.y.value,800);
  assert.equal(docs[3].preset.view,"paged");
  assert.equal(new Set(docs.flatMap(d=>[d.id,...indexBlocks(d).keys()])).size,docs.reduce((n,d)=>n+1+indexBlocks(d).size,0));
  assert.ok(Object.isFrozen(builtin("notebook").templates.page));
});
test("normalize legacy view/mode snapshot and never alias configuration copies",()=>{
  const legacy={view:"canvas",mode:"composition"};
  const a=normalizePreset(legacy),b=normalizePreset(legacy);
  a.panels.tools=false;a.templates.document.layout.padding=99;
  assert.equal(b.panels.tools,true);assert.notEqual(b.templates.document.layout.padding,99);
  assert.deepEqual(legacy,{view:"canvas",mode:"composition"});
});
test("new documents and added pages clone subtrees, retain template, and undo atomically",()=>{
  const registry=createRegistry(),engine=create("notebook",registry),start=engine.document;
  const add=()=>engine.transact("Add page",tx=>addPage(tx,engine.document.preset,registry,insertionOptions(tx.draft.root,"container"),{idFactory:ids("page")}));
  const p1=add().value,p2=add().value;
  assert.notEqual(p1,p2);
  assert.notEqual(engine.block(p1).children[0].id,engine.block(p2).children[0].id);
  assert.deepEqual(engine.document.preset,start.preset);
  const original=engine.block(p2).children[0].data.markdown;
  engine.context(engine.block(p1).children[0].id).commit("Edit",p=>{p.data.markdown="First page edited";});
  assert.equal(engine.block(p2).children[0].data.markdown,original);
  assert.equal(engine.document.preset.templates.page.children[0].data.markdown,original);
  engine.undo();engine.undo();engine.undo();assert.equal(engine.document,start);
});
test("explicit document snapshot save participates in one history; active changes are independent",()=>{
  const registry=createRegistry(),engine=create("note",registry),before=engine.document;
  const active=normalizePreset(before.preset);active.view="canvas";active.panels.properties=false;
  assert.equal(engine.document,before);
  engine.transact("Save document preset",tx=>{tx.draft.preset=active;});
  assert.deepEqual(engine.document.root,before.root);assert.equal(engine.document.preset.view,"canvas");
  active.view="scroll";assert.equal(engine.document.preset.view,"canvas");
  engine.undo();assert.equal(engine.document,before);
});
test("app settings save/update/delete are explicit, separate and survive a fresh library",()=>{
  const registry=createRegistry(),storage=memory(),lib=new PresetLibrary(registry,storage),active=standardPreset();
  active.view="canvas";assert.equal(storage.map.size,0);
  const item=lib.save("My board",active);active.view="scroll";
  assert.equal(lib.get(item.id).config.view,"canvas");
  const reopened=new PresetLibrary(registry,storage);
  assert.equal(reopened.get(item.id).config.view,"canvas");
  assert.throws(()=>lib.save("Cannot replace built-in",active,"standard"),/cannot be overwritten/);
  const updated=lib.save("Updated",active,item.id);
  assert.equal(updated.config.view,"scroll");
  assert.equal(reopened.get(item.id).config.view,"canvas");
  lib.remove(item.id);assert.equal(new PresetLibrary(registry,storage).list().length,4);
});
test("storage failure leaves previous library intact; corrupt settings fall back to built-ins",()=>{
  const registry=createRegistry(),lib=new PresetLibrary(registry,{getItem:()=>null,setItem(){throw Error("quota");}});
  assert.throws(()=>lib.save("Test",standardPreset()),/quota/);assert.equal(lib.list().length,4);
  const broken=new PresetLibrary(registry,{getItem:()=>"{bad"});assert.equal(broken.list().length,4);assert.ok(broken.warning);
});
test("asset-bearing document templates copy original dependencies into new documents and cannot enter app settings",()=>{
  const {registry,engine}=note(),active=normalizePreset(engine.document.preset),image=engine.block("image"),id=image.data.resourceId;
  active.templates.document=templateFromBlock(engine.document.root);
  validateConfiguration(active,registry,engine);
  assert.throws(()=>new PresetLibrary(registry,memory()).save("Image template",active),/requires document resources/);
  const created=newFromPreset(active,registry,{sourceEngine:engine,idFactory:ids("copy")});
  assert.equal(created.resources.count,1);assert.deepEqual(created.resources.read(id),engine.readResource(id));
  assert.equal(created.document.root.children.filter(b=>b.type==="image").length,2);
  assert.ok(created.document.root.children.filter(b=>b.type==="image").every(b=>b.data.resourceId===id));
  assert.notEqual(created.document.root.id,engine.document.root.id);
  engine.transact("Save asset template",tx=>{tx.draft.preset=active;tx.remove("image");tx.remove("image-two");});
  const snapshot=engine.document;
  assert.throws(()=>engine.transact("Remove referenced asset",tx=>tx.removeResource(id)),/missing resource reference/);
  assert.equal(engine.document,snapshot);
});
test("template page validates fixed extents and resource references; malformed defaults roll back",()=>{
  const {engine,registry}=pages(),active=normalizePreset(engine.document.preset);
  active.templates.page=templateFromBlock(engine.block("page-1"));
  active.templates.page.extent.x={mode:"auto"};
  assert.throws(()=>validateConfiguration(active,registry,engine),/page requires fixed extents/);
  const before=engine.document;
  assert.throws(()=>engine.transact("Invalid defaults",tx=>{tx.draft.preset.defaults.content.text={properties:{fontSize:-1}};}),/font size/);
  assert.equal(engine.document,before);
});
test("internal template references remap without modifying template or original identities",()=>{
  const registry=createRegistry();
  registry.register("content",{id:"reference",defaultData:{target:null},validate(){},references({data}){return {blocks:data.target?[data.target]:[]};},remapReferences({data,properties},remap){return {data:{target:remap(data.target)},properties};}});
  const root=makeContainer({id:"source",placement:null,children:[makeContent(registry,"reference",{id:"a",data:{target:"b"}}),makeContent(registry,"text",{id:"b"})]});
  const clone=instantiateTemplate(root,registry,{idFactory:ids()});
  assert.equal(clone.children[0].data.target,clone.children[1].id);
  assert.equal(root.children[0].data.target,"b");
  root.children[0].data.target="external";
  assert.throws(()=>instantiateTemplate(root,registry,{idFactory:ids()}),/external block reference/);
});
test("creation defaults affect only newly inserted blocks",()=>{
  const registry=createRegistry(),engine=create("note",registry),before=engine.document,active=normalizePreset(before.preset);
  active.defaults.content.text={properties:{fontSize:32},size:{x:{mode:"fixed",value:200},y:{mode:"fit"}}};
  const options=creationOptions(insertionOptions(before.root,"text"),active,"text");
  const id=engine.transact("Add",tx=>tx.addContent(before.root.id,"text",options)).value;
  assert.equal(engine.block(id).properties.fontSize,32);assert.equal(engine.block(id).placement.size.x.value,200);
  assert.deepEqual(engine.document.root.children[0],before.root.children[0]);assert.deepEqual(engine.document.preset,before.preset);
});
