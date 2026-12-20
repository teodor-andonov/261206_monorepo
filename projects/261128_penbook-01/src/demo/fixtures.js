import { createRegistry, makeDocument, makeContainer, Engine, ResourceStore } from '../index.js';
import { builtins } from '../presets/config.js';

const annotation='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 360"><path d="M20 300 L280 180 L560 45" fill="none" stroke="#db4b38" stroke-width="3"/><circle cx="280" cy="180" r="7" fill="#db4b38"/><text x="300" y="170" font-size="17" fill="#db4b38">Study axis</text></svg>';
const figure='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><rect x="10" y="10" width="220" height="160" fill="#e3e3e3" stroke="#888"/><path d="M20 140 L80 40 L160 70 L220 140 Z" fill="#9eafbd" stroke="#555" stroke-width="2"/></svg>';
function ids(){let n=0;return ()=>"fixture-"+(++n);}
function fixed(x,y){return {x:{mode:"fixed",value:x},y:{mode:"fixed",value:y}};}
function placement(type,p,x={mode:"fit"},y={mode:"fit"},drawOrder=0){return {drawOrder,size:{x,y},byLayout:{[type]:p}};}
function grid(column,row,columnSpan=1,rowSpan=1,order=0){return placement("grid",{column,row,columnSpan,rowSpan},{mode:"fill"},{mode:"fill"},order);}
function free(x,y,w,h,order=0){return placement("freeform",{x,y},{mode:"fixed",value:w},{mode:"fixed",value:h},order);}
function setup(layout,extent,title){
  const registry=createRegistry(),factory=ids(),resources=new ResourceStore({idFactory:factory});
  const root=makeContainer({id:"root",layout,extent,appearance:{background:"#ffffff"}});
  const engine=new Engine({registry,resources,idFactory:factory,document:makeDocument({id:"document",title,root,preset:{...builtins().find(p=>p.id===(title==="Notebook"?"notebook":title==="Freeform board"?"board":"standard")).config,mode:"composition"}})});
  return {registry,engine};
}
// One-pixel original synthetic PNG. The same bytes are referenced more than once in the note.
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,8,4,0,0,0,181,28,12,2,0,0,0,11,73,68,65,84,120,218,99,252,255,31,0,3,3,2,0,239,167,196,47,0,0,0,0,73,69,78,68,174,66,96,130]);
function note(){
  const out=setup({type:"flow",direction:"vertical",gap:14,padding:24},{x:{mode:"fixed",value:640},y:{mode:"auto"}},"Text note");
  out.engine.transact("Fixture",tx=>{
    tx.addContent("root","text",{id:"heading",data:{markdown:"# Penbook foundation\nA **shared** renderer and *native* layout.\n\n- Text\n- Image\n- SVG\n\n[Reference](https://example.com)"}});
    const asset=tx.importResource(png,"image/png");
    tx.addContent("root","image",{id:"image",data:{resourceId:asset,alt:"Synthetic pixel",caption:"Embedded raster resource"},placement:placement("flow",{},{mode:"fixed",value:160},{mode:"fixed",value:100})});
    tx.addContent("root","image",{id:"image-two",data:{resourceId:asset,alt:"Same pixel",caption:"Shared resource"},placement:placement("flow",{},{mode:"fixed",value:80},{mode:"fixed",value:50})});
    tx.addContent("root","svg",{id:"figure",data:{svg:figure},placement:placement("flow",{},{mode:"fixed",value:240},{mode:"fixed",value:180})});
  });
  out.engine.markSaved();out.engine.resetHistory();
  return out;
}
function board(){
  const out=setup({type:"freeform",padding:16},{x:{mode:"unbounded"},y:{mode:"unbounded"}},"Freeform board");
  out.engine.transact("Fixture",tx=>{
    tx.addContent("root","text",{id:"negative",placement:free(-160,-60,180,110),data:{markdown:"## Negative coordinates\nA board has no fixed origin."}});
    tx.addContent("root","svg",{id:"shape",placement:free(40,30,240,180),data:{svg:figure}});
    tx.addContent("root","text",{id:"overlap",placement:free(180,140,220,120,3),data:{markdown:"**Overlap**\nDraw order is independent."}});
  });
  out.engine.markSaved();out.engine.resetHistory();
  return out;
}
function sheet(){
  const out=setup({type:"grid",columns:3,rows:3,gap:10,padding:0},fixed(600,360),"Architectural sheet");
  out.engine.transact("Fixture",tx=>{
    tx.addContent("root","text",{id:"sheet-title",placement:grid(1,1,2,1),data:{markdown:"# Study sheet\nConcept / 01"}});
    tx.addContent("root","svg",{id:"sheet-figure",placement:grid(1,2,2,2),data:{svg:figure}});
    tx.addContent("root","text",{id:"sheet-description",placement:grid(3,1,1,3),data:{markdown:"## Notes\nA fixed-size grid with an independent overlay."}});
    tx.addContent("root","svg",{id:"annotation",placement:grid(1,1,3,3,10),data:{svg:annotation}});
  });
  out.engine.markSaved();out.engine.resetHistory();
  return out;
}
function pages(){
  const out=setup({type:"flow",direction:"vertical",gap:20},{x:{mode:"available"},y:{mode:"auto"}},"Notebook");
  out.engine.transact("Fixture",tx=>{
    for(let i=1;i<=2;i++){
      const id="page-"+i;
      tx.addContainer("root",{id,extent:fixed(520,360),layout:{type:"grid",columns:2,rows:2,gap:12,padding:16},appearance:{background:"#fff",border:"1px solid #ccc"}});
      tx.addContent(id,"text",{id:id+"-title",placement:grid(1,1,2,1),data:{markdown:"# Page "+i+"\nAn ordinary nested container."}});
      tx.addContent(id,"svg",{id:id+"-figure",placement:grid(1,2,2,1),data:{svg:figure}});
    }
    tx.addContainer("root",{id:"nested-board",extent:{x:{mode:"unbounded"},y:{mode:"auto"}},layout:{type:"freeform",padding:12}});
    tx.addContent("nested-board","text",{id:"nested-negative",placement:free(-45,-20,150,80),data:{markdown:"Nested board"}});
    tx.addContent("nested-board","svg",{id:"nested-figure",placement:free(130,20,120,80),data:{svg:figure}});
  });
  out.engine.markSaved();out.engine.resetHistory();
  return out;
}

export { note, board, sheet, pages };
