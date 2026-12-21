import { getSession, run, load, createNew, workspace } from '../src/ui/app.js';
import { createRegistry, Engine, makeDocument, makeContainer, indexBlocks, encodeDocument } from '../src/index.js';
import { Session } from '../src/ui/session.js';
const $=id=>document.getElementById(id);
const results=[];
function check(ok,msg){if(!ok)throw Error(msg);}
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.stack||e.message});}}
function reset(name){load(name,true);return getSession();}
function clickTree(id,shiftKey=false){document.querySelector('[data-tree-id="'+id+'"]').dispatchEvent(new MouseEvent("click",{bubbles:true,shiftKey}));}
function inputValue(el,value){el.value=value;el.dispatchEvent(new Event("input",{bubbles:true}));}
function changeField(label,value){const el=$("properties").querySelector('[aria-label="'+label+'"]');check(el,"missing "+label);el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));}
function pointer(target,type,x,y){target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:1,button:0,clientX:x,clientY:y}));}

await test("composition hierarchy selects covered block; sibling selection and independent stacking",()=>{
  const s=reset("sheet"),original=s.engine.document.root.children.map(b=>b.id);
  clickTree("sheet-title");clickTree("sheet-figure",true);
  check(s.selection.ids.length===2,"sibling selection failed");
  run("block.front");
  check(s.engine.document.root.children.map(b=>b.id).join()===original.join(),"stacking changed hierarchy");
  check(s.engine.block("sheet-title").placement.drawOrder>s.engine.block("annotation").placement.drawOrder,"front failed");
  clickTree("root",true);check(s.selection.ids.length===1&&s.selection.primary==="root","non-sibling selection");
});
await test("property changes validate atomically; grid spans and layout conversion",()=>{
  const s=reset("sheet");clickTree("annotation");const before=s.engine.document;
  changeField("columnSpan","99");check(s.engine.document===before,"invalid span applied");
  changeField("Draw order","-3");check(s.engine.block("annotation").placement.drawOrder===-3,"draw order");
  clickTree("root");changeField("Layout","flow");check(s.engine.document.root.layout.type==="flow","layout control failed");
  run("history.undo");check(s.engine.document.root.layout.type==="grid","undo failed");
});
await test("text editor preview, formatting, switching and shared history",()=>{
  const s=reset("note"),image=s.renderer.node("image").querySelector("img");
  clickTree("heading");run("mode.content");
  const input=$("tools").querySelector("textarea");
  inputValue(input,"# Revised\nA note");input.setSelectionRange(10,16);
  run("text.bold");
  check(input.value.includes("**"),"format command missing");
  check($("tools").querySelector(".draft-preview h1").textContent==="Revised","draft preview stale");
  check(s.renderer.node("heading").querySelector("h1").textContent==="Revised","document draft stale");
  check(s.engine.block("heading").data.markdown.includes("Penbook foundation"),"draft committed prematurely");
  clickTree("figure");check(s.mode==="content"&&s.editor.id==="figure","editor did not switch");
  check(s.engine.block("heading").data.markdown.includes("Revised"),"edit lost");
  check(s.renderer.node("image").querySelector("img")===image,"unaffected image remounted");
  run("mode.composition");run("history.undo");
  check(!s.engine.block("heading").data.markdown.includes("Revised"),"shared history failed");
});
await test("invalid SVG prevents switch; cancel keeps last valid source",()=>{
  const s=reset("sheet");clickTree("annotation");run("mode.content");
  const before=s.engine.document;
  inputValue($("tools").querySelector("textarea"),"<svg");
  clickTree("sheet-title");check(s.editor.id==="annotation"&&s.engine.document===before,"invalid edit not blocked");
  [...$("tools").querySelectorAll("button")].find(b=>b.textContent==="Cancel").click();
  clickTree("sheet-title");check(s.editor.id==="sheet-title"&&s.engine.document===before,"cancel failed");
  const text=$("tools").querySelector("textarea");text.focus();inputValue(text,"# Temporary");
  check(s.renderer.node("sheet-title").querySelector("h1").textContent==="Temporary","text draft missing");
  const cancel=[...$("tools").querySelectorAll("button")].find(b=>b.textContent==="Cancel");cancel.focus();cancel.click();
  check(s.renderer.node("sheet-title").querySelector("h1").textContent==="Study sheet"&&s.engine.document===before,"cancel did not restore presentation");
});
await test("freeform move and resize commit once per gesture and undo chronologically",()=>{
  const s=reset("board");clickTree("negative");
  const node=s.renderer.node("negative"),p=s.engine.block("negative").placement.byLayout.freeform,scale=s.nav.camera.scale;
  const before=s.engine.document;
  pointer(node,"pointerdown",100,100);pointer($("viewport"),"pointermove",100+40*scale,100+20*scale);
  check(s.engine.document===before,"pointer move changed authoritative data");
  pointer($("viewport"),"pointerup",100+40*scale,100+20*scale);
  check(s.engine.block("negative").placement.byLayout.freeform.x===p.x+40,"move delta");
  const moved=s.engine.document;const handle=node.querySelector("[data-resize-handle]");
  pointer(handle,"pointerdown",100,100);pointer($("viewport"),"pointermove",100+30*scale,100+10*scale);pointer($("viewport"),"pointerup",100+30*scale,100+10*scale);
  check(s.engine.block("negative").placement.size.x.value===210,"resize delta");
  run("history.undo");check(s.engine.document===moved,"resize not single transaction");
  run("history.undo");check(s.engine.document===before,"move not single transaction");
});
await test("add, duplicate, reparent and delete through generic command and inspector",()=>{
  const s=reset("pages");clickTree("page-1");run("block.add.text");
  const id=s.selection.primary;check(s.engine.block(id).type==="text","insert failed");
  changeField("Move to container","page-2");check(s.selection.parent.id==="page-2","reparent failed");
  run("block.duplicate");const clone=s.selection.primary;check(clone!==id&&s.engine.block(clone).type==="text","duplicate failed");
  run("block.delete");check(!s.selection.index.has(clone),"delete failed");
  run("history.undo");check(s.selection.index.has(clone),"undo delete failed");
});
await test("JSON source validation, payload edit and preview keep source authority",()=>{
  const s=reset("note");clickTree("heading");run("source.document");
  const before=s.engine.document;
  $("source-input").value="{bad";$("apply-source").click();
  check($("source").open&&s.engine.document===before,"malformed source applied");
  const json=JSON.parse($("source-input").defaultValue||JSON.stringify(before));json.title="Renamed";
  $("source-input").value=JSON.stringify(json);$("apply-source").click();
  check(! $("source").open&&s.engine.document.title==="Renamed","source edit failed");
  run("source.block");$("source-input").value=JSON.stringify({markdown:"## Native payload"});$("apply-source").click();
  check(s.engine.block("heading").data.markdown==="## Native payload","native source edit failed");
  const snapshot=s.engine.document;run("view.preview");check(s.preview&&!s.renderer.node("heading").classList.contains("pb-selected"),"preview chrome");
  run("block.delete");check(s.engine.document===snapshot,"preview allowed editing");
  run("view.preview");check(!s.preview&&s.engine.document===snapshot,"preview mutated source");
});
await test("mode, page and panel state remain session-only; sample starts with clean history",()=>{
  const s=reset("pages"),before=s.engine.document;
  check(!s.engine.dirty&&!s.engine.canUndo,"sample initialization leaked into history");
  clickTree("page-2-title");check(s.nav.page===1,"hierarchy did not reveal page");
  run("mode.content");run("panel.hierarchy");run("panel.hierarchy");run("mode.composition");
  check(s.engine.document===before,"session state mutated document");
});
await test("native SVG source dialog validates new XML and retains original",()=>{
  const s=reset("sheet");clickTree("annotation");run("source.block");const before=s.engine.document;
  $("source-input").value=JSON.stringify({svg:"<svg"});$("apply-source").click();
  check($("source").open&&s.engine.document===before,"invalid SVG source accepted");
  $("source-input").value=JSON.stringify({svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20"/></svg>'});$("apply-source").click();
  check(!$("source").open&&s.renderer.node("annotation").querySelector("rect"),"valid SVG source not rendered");
});
await test("image editor replaces local File bytes and edits caption in unified history",async()=>{
  const s=reset("note");clickTree("image");run("mode.content");
  const original=s.engine.block("image").data.resourceId,bytes=s.engine.readResource(original);
  const replacement=new Uint8Array(bytes.length+1);replacement.set(bytes);
  const file=$("tools").querySelector('input[type="file"]'),dt=new DataTransfer();
  dt.items.add(new File([replacement],"replacement.png",{type:"image/png"}));file.files=dt.files;
  const caption=[...$("tools").querySelectorAll("input")][1];inputValue(caption,"Updated caption");
  await file.onchange();
  const id=s.engine.block("image").data.resourceId;
  check(id!==original&&s.engine.readResource(id).length===replacement.length,"replacement bytes missing");
  check(s.engine.block("image").data.caption==="Updated caption","caption not committed");
  run("mode.composition");run("history.undo");
  check(s.engine.block("image").data.resourceId===original,"asset undo failed");
});
await test("active preset and panel adjustments do not mutate existing composition; explicit snapshot and undo",()=>{
  const s=reset("note"),before=s.engine.document;
  run("preset.manage");
  $("preset-choice").value="board";$("preset-load").click();
  check(s.nav.mode==="canvas"&&s.engine.document===before,"activation mutated source");
  const p=JSON.parse($("preset-json").value);p.panels.properties=false;p.defaults.content.text={properties:{fontSize:31}};
  $("preset-json").value=JSON.stringify(p);$("preset-apply").click();
  check(s.active.panels.properties===false&&s.ui.shell.classList.contains("hide-properties"),"active panel configuration");
  check(s.engine.document===before,"active JSON altered authored source");
  $("preset-save-doc").click();
  check(s.engine.document.preset.view==="canvas"&&s.engine.document.root.children.length===before.root.children.length,"save document snapshot");
  $("presets").close();run("history.undo");check(s.engine.document===before&&s.active.view==="canvas","preset undo changed active workspace");
  run("preset.restore");check(s.nav.mode===before.preset.view,"restore document preset");
});
await test("application preset save/reload is explicit, isolated, and reusable",()=>{
  const s=reset("note"),before=s.engine.document,key="penbook-01-app-presets-v1",original=localStorage.getItem(key);
  run("preset.manage");$("preset-choice").value="notebook";$("preset-load").click();
  $("preset-name").value="Test notebook";$("preset-save-app").click();
  const id=$("preset-choice").value;
  check(id!=="notebook"&&JSON.parse(localStorage.getItem(key)).some(p=>p.id===id),"settings not saved");
  check(s.engine.document===before,"app save mutated document");
  $("presets").close();createNew(id,true);const n=getSession();
  check(n.nav.mode==="paged"&&n.engine.document.preset.mode==="content","saved library preset not reusable");
  run("preset.manage");$("preset-choice").value=id;$("preset-remove-app").click();$("presets").close();
  if(original===null)localStorage.removeItem(key);else localStorage.setItem(key,original);
});
await test("new document choices, independent page templates and saved snapshot reactivation",()=>{
  reset("note");createNew("notebook",true);let s=getSession();
  check(s.nav.mode==="paged"&&s.mode==="content"&&s.nav.pageCount===1,"notebook creation");
  run("page.add");const first=s.selection.primary;run("page.add");const second=s.selection.primary;
  check(first!==second&&s.nav.pageCount===3,"independent pages missing");
  const a=s.engine.block(first).children[0],b=s.engine.block(second).children[0];
  check(a.id!==b.id,"page IDs reused");
  s.engine.context(a.id).commit("Edit first",p=>{p.data.markdown="changed";});s.refresh();
  check(s.engine.block(b.id).data.markdown!=="changed","pages linked");
  s.setMode("composition");s.setView("scroll");
  createNew("active",true);s=getSession();
  check(s.nav.mode==="scroll"&&s.mode==="composition"&&s.nav.pageCount===1,"active configuration creation failed");
  createNew("standard",true);s=getSession();check(s.engine.document.root.children.length===0&&s.nav.mode==="scroll","standard creation failed");
});
await test("capture fixed page template and creation defaults through active configuration",()=>{
  const s=reset("pages");clickTree("page-1");run("preset.capture-page");
  const page=s.active.templates.page;check(page.extent.x.value===520&&page.children.length===2,"capture selected page");
  const before=s.engine.document;run("page.add");const id=s.selection.primary;
  check(s.engine.block(id).children.length===2&&s.engine.block(id).children[0].id!==page.children[0].id,"capture clone");
  check(s.engine.document.preset===before.preset||JSON.stringify(s.engine.document.preset)===JSON.stringify(before.preset),"capture silently saved");
  const p=JSON.parse(JSON.stringify(s.active));p.defaults.content.text={properties:{fontSize:27}};
  s.activatePreset(p);clickTree("page-1");run("block.add.text");
  check(s.engine.block(s.selection.primary).properties.fontSize===27,"new content default ignored");
});
await test("reconstructed document snapshot activates mode/view and page template; same-mode activation keeps editor",()=>{
  reset("note");createNew("notebook",true);const original=getSession();
  const saved=JSON.parse(JSON.stringify(original.engine.document));
  const registry=createRegistry(),engine=new Engine({registry,document:saved});
  const ui={...original.ui,onChange:null};
  // Reuse actual shell elements in the harness; detach original renderer before mounting the independent session.
  original.dispose();
  const s=new Session({engine,registry,ui});
  try{
    check(s.nav.mode==="paged"&&s.mode==="content","saved snapshot not activated on session construction");
    const first=s.engine.document.root.children[0];s.select(first.children[0].id);
    check(s.editor?.id===first.children[0].id,"initial editor missing");
    s.activatePreset(s.active);check(s.editor?.id===first.children[0].id,"same-mode preset closed editor");
    s.addPage();check(s.nav.pageCount===2,"saved page template missing on reconstructed session");
    check(s.engine.block(s.selection.primary).children[0].id!==first.children[0].id,"reconstructed page not independent");
  }finally{s.dispose();load("note",true);}
});
await test("actual editor local file open and save-back, corrupt open and denied writes preserve document",async()=>{
  let s=reset("note"),encoded=await encodeDocument(s.engine,s.registry,"html");
  const file=new File([encoded.text],"local.html",{type:"text/html"});
  const ok=await workspace.openFile(file,null,{force:true});s=getSession();
  check(ok&&s.sampleName==="file"&&workspace.binding.name==="local.html","open file failed");
  const before=s.engine.document;
  check(!await workspace.openFile(new File(["{bad"],"bad.json"),null,{force:true}),"bad file accepted");
  check(getSession()===s&&s.engine.document===before,"bad file discarded session");
  s.engine.context("heading").commit("Edit",p=>{p.data.markdown="# Saved locally";});s.refresh();
  const denied={kind:"file",name:"local.html",async createWritable(){throw new DOMException("Denied","NotAllowedError");}};
  check(!await workspace.saveHandle(denied)&&s.engine.dirty,"denied save lost dirty state");
  let saved="";
  const handle={kind:"file",name:"local.html",async createWritable(){return {async write(blob){saved=await blob.text();},async close(){},async abort(){}};},async getFile(){return new File([saved],"local.html");}};
  check(await workspace.saveHandle(handle)&&!s.engine.dirty,"save did not mark written snapshot");
  check(workspace.binding.handle===handle&&saved.includes("Saved locally"),"save binding or projection missing");
  s.engine.context("heading").commit("Edit again",p=>{p.data.markdown="# Save back";});s.refresh();
  check(await workspace.save()&&!s.engine.dirty&&saved.includes("Save back"),"save-back failed");
  check(await workspace.openFile(await handle.getFile(),handle,{force:true}),"reopen failed");
  check(getSession().engine.block("heading").data.markdown==="# Save back","reopened source wrong");
});
await test("folder permission/cancellation and local file listing/create through workspace",async()=>{
  const s=reset("note"),before=s.engine.document,previous=workspace.platform;
  const entries=new Map();
  const folder={kind:"directory",name:"Test folder",async *entries(){yield* entries;},async getFileHandle(name,{create=false}={}){
    if(entries.has(name))return entries.get(name);
    if(!create)throw new DOMException("Not found","NotFoundError");
    let data="";const h={kind:"file",name,async createWritable(){return {async write(blob){data=await blob.text();},async close(){},async abort(){}};},async getFile(){return new File([data],name);}};entries.set(name,h);return h;
  }};
  try{
    workspace.platform={showDirectoryPicker:async()=>{throw new DOMException("Denied","NotAllowedError");},showOpenFilePicker:async()=>{throw new DOMException("Cancelled","AbortError");}};
    check(!await workspace.openFolder()&&getSession().engine.document===before,"folder denial changed document");
    check(!await workspace.open()&&getSession().engine.document===before,"open cancellation changed document");
    workspace.platform={showDirectoryPicker:async()=>folder};
    check(await workspace.openFolder()&&workspace.folder===folder,"folder grant failed");
    check(await workspace.saveInFolder("new.json")&&entries.size===1,"folder create failed");
    check(!await workspace.saveInFolder("new.json")&&entries.size===1,"folder overwrite protection");
    check(await workspace.openEntry(workspace.entries[0])&&getSession().sampleName==="file","folder reopen failed");
    workspace.closeFolder();check(!workspace.folder,"folder close failed");
  }finally{workspace.platform=previous;workspace.closeFolder();}
});
await test("registration-only editor uses generic selection, properties and scoped commit",()=>{
  const initial=getSession();const registry=createRegistry();
  registry.register("content",{id:"smoke-editor",defaultData:{value:"test"},defaultProperties:{tone:"plain"},properties:{tone:{type:"enum",options:["plain","accent"]}},
    validate({data}){if(typeof data.value!=="string")throw Error("bad payload");},
    mount(host,ctx){const p=document.createElement("p");p.textContent=ctx.data.value;host.append(p);return p;},
    update(p,ctx){p.textContent=ctx.data.value;},
    createEditor(host,ctx,services){const i=document.createElement("input");i.value=ctx.data.value;host.append(i);return {commit(){services.commit("Smoke edit",p=>{p.data.value=i.value;});},dirty:()=>i.value!==ctx.data.value};}
  });
  const engine=new Engine({registry,document:makeDocument({id:"smoke-doc",root:makeContainer({id:"smoke-root"})})});
  engine.transact("insert",tx=>tx.addContent("smoke-root","smoke-editor",{id:"smoke"}));
  const ui={...initial.ui,onChange:null};initial.dispose();
  const s=new Session({engine,registry,ui});try{
    s.select("smoke");s.setMode("content");ui.tools.querySelector("input").value="changed";
    s.setMode("composition");check(engine.block("smoke").data.value==="changed","generic editor commit");
    changeField("tone","accent");check(engine.block("smoke").properties.tone==="accent","generic inspector");
  }finally{s.dispose();}
});
parent.postMessage({kind:"penbook-authoring-results",results},location.origin);
