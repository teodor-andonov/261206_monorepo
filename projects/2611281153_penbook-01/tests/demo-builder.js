import { createRegistry, Engine, ResourceStore, makeDocument, makeContainer, builtins, encodeDocument } from '../src/index.js';
import { templateFromBlock } from '../src/presets/config.js';

const fixed=value=>({mode:"fixed",value}),fit=()=>({mode:"fit"}),fill=()=>({mode:"fill"});
const dims=(x,y)=>({x:fixed(x),y:fixed(y)});
const pos=(type,slot,x=fit(),y=fit(),drawOrder=0)=>({drawOrder,size:{x,y},byLayout:{[type]:slot}});
const flow=(x=fill(),y=fit())=>pos("flow",{},x,y);
const grid=(column,row,columnSpan=1,rowSpan=1,order=0)=>pos("grid",{column,row,columnSpan,rowSpan},fill(),fill(),order);
const free=(x,y,w,h,order=0)=>pos("freeform",{x,y},fixed(w),fixed(h),order);
const vertical=(padding=24,gap=12)=>({type:"flow",direction:"vertical",padding,gap});
const horizontal=(padding=0,gap=12)=>({type:"flow",direction:"horizontal",padding,gap});
const palette={ink:"#25323b",muted:"#66737b",accent:"#a9503a",paper:"#f5f2ec",blue:"#92a4ac"};
const svg=(w,h,body)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'">'+body+'</svg>';
const plan=svg(600,360,'<rect x="18" y="18" width="564" height="324" fill="#f5f2ec"/><path d="M65 270 L65 92 L202 92 L202 62 L506 62 L506 275 L385 275 L385 300 L65 300 Z" fill="#dce1df" stroke="#25323b" stroke-width="3"/><path d="M65 170 H506 M202 92 V300 M385 62 V275" stroke="#25323b" stroke-width="2" fill="none"/><rect x="230" y="108" width="128" height="120" fill="#ffffff" stroke="#25323b" stroke-width="2"/><path d="M244 122 H344 M244 145 H344 M244 168 H344 M244 191 H344 M244 214 H344" stroke="#92a4ac" stroke-width="2"/><path d="M45 325 H555 M45 317 V333 M555 317 V333" fill="none" stroke="#66737b"/><text x="250" y="339" font-size="12" fill="#66737b">COURTYARD PLAN</text><path d="M544 52 V24 L537 35 M544 24 L551 35" stroke="#25323b" fill="none" stroke-width="2"/><text x="540" y="18" font-size="10">N</text>');
const section=svg(480,220,'<rect x="12" y="12" width="456" height="196" fill="#f5f2ec"/><path d="M30 175 H450 M55 175 V58 H190 V102 H290 V58 H425 V175" fill="none" stroke="#25323b" stroke-width="4"/><path d="M55 102 H190 M55 139 H190 M290 102 H425 M290 139 H425" stroke="#92a4ac" stroke-width="3"/><path d="M190 175 V102 H290 V175" fill="#dce1df" stroke="#25323b" stroke-width="2"/><circle cx="240" cy="46" r="20" fill="#d7aa71"/><path d="M240 67 V100" stroke="#a9503a" stroke-width="2" stroke-dasharray="4 4"/><text x="196" y="198" font-size="12">SECTION AA</text>');
const annotation=svg(1080,720,'<path d="M35 470 L365 386 L705 270" fill="none" stroke="#a9503a" stroke-width="3" stroke-dasharray="8 5"/><circle cx="365" cy="386" r="12" stroke="#a9503a" stroke-width="3" fill="none"/><path d="M705 270 L810 237 H1038" fill="none" stroke="#a9503a" stroke-width="2"/><text x="818" y="225" font-size="17" fill="#a9503a" font-weight="bold">01 / COURTYARD AXIS</text>');

