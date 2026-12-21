import { createRegistry, Engine, makeDocument, makeContainer, makeContent, encodeDocument, decodeDocument, newFromPreset, builtins, indexBlocks } from '../src/index.js';
import { note, board, sheet, pages } from './fixtures/spatial.js';
import { addPage, normalizePreset, templateFromBlock } from '../src/presets/config.js';
import { insertionOptions } from '../src/ui/operations.js';
import { toBase64 } from '../src/formats/resources.js';

const results=[];
function check(ok,message){if(!ok)throw Error(message);}
async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.stack||e.message});}}
function emit(name,html){const el=document.createElement("pre");el.dataset.file=name;el.textContent=toBase64(new TextEncoder().encode(html));document.getElementById("files").append(el);}
function parsed(text){const t=document.createElement("template");t.innerHTML=text;return t.content;}
let imageHTML;
await test("HTML source and resource roundtrip, binary stored once, generated markup shares image IDs",async()=>{
  const {engine,registry}=note();
  const encoded=await encodeDocument(engine,registry,"html"),html=encoded.text,t=parsed(html);
  const id=engine.block("image").data.resourceId,bytes=engine.readResource(id),base64=toBase64(bytes);
  check(html.split(base64).length===2,"binary duplicated");
  check(t.querySelectorAll("img[data-pb-resource]").length===2,"resource bindings absent");
  check([...t.querySelectorAll("img")].every(img=>img.dataset.pbResource===id&&!img.hasAttribute("src")),"resource source duplicated");
  const decoded=await decodeDocument(html,createRegistry(),"html");
  check(JSON.stringify(decoded.document)===JSON.stringify(engine.document),"source changed");
  check(toBase64(decoded.resources.read(id))===base64,"bytes changed");
  check(t.querySelector("h1")?.textContent==="Penbook foundation"&&t.querySelector("svg path"),"semantic projection missing");
  check(!t.querySelector("#shell")&&!html.includes("src/ui/"),"editor runtime leaked");
  imageHTML=html;emit("embedded.html",html);engine.dispose();
});
await test("source-only edit leaves old projection until regeneration; missing projection reconstructs",async()=>{
  check(imageHTML,"missing first fixture");
  const t=parsed(imageHTML),source=t.querySelector("#document-source"),value=JSON.parse(source.textContent);
  value.root.children[0].data.markdown="# Regenerated heading";
  const edited=imageHTML.replace(source.textContent,"\n"+JSON.stringify(value,null,2)+"\n");
  check(parsed(edited).querySelector("h1").textContent==="Penbook foundation","projection was rewritten");
  const registry=createRegistry(),decoded=await decodeDocument(edited,registry,"html"),engine=new Engine({registry,...decoded});
  const output=await encodeDocument(engine,registry,"html");
  check(parsed(output.text).querySelector("h1").textContent==="Regenerated heading","source regeneration failed");
  const stripped=edited.replace(/<main id="document-presentation">[\s\S]*?<\/main>/,"<main>Corrupted projection</main>");
  const recovered=await decodeDocument(stripped,createRegistry(),"html");
  check(recovered.document.root.children[0].data.markdown==="# Regenerated heading","projection used as authority");
  emit("regenerated.html",output.text);engine.dispose();
});
await test("script-closing strings are escaped; imported arbitrary markup inert; missing source rejected",async()=>{
  const {engine,registry}=note();
  const hostile='</script><img src="https://invalid.invalid/x" onerror="globalThis.penbookAttack=1"><script>globalThis.penbookAttack=1</script>';
  engine.context("heading").commit("Hostile literal",p=>{p.data.markdown=hostile;});
  const html=(await encodeDocument(engine,registry,"html")).text,t=parsed(html);
  check(!t.querySelector("img[onerror]"),"unsafe projection");
  const manipulated=html.replace("</body>","<script>globalThis.penbookAttack=1</script><img src='https://invalid.invalid/x' onerror='globalThis.penbookAttack=1'></body>");
  const decoded=await decodeDocument(manipulated,createRegistry(),"html");
  check(decoded.document.root.children[0].data.markdown===hostile&&!globalThis.penbookAttack,"source lost or import executed");
  for(const bad of [html.replace('id="document-source"','id="missing"'),html.replace('id="document-resources"','id="missing"'),html.replace('</head>','<script type="application/json" id="document-source">{}</script></head>')]){
    let rejected=false;try{await decodeDocument(bad,createRegistry(),"html");}catch{rejected=true;}check(rejected,"invalid HTML accepted");
  }
  engine.dispose();
});
await test("text-only HTML excludes executable runtime and unrelated module styles",async()=>{
  const registry=createRegistry(),root=makeContainer({children:[makeContent(registry,"text",{data:{markdown:"# Offline text\n\n**Portable** document"}})]}),engine=new Engine({registry,document:makeDocument({title:"Offline text",root})});
  const html=(await encodeDocument(engine,registry,"html")).text,t=parsed(html);
  check(t.querySelectorAll("script").length===1&&!t.querySelector("#document-resources"),"text runtime or resource section leaked");
  check(!html.includes(".pb-image")&&!html.includes(".pb-svg"),"unrelated module styles leaked");
  emit("text.html",html);engine.dispose();
});
await test("saved preset page template survives actual HTML encoding/reopening",async()=>{
  const {engine,registry}=pages(),html=(await encodeDocument(engine,registry,"html")).text;
  const r=createRegistry(),decoded=await decodeDocument(html,r,"html"),next=new Engine({registry:r,...decoded});
  const id=next.transact("Page",tx=>addPage(tx,next.document.preset,r,insertionOptions(tx.draft.root,"container"))).value;
  check(next.document.preset.view==="paged"&&next.block(id).extent.y.value===800,"preset or page template lost");
  check(next.block(id).children[0].id!==next.document.preset.templates.page.children[0].id,"template identity reused");
  emit("pages.html",html);engine.dispose();next.dispose();
});
await test("generic registration-only content renders and roundtrips without format adapter edits",async()=>{
  function registry(){
    const r=createRegistry();r.register("content",{id:"format-smoke",defaultData:{message:"Generic static output"},validate({data}){check(typeof data.message==="string","bad data");},
      mount(host,ctx){const el=document.createElement("p");el.textContent=ctx.data.message;host.append(el);return el;},
      renderPresentation(host,ctx){check(!ctx.commit,"presentation receives authoring service");return this.mount(host,ctx);}
    });return r;
  }
  const r=registry(),engine=new Engine({registry:r,document:makeDocument({root:makeContainer({children:[makeContent(r,"format-smoke")]})})});
  const html=(await encodeDocument(engine,r,"html")).text;
  check(parsed(html).querySelector(".pb-content p").textContent==="Generic static output","generic projection absent");
  for(const format of ["html","json"]){const encoded=await encodeDocument(engine,r,format),decoded=await decodeDocument(encoded.text,registry(),format);check(JSON.stringify(decoded.document)===JSON.stringify(engine.document),"generic source roundtrip");}
  engine.dispose();
});
await test("freeform and fixed grid share renderer on export, all pages visible",async()=>{
  for(const [name,fixture] of [["board",board],["sheet",sheet]]){
    const {engine,registry}=fixture(),html=(await encodeDocument(engine,registry,"html")).text,t=parsed(html);
    check(t.querySelectorAll("[data-block-id]").length===indexBlocks(engine.document).size,"missing block wrappers");
    if(name==="sheet")check(t.querySelector('[data-block-id="annotation"]').style.zIndex==="10","draw order lost");
    if(name==="board")check(t.querySelector('[data-block-id="negative"]').style.position==="absolute","freeform placement lost");
    emit(name+".html",html);engine.dispose();
  }
  check(document.querySelectorAll("body > div[style*='-20000px']").length===0,"export DOM leaked");
});
document.getElementById("results").textContent=results.map(r=>(r.pass?"PASS ":"FAIL ")+r.name+(r.error?" — "+r.error:"")).join("\n");
document.documentElement.dataset.formatResult=results.every(r=>r.pass)?"pass":"fail";
