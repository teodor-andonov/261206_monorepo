import { invariant } from '../core/json.js';
import { validateDocument } from '../core/model.js';
import { Engine } from '../core/engine.js';
import { Renderer } from '../render/renderer.js';
import { presentationCSS, installStyles } from '../render/style.js';
import { safeScriptJSON, toBase64, encodePayloads, reconstruct, validateInput } from './resources.js';

function escapeHtml(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

// Fixed trusted code, no interpolated source strings. Only the raster elements
// that the generated projection references receive resource URLs.
const ASSET_RESOLVER='(()=>{const source=JSON.parse(document.getElementById("document-source").textContent);const payloads=JSON.parse(document.getElementById("document-resources").textContent);const urls=new Map();for(const image of document.querySelectorAll("img[data-pb-resource]")){const id=image.dataset.pbResource;const meta=Object.hasOwn(source.resources,id)?source.resources[id]:null;if(!meta||!Object.hasOwn(payloads,id)||!/^image\\/(png|jpeg|webp|gif|avif|bmp)$/.test(meta.mime))continue;if(!urls.has(id))urls.set(id,"data:"+meta.mime+";base64,"+payloads[id]);image.addEventListener("load",()=>image.dataset.pbLoaded="true",{once:true});image.src=urls.get(id);}})();';

function selectCSS(host){
  return presentationCSS.split("\n").filter(line=>{
    if(line.startsWith(".pb-image"))return !!host.querySelector(".pb-image");
    if(line.startsWith(".pb-svg"))return !!host.querySelector(".pb-svg");
    if(line.startsWith(".pb-text"))return !!host.querySelector(".pb-text");
    return !line.startsWith(".pb-viewport")&&!line.startsWith(".pb-stage{");
  }).join("\n");
}
function assertProjection(host,urls){
  // Only trusted registered modules generate this DOM. Additional static output
  // guard catches accidental active markup from a newly registered module.
  for(const node of host.querySelectorAll("*")){
    invariant(!["script","iframe","object","embed","link","meta","base","form","input","button","video","audio","source","foreignObject","style","animate","set"].includes(node.localName),"presentation","unsupported active element "+node.localName);
    for(const a of [...node.attributes]){
      const name=a.name.toLowerCase(),value=a.value;
      invariant(!name.startsWith("on")&&name!=="srcdoc"&&name!=="srcset"&&name!=="ping","presentation","unsupported active attribute "+name);
      if(name==="src"){
        invariant(node.localName==="img"&&urls.has(value),"presentation","unexpected image source");
        node.removeAttribute(a.name);node.setAttribute("data-pb-resource",urls.get(value));
      }else if(name==="href"||name==="xlink:href"){
        invariant(node.localName==="a"&&/^(https?:\/\/|mailto:)/i.test(value),"presentation","unsupported link");
      }else if(name==="style"){
        invariant(!/url\s*\(|@import|expression\s*\(/i.test(value),"presentation","unsupported style resource");
      }
    }
  }
}
async function renderProjection({document:source,resources,registry,dom=globalThis.document}){
  invariant(dom?.body,"HTML","browser DOM required for presentation");
  const engine=new Engine({document:source,resources,registry});
  const host=dom.createElement("div"),urls=new Map();
  Object.assign(host.style,{position:"fixed",left:"-20000px",top:"0",width:"1000px",height:"800px",visibility:"hidden",pointerEvents:"none",color:"#252525",font:"13px system-ui,sans-serif"});
  dom.body.append(host);installStyles(dom);
  let renderer;
  try{
    renderer=new Renderer({engine,registry,host,mode:"presentation",rootSize:{x:true,y:true},observe:false,onResourceUrl:(id,url)=>urls.set(url,id)});
    renderer.render();
    // Image intrinsic sizes are needed for freeform measurement. Decode original
    // local blobs before freezing the generated projection. Corrupt rasters remain
    // visible as broken images rather than silently losing their bytes.
    await Promise.allSettled([...host.querySelectorAll("img[src]")].map(img=>img.decode()));
    renderer.measure();
    const clone=host.cloneNode(true);assertProjection(clone,urls);
    return {markup:clone.innerHTML,css:selectCSS(clone),usesImages:!!clone.querySelector("img[data-pb-resource]")};
  }finally{renderer?.dispose();host.remove();engine.dispose();}
}
function extractHTML(text,dom=globalThis.document){
  validateInput(text);invariant(dom?.createElement,"HTML","browser DOM required");
  // The template contents are inert: no connection to a live document, no
  // execution of scripts and no network loading of imported images.
  const t=dom.createElement("template");t.innerHTML=text;
  const one=(id,required)=>{
    const nodes=t.content.querySelectorAll('[id="'+id+'"]');
    invariant(nodes.length<2,"HTML","duplicate "+id);
    if(!nodes.length){invariant(!required,"HTML","missing authoritative "+id);return undefined;}
    const el=nodes[0];invariant(el.localName==="script"&&el.getAttribute("type")==="application/json","HTML","invalid "+id+" marker");
    return JSON.parse(el.textContent);
  };
  const payloads=one("document-resources",false);
  return {document:one("document-source",true),payloads:payloads===undefined?{}:payloads};
}
const htmlFormat={
  id:"html",extension:".html",mime:"text/html",
  async encode(context){
    const {document:source,resources,registry}=context;
    validateDocument(source,registry,resources);
    const payloads=encodePayloads(source,resources);
    const projection=await renderProjection(context);
    const hash=projection.usesImages?toBase64(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(ASSET_RESOLVER)))):null;
    const policy="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src "+(hash?"'sha256-"+hash+"'":"'none'")+"; base-uri 'none'; form-action 'none'; object-src 'none'";
    const text=[
      "<!doctype html>","<!-- Penbook editable HTML · format 1. The JSON source is authoritative; generated presentation is refreshed on save. -->",
      '<html lang="en"><head><meta charset="utf-8">',
      '<meta http-equiv="Content-Security-Policy" content="'+escapeHtml(policy)+'">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      "<title>"+escapeHtml(source.title)+"</title>",
      '<script type="application/json" id="document-source">\n'+safeScriptJSON(source)+"\n</script>",
      ...(Object.keys(payloads).length?['<script type="application/json" id="document-resources">\n'+safeScriptJSON(payloads)+"\n</script>"]:[]),
      "<style>html,body{margin:0;min-height:100%;font:13px system-ui,sans-serif;color:#252525;background:#fff}main{position:relative;width:100%;height:100vh;box-sizing:border-box}"+projection.css+"</style>",
      '</head><body><main id="document-presentation">',projection.markup,"</main>",
      ...(projection.usesImages?["<script>"+ASSET_RESOLVER+"</script>"]:[]),"</body></html>\n"
    ].join("\n");
    validateInput(text);return text;
  },
  decode(text,{registry,dom=globalThis.document}){
    const {document,payloads}=extractHTML(text,dom);return reconstruct(document,payloads,registry);
  }
};
export { htmlFormat, extractHTML, renderProjection, ASSET_RESOLVER };