async function syntheticRaster(variant=0,width=320,height=180){
  // Original procedural architectural studies, no external media.
  const c=document.createElement("canvas");c.width=width;c.height=height;
  const g=c.getContext("2d");g.scale(width/320,height/180);
  g.fillStyle=variant===0?"#e6e0d5":"#c9d1d0";g.fillRect(0,0,320,180);
  g.fillStyle="#d7c9b6";g.fillRect(0,130,320,50);
  const polygon=(color,points)=>{g.fillStyle=color;g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill();};
  polygon("#aa9f90",[[32,140],[32,57],[136,22],[136,116]]);
  polygon("#e9e1d2",[[136,22],[285,53],[285,145],[136,116]]);
  polygon("#647b83",[[32,57],[136,22],[285,53],[180,87]]);
  polygon("#596a70",[[73,126],[73,72],[111,59],[111,113]]);
  for(let i=0;i<5;i++){const x=151+i*25,y=47+i*5;polygon(variant===0?"#83949a":"#6a8584",[[x,y],[x+16,y+3],[x+16,y+54],[x,y+51]]);}
  polygon("#a9503a",[[155,121],[183,127],[183,145],[155,139]]);
  g.strokeStyle="#56666b";g.lineWidth=1;g.beginPath();g.moveTo(12,161);g.lineTo(310,161);g.stroke();
  const blob=await new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error("Raster generation failed")),"image/png"));
  return new Uint8Array(await blob.arrayBuffer());
}
function setup(key,title,layout,extent,presetId,mode){
  const registry=createRegistry(),resources=new ResourceStore();
  const preset=JSON.parse(JSON.stringify(builtins().find(x=>x.id===presetId).config));
  if(mode)preset.mode=mode;
  const engine=new Engine({registry,resources,document:makeDocument({id:"demo-"+key,title,metadata:{tags:["prototype-01","courtyard-study",key]},root:makeContainer({id:"root",layout,extent,appearance:{background:"#ffffff"}}),preset})});
  return {registry,engine};
}
function txt(tx,parent,id,name,markdown,placement,props={}){
  return tx.addContent(parent,"text",{id,common:{name},data:{markdown},placement,properties:props});
}
function img(tx,parent,id,name,resourceId,placement,caption=""){
  return tx.addContent(parent,"image",{id,common:{name},data:{resourceId,alt:name,caption},placement,properties:{fit:"contain"}});
}
function drawing(tx,parent,id,name,source,placement){
  return tx.addContent(parent,"svg",{id,common:{name},data:{svg:source},placement});
}
function container(tx,parent,id,name,layout,extent,placement,background="#ffffff"){
  return tx.addContainer(parent,{id,common:{name},layout,extent,placement,appearance:{background,border:"1px solid #ddd"}});
}
function finish(out){out.engine.markSaved();out.engine.resetHistory();return out;}
async function makeDemo(key){
  const raster=await syntheticRaster(),other=key==="02-moodboard"||key==="05-mixed-composition"?await syntheticRaster(1):null;
  let out;
  if(key==="01-text-note"){
    out=setup(key,"Courtyard — field note",vertical(32,16),{x:fixed(680),y:{mode:"auto"}},"note","content");
    out.engine.transact("Create demo",tx=>{
      const asset=tx.importResource(raster,"image/png",{id:"courtyard-raster"});
      txt(tx,"root","heading","Title","# Courtyard study\n**Field note / 01** · Prototype 01\n\nA compact residential courtyard framed by two stepped wings. The objective is to test daylight, circulation and a coherent material palette.",flow(),{fontSize:17,color:palette.ink});
      img(tx,"root","reference","Embedded concept study",asset,flow(fill(),fixed(240)),"Original synthetic massing study");
      txt(tx,"root","observations","Observations","## Observations\n- Open the centre to the south.\n- Keep circulation clear along the long edges.\n- Compare a pale masonry envelope with a muted metal screen.\n\n## Next study\nTest the section against the courtyard daylight axis.",flow(),{fontSize:15});
      drawing(tx,"root","section","Section diagram",section,flow(fill(),fixed(240)));
    });
  }else if(key==="02-moodboard"){
    out=setup(key,"Courtyard — material moodboard",{type:"freeform",padding:24},{x:{mode:"unbounded"},y:{mode:"unbounded"}},"board","composition");
    out.engine.transact("Create demo",tx=>{
      const a=tx.importResource(raster,"image/png",{id:"courtyard-raster"}),b=tx.importResource(other,"image/png",{id:"courtyard-raster-b"});
      txt(tx,"root","heading","Board title","# Material / form\n**02 — Courtyard moodboard**",free(-110,-90,420,90),{fontSize:20,color:palette.ink});
      img(tx,"root","study-a","Masonry massing",a,free(-110,10,360,230),"A / pale stone");
      img(tx,"root","study-b","Metal screen study",b,free(280,25,360,230),"B / muted screen");
      drawing(tx,"root","swatches","Colour samples",svg(300,90,'<rect width="90" height="90" fill="#e6e0d5"/><rect x="105" width="90" height="90" fill="#83949a"/><rect x="210" width="90" height="90" fill="#a9503a"/>'),free(30,270,300,90));
      drawing(tx,"root","section","Section",section,free(390,280,330,160));
      txt(tx,"root","overlap","Overlapping annotation","**Study 02**\nScreen thickness and shadow",free(450,192,230,70,8),{fontSize:16,color:palette.accent});
      img(tx,"root","shared-crop","Repeated raster reference",a,free(-80,400,190,125),"Shared original asset");
    });
  }else if(key==="03-architectural-sheet"){
    out=setup(key,"Courtyard — architectural study sheet",{type:"grid",columns:6,rows:6,gap:12,padding:24},dims(1080,720),"standard","composition");
    out.engine.transact("Create demo",tx=>{
      tx.draft.preset.view="canvas";
      const a=tx.importResource(raster,"image/png",{id:"courtyard-raster"});
      txt(tx,"root","heading","Sheet title","# COURTYARD / 03\n**Concept design — spatial study**",grid(1,1,4,1),{fontSize:20,color:palette.ink});
      txt(tx,"root","sheet-index","Sheet number","## A–03\nStudy issue\nNot to scale",grid(5,1,2,1),{color:palette.muted});
      drawing(tx,"root","plan","Main plan",plan,grid(1,2,4,4));
      img(tx,"root","image","Massing reference",a,grid(5,2,2,2),"Original concept raster");
      drawing(tx,"root","section","Section",section,grid(5,4,2,2));
      txt(tx,"root","notes","Sheet notes","**Design intent** — central courtyard, perimeter circulation and two stepped wings. Select the transparent annotation in the hierarchy to change its stacking.",grid(1,6,6,1),{fontSize:13});
      drawing(tx,"root","annotation","Transparent full-sheet annotation",annotation,grid(1,1,6,6,10));
    });
  }else if(key==="04-paged-notebook"){
    out=setup(key,"Courtyard — paged notebook",vertical(16,24),{x:{mode:"available"},y:{mode:"auto"}},"notebook","content");
    out.engine.transact("Create demo",tx=>{
      for(let i=1;i<=2;i++){
        const id="page-"+i;
        container(tx,"root",id,"Page "+i,{type:"grid",columns:2,rows:4,gap:12,padding:28},dims(600,800),flow(fixed(600),fixed(800)));
        txt(tx,id,id+"-title","Page heading","# "+(i===1?"01 / Courtyard":"02 / Section")+"\n**Design notebook**",grid(1,1,2,1),{fontSize:20,color:palette.ink});
        drawing(tx,id,id+"-drawing","Study diagram",i===1?plan:section,grid(1,2,2,2));
        txt(tx,id,id+"-notes","Notes",i===1?"## Observations\nPerimeter circulation and a central garden.":"## Next iteration\nAdjust the building heights and courtyard width.",grid(1,4,2,1),{fontSize:15});
      }
      const template=templateFromBlock(tx.block("page-1"));
      template.common.name="New study page";
      template.children[0].data.markdown="# New study\n**Design notebook**";
      template.children[1].data.svg=svg(600,360,'<rect x="20" y="20" width="560" height="320" fill="#f5f2ec" stroke="#92a4ac" stroke-dasharray="6 6"/>');
      template.children[2].data.markdown="## Observations\nAdd notes here.";
      tx.draft.preset.templates.page=template;
      const docTemplate=templateFromBlock(tx.draft.root);
      docTemplate.children=docTemplate.children.slice(0,1);
      tx.draft.preset.templates.document=docTemplate;
    });
  }else if(key==="05-mixed-composition"){
    out=setup(key,"Courtyard — mixed study dossier",vertical(24,20),{x:{mode:"available"},y:{mode:"auto"}},"standard","composition");
    out.engine.transact("Create demo",tx=>{
      const a=tx.importResource(raster,"image/png",{id:"courtyard-raster"}),b=tx.importResource(other,"image/png",{id:"courtyard-raster-b"});
      txt(tx,"root","heading","Dossier heading","# Courtyard dossier\n**05 / Nested composition**",flow(),{fontSize:21,color:palette.ink});
      container(tx,"root","row","Horizontal study row",horizontal(12,16),{x:{mode:"available"},y:{mode:"auto"}},flow(),palette.paper);
      container(tx,"row","left-flow","Narrative column",vertical(10,8),{x:{mode:"available"},y:{mode:"auto"}},flow(fill(),fit()));
      txt(tx,"left-flow","narrative","Narrative","## Spatial intent\nA connected garden sits between the two wings.\n\nReparent this text or duplicate a raster block to test shared resources.",flow(),{fontSize:15});
      img(tx,"left-flow","image-a","Study A",a,flow(fill(),fixed(180)));
      container(tx,"row","right-grid","Nested comparison grid",{type:"grid",columns:2,rows:2,gap:8,padding:12},dims(420,300),flow(fixed(420),fixed(300)));
      drawing(tx,"right-grid","plan","Plan",plan,grid(1,1,2,1));
      img(tx,"right-grid","image-b","Study B",b,grid(1,2));
      img(tx,"right-grid","image-shared","Shared Study A",a,grid(2,2));
      container(tx,"root","free-board","Nested freeform study",{type:"freeform",padding:12},{x:{mode:"unbounded"},y:{mode:"auto"}},flow(),palette.paper);
      drawing(tx,"free-board","section","Section",section,free(-40,10,320,150));
      txt(tx,"free-board","movable","Movable note","**Reparent me**\nMove into the narrative column or duplicate.",free(310,50,210,100),{color:palette.accent});
    });
  }else throw Error("Unknown demo "+key);
  return finish(out);
}
const keys=["01-text-note","02-moodboard","03-architectural-sheet","04-paged-notebook","05-mixed-composition"];
async function generateDemos(){
  const files=[];
  for(const key of keys){
    const {engine,registry}=await makeDemo(key);
    try{
      for(const format of (key==="01-text-note"||key==="05-mixed-composition"||key==="04-paged-notebook"?["html","json"]:["html"])){
        const encoded=await encodeDocument(engine,registry,format);
        files.push({name:key+"."+format,text:encoded.text});
      }
    }finally{engine.dispose();}
  }
  return files;
}
export { keys, makeDemo, generateDemos, syntheticRaster };
