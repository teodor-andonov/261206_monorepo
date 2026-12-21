import { createRegistry, Engine, ResourceStore, makeDocument, makeContainer, Renderer, encodeDocument, decodeDocument, indexBlocks, convertLayout, changeExtent } from '../src/index.js';
import { writeEncoded, readLocalFile } from '../src/files/local.js';
import { DEMOS, fetchDemo } from '../src/demo/library.js';
import { getSession, workspace, openDemo, run } from '../src/ui/app.js';

function check(ok,message){if(!ok)throw Error(message);}
const copy=v=>JSON.parse(JSON.stringify(v));
const json=v=>JSON.stringify(v);
const clock=()=>performance.now();
const fixed=value=>({mode:"fixed",value});
const free=(x,y,w,h)=>({drawOrder:0,size:{x:fixed(w),y:fixed(h)},byLayout:{freeform:{x,y}}});
const elapsed=t=>clock()-t;
const round=n=>Math.round(n*100)/100;
function stats(values){const a=[...values].sort((a,b)=>a-b);return {median:round(a[Math.floor(a.length/2)]),min:round(a[0]),max:round(a.at(-1)),samples:a.length};}
function forceLayout(s){s.renderer.measure();s.ui.stage.getBoundingClientRect();}
function editorText(s,id,value){
  check(s.setMode("content")&&s.select(id),"cannot activate content editor");
  const input=s.ui.tools.querySelector("textarea");
  check(input,"native textarea missing");input.value=value;input.dispatchEvent(new Event("input",{bubbles:true}));
  check(s.finishEditor(),"draft commit failed");s.refresh();
}
function resourceBytes(engine){return Object.fromEntries(Object.keys(engine.document.resources).map(id=>[id,engine.readResource(id)]));}
function sameBytes(a,b){return a.length===b.length&&a.every((x,i)=>x===b[i]);}
function snapshotMatches(engine,source,resources){
  check(json(engine.document)===json(source),"source snapshot changed across reopen");
  for(const [id,bytes] of Object.entries(resources))check(sameBytes(engine.readResource(id),bytes),"resource bytes changed: "+id);
}
function editNote(s){
  const start=s.engine.document;
  editorText(s,"heading","# Edited field note\n\nStage 06 round-trip.");
  s.setMode("composition");s.select("reference");
  s.change("Resize note image",tx=>{tx.block("reference").placement.size.y=fixed(200);});
  run("block.later");
  check(s.engine.block("heading").data.markdown.startsWith("# Edited"),"note text not committed");
  check(s.engine.document.root.children.findIndex(b=>b.id==="reference")>start.root.children.findIndex(b=>b.id==="reference"),"note reorder");
}
function editBoard(s){
  const start=s.engine.document,registry=s.registry;
  editorText(s,"heading","# Edited moodboard");
  const edited=s.engine.document;
  s.setMode("composition");s.select("study-a");
  s.change("Move and resize",tx=>{const b=tx.block("study-a");b.placement.byLayout.freeform.x+=30;b.placement.size.x=fixed(340);});
  const moved=s.engine.document,unchanged=s.renderer.node("study-b").querySelector("img");
  editorText(s,"section",'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect x="5" y="5" width="90" height="40" fill="#dce1df"/></svg>');
  const nativeEdited=s.engine.document;
  check(s.renderer.node("study-b").querySelector("img")===unchanged,"unaffected raster remounted");
  s.setMode("composition");
  for(const expected of [moved,edited,start]){s.history();check(s.engine.document===expected,"cross-mode chronological undo");}
  for(const expected of [edited,moved,nativeEdited]){s.history(true);check(s.engine.document===expected,"cross-mode chronological redo");}
  const pos=copy(s.engine.block("study-a").placement.byLayout.freeform);
  const payloads=Object.fromEntries([...indexBlocks(s.engine.document)].filter(([,e])=>e.block.kind==="content").map(([id,e])=>[id,json(e.block.data)]));
  for(const type of ["grid","flow","freeform"])check(s.change("Convert "+type,tx=>convertLayout(tx,"root",{type})),"conversion failed");
  check(json(s.engine.block("study-a").placement.byLayout.freeform)===json(pos),"stored freeform position lost");
  for(const [id,data] of Object.entries(payloads))check(json(s.engine.block(id).data)===data,"conversion changed payload "+id);
  check(s.change("Restore unbounded extent",tx=>changeExtent(tx,"root",{x:{mode:"unbounded"},y:{mode:"unbounded"}})),"extent change failed");
  s.select("overlap");const order=s.engine.document.root.children.map(b=>b.id).join();
  run("block.back");check(s.engine.document.root.children.map(b=>b.id).join()===order,"stack altered hierarchy");
  const beforeView=s.engine.document;
  s.nav.pan(20,10);s.nav.zoom(1.1,200,200);s.setView("scroll");s.setView("canvas");
  check(s.engine.document===beforeView,"view changed source");
}
function editSheet(s){
  s.setMode("composition");s.select("plan");check(s.selection.primary==="plan","covered plan inaccessible");
  const order=s.engine.document.root.children.map(b=>b.id).join();
  s.select("annotation");run("block.back");
  check(s.engine.document.root.children.map(b=>b.id).join()===order,"annotation altered sequence");
  check(s.engine.block("annotation").placement.drawOrder<s.engine.block("plan").placement.drawOrder,"annotation stacking");
  s.select("annotation");run("block.front");
  editorText(s,"notes","**Updated sheet notes** — transparent annotation remains a separate native SVG.");
}
function editNotebook(s){
  check(s.nav.mode==="paged"&&s.mode==="content"&&s.nav.pageCount===2,"saved notebook preset not active");
  const initial=copy(s.engine.document.preset.templates.page);
  s.addPage();const page=s.engine.block(s.selection.primary);
  check(s.nav.pageCount===3&&page.extent.y.value===800,"page creation failed");
  check(page.children[0].id!==initial.children[0].id,"template ID reused");
  editorText(s,page.children[0].id,"# New independent page");
  check(json(s.engine.document.preset.templates.page)===json(initial),"template mutated");
  check(!s.engine.block("page-1-title").data.markdown.includes("independent"),"existing page changed");
}
function editMixed(s){
  const before=s.engine.document;
  s.setMode("composition");s.select("movable");
  check(s.reparent("left-flow"),"reparent failed");
  check(indexBlocks(s.engine.document).get("movable").parent.id==="left-flow","identity changed on reparent");
  s.select("image-a");s.duplicate();const clone=s.engine.block(s.selection.primary);
  check(clone.id!=="image-a"&&clone.data.resourceId===s.engine.block("image-a").data.resourceId,"duplicate resource or ID");
  const after=s.engine.document;let rejected=false;
  try{s.engine.transact("Cycle",tx=>tx.move("row","left-flow"));}catch{rejected=true;}
  check(rejected&&s.engine.document===after,"invalid cycle was not atomic");
  s.history();check(!indexBlocks(s.engine.document).has(clone.id),"undo duplicate failed");s.history();check(json(s.engine.document)===json(before),"undo reparent failed");
  s.history(true);s.history(true);check(s.engine.document===after,"redo failed");
  s.setView("canvas");s.setView("scroll");check(s.engine.document===after,"view independence failed");
}
const edits=[editNote,editBoard,editSheet,editNotebook,editMixed];

