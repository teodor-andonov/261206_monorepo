import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistry, Engine, makeDocument, makeContainer, makeContent, encodeDocument, decodeDocument, ResourceStore, indexBlocks, newFromPreset, builtins } from '../src/index.js';
import { note, pages } from './fixtures/spatial.js';
import { toBase64, fromBase64, safeScriptJSON } from '../src/formats/resources.js';
import { formatFromName } from '../src/formats/index.js';
import { saveToHandle, writeEncoded, listFolder, createInFolder, readLocalFile, suggestedName, validFileName, cancelled } from '../src/files/local.js';

function handle(name,{fail,afterWrite}={}){
  const out={kind:"file",name,writes:0,aborts:0,opens:0,content:null,async createWritable(){
    out.opens++;if(fail==="permission")throw new DOMException("Permission denied","NotAllowedError");
    let temp;return {async write(blob){out.writes++;temp=await blob.text();if(afterWrite)await afterWrite();if(fail==="write")throw Error("write failed");},async close(){if(fail==="close")throw Error("close failed");out.content=temp;},async abort(){out.aborts++;}};
  },async getFile(){return new File([out.content||""],name);}};
  return out;
}
function directory(entries=[]){
  const map=new Map(entries);
  return {kind:"directory",name:"Workspace",map,async *entries(){yield* map;},async getFileHandle(name,{create=false}={}){
    if(map.has(name))return map.get(name);
    if(!create)throw new DOMException("not found","NotFoundError");
    const h=handle(name);map.set(name,h);return h;
  }};
}
test("plain asset-free JSON is source, not an envelope",async()=>{
  const registry=createRegistry(),engine=new Engine({registry,document:makeDocument()});
  const encoded=await encodeDocument(engine,registry,"json");
  assert.deepEqual(JSON.parse(encoded.text),engine.document);
  const decoded=await decodeDocument(encoded.text,createRegistry(),"json");
  assert.deepEqual(decoded.document,engine.document);assert.equal(decoded.resources.count,0);
});
test("image-bearing JSON isolates and deduplicates original bytes",async()=>{
  const {engine,registry}=note(),encoded=await encodeDocument(engine,registry,"json"),value=JSON.parse(encoded.text);
  assert.equal(value.format,"penbook-json");assert.equal(Object.keys(value.resourcePayloads).length,1);
  const id=engine.block("image").data.resourceId;
  assert.equal(value.resourcePayloads[id],toBase64(engine.readResource(id)));
  const decoded=await decodeDocument(encoded.text,createRegistry(),"json");
  assert.deepEqual(decoded.document,engine.document);assert.deepEqual(decoded.resources.read(id),engine.readResource(id));
});
test("malformed, missing, orphan and inconsistent resource payloads rejected",async()=>{
  const {engine,registry}=note(),encoded=await encodeDocument(engine,registry,"json");
  const id=engine.block("image").data.resourceId;
  const change=async fn=>{const v=JSON.parse(encoded.text);fn(v);return decodeDocument(JSON.stringify(v),createRegistry(),"json");};
  await assert.rejects(change(v=>delete v.resourcePayloads[id]),/missing binary payload/);
  await assert.rejects(change(v=>v.resourcePayloads.extra=""),/orphan payload/);
  await assert.rejects(change(v=>v.resourcePayloads[id]="!"+v.resourcePayloads[id].slice(1)),/invalid base64/);
  await assert.rejects(change(v=>v.document.resources[id].byteLength+=1),/length mismatch/);
  await assert.rejects(change(v=>v.document.root.children[1].id=v.document.root.children[0].id),/duplicate ID/);
  await assert.rejects(decodeDocument("{bad",createRegistry(),"json"));
  await assert.rejects(decodeDocument(JSON.stringify(engine.document),createRegistry(),"json"),/missing binary payload/);
});
test("base64 chunk boundaries, zero bytes and safe script source escaping",()=>{
  for(const n of [0,1,2,3,24575,24576,24577,100000]){
    const bytes=Uint8Array.from({length:n},(_,i)=>i%251);
    assert.deepEqual(fromBase64(toBase64(bytes),n),bytes);
  }
  assert.throws(()=>fromBase64("Zh==",1),/noncanonical/);
  const value={text:"</script><img src=x onerror=alert(1)>&\u2028\u2029"};
  const safe=safeScriptJSON(value);assert.ok(!safe.includes("<"));assert.deepEqual(JSON.parse(safe),value);
});
test("template resource dependencies survive JSON roundtrip even if no visual block uses them",async()=>{
  const {engine,registry}=note(),id=engine.block("image").data.resourceId;
  engine.transact("Template",tx=>{const root=JSON.parse(JSON.stringify(tx.draft.root));tx.draft.preset.templates.document=root;tx.remove("image");tx.remove("image-two");});
  const out=await encodeDocument(engine,registry,"json"),next=await decodeDocument(out.text,createRegistry(),"json");
  assert.equal(next.resources.count,1);assert.deepEqual(next.resources.read(id),engine.readResource(id));
  assert.equal(next.document.preset.templates.document.children.filter(b=>b.type==="image").length,2);
});
test("new content edits after encode remain dirty after save closes",async()=>{
  const {engine,registry}=note();
  engine.context("heading").commit("Edit",p=>{p.data.markdown="Written";});const written=engine.document;
  const h=handle("note.json",{afterWrite:()=>engine.context("heading").commit("Later edit",p=>{p.data.markdown="Later";})});
  await saveToHandle(engine,registry,h);
  assert.equal(engine.dirty,true);assert.equal(JSON.parse(h.content).document.root.children[0].data.markdown,"Written");
  engine.undo();assert.equal(engine.document,written);assert.equal(engine.dirty,false);
});
test("denied permission, write and close errors preserve original save state",async()=>{
  for(const fail of ["permission","write","close"]){
    const {engine,registry}=note();engine.context("heading").commit("Edit",p=>{p.data.markdown="Unsaved";});const before=engine.document;
    const h=handle("test.json",{fail});
    await assert.rejects(saveToHandle(engine,registry,h));
    assert.equal(engine.document,before);assert.equal(engine.dirty,true);
    assert.equal(h.content,null);assert.equal(h.aborts,fail==="permission"?0:1);
  }
});
test("encode errors precede opening writable stream",async()=>{
  const {engine,registry}=note(),h=handle("bad.txt");
  await assert.rejects(saveToHandle(engine,registry,h),/Unsupported file extension/);
  assert.equal(h.opens,0);
});
test("folder listing and creation use only granted directory entries; existing names protected",async()=>{
  const folder=directory([["a.json",handle("a.json")],["image.png",handle("image.png")],["sub",{kind:"directory"}]]);
  assert.deepEqual((await listFolder(folder)).map(x=>x.name),["a.json"]);
  const {engine,registry}=note(),encoded=await encodeDocument(engine,registry,"json");
  await assert.rejects(createInFolder(folder,"a.json",encoded),/already exists/);
  assert.equal(folder.map.get("a.json").writes,0);
  const h=await createInFolder(folder,"new.json",encoded);
  assert.equal(h.name,"new.json");assert.deepEqual((await readLocalFile(await h.getFile(),createRegistry())).document,engine.document);
  assert.deepEqual((await listFolder(folder)).map(x=>x.name),["a.json","new.json"]);
  assert.throws(()=>validFileName("../outside.json"),/invalid file name/);
});
test("file naming and picker cancellation classification",()=>{
  assert.equal(formatFromName("NOTE.HTML"),"html");assert.equal(formatFromName("x.htm"),"html");assert.equal(formatFromName("x.json"),"json");
  assert.equal(suggestedName("A/B: note","html"),"A_B_ note.html");assert.equal(suggestedName("note.json","html"),"note.html");
  assert.equal(cancelled(new DOMException("Cancel","AbortError")),true);
  assert.equal(cancelled(new DOMException("Denied","NotAllowedError")),false);
});
