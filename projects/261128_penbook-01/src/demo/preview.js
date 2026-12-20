import { Renderer, Navigator, convertLayout } from '../index.js';
import { note, board, sheet, pages } from './fixtures.js';

const fixtures={note,board,sheet,pages};
const $=id=>document.getElementById(id);
let current,renderer,nav;
function status(message=""){
  $("status").textContent=current.engine.document.title+" · "+current.engine.document.root.layout.type+" · "+nav.mode+" · "+(nav.mode==="canvas"?Math.round(nav.camera.scale*100):100)+"% · "+renderer.count+" blocks";
  $("page-controls").hidden=nav.mode!=="paged"||!nav.pageCount;
  $("page-number").textContent=(nav.page+1)+" / "+nav.pageCount;
  $("prev").disabled=nav.page===0;
  $("next").disabled=nav.page>=nav.pageCount-1;
  $("result").textContent=message;
}
function load(name){
  nav?.dispose();renderer?.dispose();current?.engine.dispose();
  current=fixtures[name]();
  renderer=new Renderer({...current,host:$("stage"),rootSize:{x:true,y:true}});
  renderer.render();
  nav=new Navigator({...current,renderer,viewport:$("viewport"),stage:$("stage"),view:name==="board"?"canvas":name==="pages"?"paged":"scroll"});
  $("view").value=nav.mode;
  if(nav.mode==="canvas")nav.fit();
  status();
}
function update(message=""){renderer.render();nav.refresh();status(message);}
function editText(){
  const find=b=>b.kind==="content"?(b.type==="text"?b:null):b.children.map(find).find(Boolean);
  const block=find(current.engine.document.root);
  if(block){current.engine.context(block.id).commit("Sample edit",p=>{p.data.markdown+="\n\nUpdated."});update();}
}
function convert(type){
  const result=current.engine.transact("Convert "+type,tx=>convertLayout(tx,"root",{type}));
  update(result.value.join("\n"));
}
function commands(){return [
  {label:"Fit canvas",enabled:nav.mode==="canvas",run:()=>{nav.fit();status();}},
  {label:"Reset view",run:()=>{nav.reset();status();}},
  {label:"Convert to freeform",enabled:current.engine.document.root.layout.type!=="freeform",run:()=>convert("freeform")},
  {label:"Convert to grid",enabled:current.engine.document.root.layout.type!=="grid",run:()=>convert("grid")},
  {label:"Convert to vertical flow",run:()=>convert("flow")},
  {label:"Edit sample text",run:editText},
  {label:"Undo",enabled:current.engine.canUndo,run:()=>{current.engine.undo();update();}},
  {label:"Redo",enabled:current.engine.canRedo,run:()=>{current.engine.redo();update();}},
  {label:"Reset sample",run:()=>load($("fixture").value)}
];}
function renderCommands(){
  const q=$("search").value.trim().toLowerCase();
  const list=$("command-list");
  list.replaceChildren();
  for(const cmd of commands().filter(c=>c.enabled!==false&&c.label.toLowerCase().includes(q))){
    const b=document.createElement("button");b.type="button";b.textContent=cmd.label;
    b.onclick=()=>{ $("palette").close();try{cmd.run();}catch(e){status(e.message);} };
    list.append(b);
  }
  if(!list.children.length){const p=document.createElement("div");p.className="no-commands";p.textContent="No matching commands";list.append(p);}
}
function openPalette(){if($("palette").open)return;$("search").value="";renderCommands();$("palette").showModal();$("search").focus();}
$("fixture").onchange=()=>load($("fixture").value);
$("view").onchange=()=>{nav.setView($("view").value);if(nav.mode==="canvas")nav.fit();status();};
$("prev").onclick=()=>{nav.goTo(nav.page-1);status();};
$("next").onclick=()=>{nav.goTo(nav.page+1);status();};
$("commands").onclick=openPalette;
$("search").oninput=renderCommands;
$("search").onkeydown=e=>{
  if(e.key==="Enter"||e.key==="ArrowDown"){
    e.preventDefault();const first=$("command-list").querySelector("button");
    if(e.key==="Enter")first?.click();else first?.focus();
  }
};
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"){e.preventDefault();if($("palette").open)$("palette").close();else openPalette();}});
load("note");
document.documentElement.dataset.previewReady="true";
