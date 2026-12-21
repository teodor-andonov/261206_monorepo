import { Renderer, Navigator, convertLayout } from '../src/index.js';
import { note, board, sheet, pages } from './fixtures/spatial.js';
import { runBrowserChecks } from './browser-checks.js';

const fixtures={note,board,sheet,pages},$=id=>document.getElementById(id);
let current,renderer,navigator;
function status(message=""){
  $("status").textContent=current.engine.document.title+" · "+navigator.mode+" · "+(navigator.mode==="canvas"?Math.round(navigator.camera.scale*100)+"%":"100%")+" · "+renderer.count+" blocks";
  $("fit").disabled=navigator.mode!=="canvas";
  $("prev").disabled=navigator.mode!=="paged"||navigator.page===0;
  $("next").disabled=navigator.mode!=="paged"||navigator.page>=navigator.pageCount-1;
  if(message)$("result").textContent=message;
}
function load(name){
  navigator?.dispose();renderer?.dispose();current?.engine.dispose();
  current=fixtures[name]();
  renderer=new Renderer({...current,host:$("stage"),rootSize:{x:true,y:true}});
  renderer.render();
  navigator=new Navigator({...current,renderer,viewport:$("viewport"),stage:$("stage"),view:name==="board"?"canvas":name==="pages"?"paged":"scroll"});
  $("view").value=navigator.mode;
  if(navigator.mode==="canvas")navigator.fit();
  status();
}
function update(){renderer.render();navigator.refresh();status();}
$("fixture").onchange=()=>load($("fixture").value);
$("view").onchange=()=>{navigator.setView($("view").value);status();};
$("fit").onclick=()=>{navigator.fit();status();};
$("reset").onclick=()=>{navigator.reset();status();};
$("prev").onclick=()=>{navigator.goTo(navigator.page-1);status();};
$("next").onclick=()=>{navigator.goTo(navigator.page+1);status();};
$("convert").onclick=()=>{
  const old=current.engine.document.root.layout.type,next={freeform:"grid",grid:"flow",flow:"freeform"}[old];
  try{const result=current.engine.transact("Convert "+next,tx=>convertLayout(tx,"root",{type:next}));update();status(result.value.join("\n"));}
  catch(e){status(e.message);}
};
$("undo").onclick=()=>{current.engine.undo();update();};
$("edit").onclick=()=>{
  const find=b=>b.kind==="content"?b.type==="text"?b:null:b.children.map(find).find(Boolean);
  const b=find(current.engine.document.root);if(b){current.engine.context(b.id).commit("Edit text",p=>{p.data.markdown+="\n\nUpdated."});update();}
};
$("checks").onclick=async()=>{const result=await runBrowserChecks(document);$("result").textContent=result.map(r=>(r.pass?"PASS ":"FAIL ")+r.name+(r.error?" — "+r.error:"")).join("\n");document.documentElement.dataset.testResult=result.every(x=>x.pass)?"pass":"fail";};
load("note");
if(new URLSearchParams(location.search).has("test"))$("checks").click();