async function exerciseDemos(folder){
  const results=[];
  for(const [i,item] of DEMOS.entries()){
    const input=await fetchDemo(item.key),r=createRegistry(),original=await readLocalFile(input,r);
    check(await openDemo(item.key,"html",true),"demo open failed: "+item.key);
    let s=getSession();
    check(workspace.binding?.name===input.name&&!workspace.binding.handle,"demo should open import copy");
    snapshotMatches(s.engine,original.document,Object.fromEntries(Object.keys(original.document.resources).map(id=>[id,original.resources.read(id)])));
    if(item.json){
      const alt=await readLocalFile(await fetchDemo(item.key,"json"),createRegistry());
      check(json(alt.document)===json(original.document),"HTML/JSON demo sources differ");
      for(const id of Object.keys(original.document.resources))check(sameBytes(alt.resources.read(id),original.resources.read(id)),"HTML/JSON bytes differ");
    }
    const originalCount=indexBlocks(s.engine.document).size,originalResources=Object.keys(s.engine.document.resources).length;
    edits[i](s);check(s.finishEditor(),"cannot commit demo");s.refresh();
    check(s.engine.dirty,"demo edits not tracked");
    const expected=s.engine.document,bytes=resourceBytes(s.engine);
    check(await workspace.saveInFolder("edited-"+item.key+".html"),"demo save failed: "+s.ui.result.textContent);
    const entry=workspace.entries.find(x=>x.name==="edited-"+item.key+".html");
    check(entry&&!s.engine.dirty,"native write did not mark saved");
    const saved=await entry.handle.getFile();
    check(await workspace.openEntry(entry),"demo reopen failed");
    s=getSession();snapshotMatches(s.engine,expected,bytes);
    check(s.renderer.count===indexBlocks(s.engine.document).size,"rendered block count mismatch");
    // All demos exercise an actual second save back to the same native handle.
    const first=[...indexBlocks(s.engine.document).values()].find(e=>e.block.type==="text").block.id;
    s.setMode("composition");s.engine.context(first).commit("Save-back check",p=>{p.data.markdown+="\n\nSave-back verified.";});s.refresh();
    check(await workspace.save()&&!s.engine.dirty,"demo save-back failed");
    check((await (await entry.handle.getFile()).text()).includes("Save-back verified."),"save-back not written");
    results.push({demo:item.key,blocks:originalCount,resources:originalResources,inputBytes:input.size,editedBytes:saved.size,json:!!item.json,pass:true});
  }
  return results;
}
async function noiseRaster(seed){
  const c=document.createElement("canvas");c.width=512;c.height=384;const g=c.getContext("2d");
  const image=g.createImageData(c.width,c.height);let n=seed>>>0;
  for(let i=0;i<image.data.length;i+=4){
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    image.data[i]=n>>>24;image.data[i+1]=(n>>>16)&255;image.data[i+2]=(n>>>8)&255;image.data[i+3]=255;
  }
  g.putImageData(image,0,0);
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("PNG generation failed")),"image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}
async function stress(count,assets=false){
  const registry=createRegistry(),resources=new ResourceStore();
  const root=makeContainer({id:"stress-root",layout:{type:"grid",columns:5,rows:Math.ceil(count/5),gap:8,padding:12},extent:{x:fixed(1000),y:fixed(Math.ceil(count/5)*160)},appearance:{background:"#fff"}});
  const engine=new Engine({registry,resources,document:makeDocument({id:"stress-"+count+(assets?"-assets":""),title:"Synthetic stress",root})});
  const data=assets?await Promise.all(Array.from({length:6},(_,i)=>noiseRaster(i+123))):[];
  engine.transact("Stress fixture",tx=>{
    const ids=data.map((bytes,i)=>tx.importResource(bytes,"image/png",{id:"asset-"+i}));
    for(let i=0;i<count;i++){
      const placement={drawOrder:0,size:{x:{mode:"fill"},y:{mode:"fill"}},byLayout:{grid:{column:i%5+1,row:Math.floor(i/5)+1,columnSpan:1,rowSpan:1}}};
      if(assets&&i%3===0)tx.addContent("stress-root","image",{id:"block-"+i,placement,data:{resourceId:ids[Math.floor(i/3)%ids.length],alt:"Synthetic texture "+i,caption:"Texture study "+i}});
      else tx.addContent("stress-root","text",{id:"block-"+i,placement,data:{markdown:"## Study "+i+"\n\nA lightweight block of text.\n- Native content\n- Shared model"}});
    }
  });
  engine.markSaved();engine.resetHistory();return {engine,registry};
}
async function measureFixture(name,file,folder){
  const handle=await folder.getFileHandle("bench-"+name+".html",{create:true});
  await writeEncoded(handle,{text:await file.text(),mime:"text/html"});
  const runs=[];let counts;
  // One warm-up then three measured runs; file reads and writes use actual
  // native handles in this temporary test directory, not OS picker interaction.
  for(let i=0;i<4;i++){
    let t=clock();const local=await handle.getFile(),source=await local.text();const read=elapsed(t);
    t=clock();const registry=createRegistry(),decoded=await decodeDocument(source,registry,"html");const parse=elapsed(t);
    t=clock();const engine=new Engine({registry,...decoded}),host=document.createElement("div");
    Object.assign(host.style,{position:"fixed",left:"-20000px",top:"0",width:"1000px",height:"800px",visibility:"hidden"});
    document.body.append(host);const renderer=new Renderer({engine,registry,host,observe:false,rootSize:{x:true,y:true}});
    try{
      renderer.render();await Promise.allSettled([...host.querySelectorAll("img[src]")].map(img=>img.decode()));renderer.measure();host.getBoundingClientRect();
      const render=elapsed(t);
      counts={bytes:local.size,blocks:indexBlocks(engine.document).size,resources:Object.keys(engine.document.resources).length,resourceBytes:Object.values(engine.document.resources).reduce((n,m)=>n+m.byteLength,0)};
      t=clock();const encoded=await encodeDocument(engine,registry,"html");const serialize=elapsed(t);
      t=clock();await writeEncoded(handle,encoded);const write=elapsed(t);
      if(i)runs.push({read,parse,render,serialize,write});
    }finally{renderer.dispose();host.remove();engine.dispose();}
  }
  return {name,...counts,...Object.fromEntries(Object.keys(runs[0]).map(k=>[k,stats(runs.map(x=>x[k]))]))};
}
async function interaction(key,which){
  check(await openDemo(key,"html",true),"interaction demo open failed");
  const s=getSession();s.setMode("composition");const values=[],restores=[],nav=[];
  for(let i=0;i<6;i++){
    const before=s.engine.document;let t=clock();
    if(which==="move-resize")s.change("Bench move/resize",tx=>{const p=tx.block("study-a").placement;p.byLayout.freeform.x+=12;p.size.x.value+=4;});
    else if(which==="grid-span")s.change("Bench grid span",tx=>{tx.block("plan").placement.byLayout.grid.columnSpan=3;});
    else s.change("Bench convert",tx=>convertLayout(tx,"root",{type:"grid"}));
    forceLayout(s);const value=elapsed(t);t=clock();s.history();forceLayout(s);const undo=elapsed(t);
    check(s.engine.document===before,"interaction undo failed");
    t=clock();s.nav.pan(12,4);s.nav.zoom(1.02,200,150);forceLayout(s);const camera=elapsed(t);
    if(i){values.push(value);restores.push(undo);nav.push(camera);}
  }
  return {name:which,operation:stats(values),undo:stats(restores),camera:stats(nav)};
}
async function evaluatePrototype(){
  const root=await navigator.storage.getDirectory(),name="penbook-eval-"+crypto.randomUUID(),folder=await root.getDirectoryHandle(name,{create:true});
  try{
    workspace.folder=folder;await workspace.refreshFolder();
    const demos=await exerciseDemos(folder),benchmarks=[];
    for(const key of ["01-text-note","02-moodboard","03-architectural-sheet"])benchmarks.push(await measureFixture(key,await fetchDemo(key),folder));
    for(const [n,assets] of [[100,false],[500,false],[120,true]]){
      const {engine,registry}=await stress(n,assets);
      try{
        const out=await encodeDocument(engine,registry,"html");
        benchmarks.push(await measureFixture("stress-"+n+(assets?"-assets":""),new File([out.text],"stress.html",{type:"text/html"}),folder));
      }finally{engine.dispose();}
    }
    const interactions=[];
    for(const [key,kind] of [["02-moodboard","move-resize"],["03-architectural-sheet","grid-span"],["02-moodboard","layout-conversion"]])interactions.push(await interaction(key,kind));
    return {demos,benchmarks,interactions,environment:{userAgent:navigator.userAgent,viewport:{width:innerWidth,height:innerHeight},hardwareConcurrency:navigator.hardwareConcurrency,deviceMemory:navigator.deviceMemory||null}};
  }finally{workspace.closeFolder();await root.removeEntry(name,{recursive:true});}
}
export { evaluatePrototype, stress };
