import { invariant, record, identifier } from '../core/json.js';
import { safeColor, placeholder } from '../render/style.js';
import { renderMarkdown } from './markdown.js';
import { sanitizeSvg } from './svg.js';
import { editText, editImage, editSvg } from './editors.js';

const IMAGE_MIMES=new Set(["image/png","image/jpeg","image/webp","image/gif","image/avif","image/bmp"]);
const fitValues=["contain","cover","fill"];
const fitProperty={type:"enum",options:fitValues};
const fitCheck=(properties,path)=>invariant(fitValues.includes(properties.fit),path+".fit","invalid fit");
const textCheck=(value,path)=>invariant(typeof value==="string",path,"expected string");

// Every module exposes the same DOM presentation mount/update/unmount path.
// Stage 03 will layer editing on top; Stage 05 will reuse it with an export asset resolver.
const textModule={
  id:"text",createEditor:editText,defaultData:{markdown:""},defaultProperties:{fontSize:15,color:"#252525"},
  properties:{fontSize:{type:"number",min:8,max:128},color:{type:"color"}},
  validate({data,properties,path}){
    record(data,path+".data");textCheck(data.markdown,path+".markdown");
    invariant(data.markdown.length<=1_000_000,path,"Markdown length limit");
    invariant(Number.isFinite(properties.fontSize)&&properties.fontSize>=8&&properties.fontSize<=128,path,"invalid font size");
    invariant(!!safeColor(properties.color),path,"invalid text color");
  },
  mount(host,context){const el=host.ownerDocument.createElement("div");el.className="pb-text";host.append(el);this.update(el,context);return el;},
  update(el,context){
    el.style.fontSize=context.properties.fontSize+"px";el.style.color=safeColor(context.properties.color);
    el.replaceChildren(renderMarkdown(el.ownerDocument,context.data.markdown));
  },
  unmount(){},
  renderPresentation(host,context){return this.mount(host,context);}
};
const imageModule={
  id:"image",createEditor:editImage,defaultData:{resourceId:null,alt:"",caption:""},defaultProperties:{fit:"contain"},
  properties:{fit:fitProperty},
  validate({data,properties,path}){
    record(data,path+".data");if(data.resourceId!==null)identifier(data.resourceId,path+".resourceId");
    textCheck(data.alt,path+".alt");textCheck(data.caption,path+".caption");fitCheck(properties,path);
  },
  references({data}){return {resources:data.resourceId===null?[]:[data.resourceId]};},
  validateResources({data,resources,path}){
    if(data.resourceId!==null&&Object.hasOwn(resources,data.resourceId))invariant(IMAGE_MIMES.has(resources[data.resourceId].mime),path,"unsupported raster image MIME");
  },
  mount(host,context){
    const doc=host.ownerDocument,figure=doc.createElement("figure"),image=doc.createElement("img"),caption=doc.createElement("figcaption");
    figure.className="pb-image";figure.append(image,caption);host.append(figure);
    const state={figure,image,caption,id:undefined,lease:null};
    this.update(state,context);return state;
  },
  update(state,context){
    const {resourceId,alt,caption}=context.data;
    if(state.id!==resourceId){
      state.lease?.release();state.lease=null;state.image.removeAttribute("src");state.id=resourceId;
      if(resourceId!==null&&IMAGE_MIMES.has(context.resourceInfo(resourceId).mime)){
        state.lease=context.acquireResourceUrl(resourceId);state.image.setAttribute("src",state.lease.url);
      }
    }
    state.image.alt=alt||"Image";state.image.style.objectFit=context.properties.fit;
    state.image.hidden=resourceId===null;state.caption.hidden=!caption;
    state.caption.textContent=caption;state.figure.setAttribute("aria-label",alt||"Image block");
    if(resourceId===null&&!caption){state.caption.hidden=false;state.caption.textContent="No image selected";}
  },
  unmount(state){state.lease?.release();state.lease=null;},
  renderPresentation(host,context){return this.mount(host,context);}
};
const svgModule={
  id:"svg",createEditor:editSvg,
  validateSource({data,properties,doc}){sanitizeSvg(doc,data.svg,properties.fit);},
  defaultData:{svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150"></svg>'},
  defaultProperties:{fit:"contain"},properties:{fit:fitProperty},
  validate({data,properties,path}){
    record(data,path+".data");textCheck(data.svg,path+".svg");
    invariant(data.svg.length<=2_000_000,path,"SVG length limit");fitCheck(properties,path);
  },
  mount(host,context){const el=host.ownerDocument.createElement("div");el.className="pb-svg";host.append(el);this.update(el,context);return el;},
  update(el,context){
    try {
      const {node,removed}=sanitizeSvg(el.ownerDocument,context.data.svg,context.properties.fit);
      el.replaceChildren(node);
      if(removed)el.dataset.sanitized=String(removed);else delete el.dataset.sanitized;
    }catch(error){el.replaceChildren(placeholder(el.ownerDocument,"SVG unavailable: "+error.message));delete el.dataset.sanitized;}
  },
  unmount(){},
  renderPresentation(host,context){return this.mount(host,context);}
};

function registerContent(registry) {
  return registry.register("content",textModule).register("content",imageModule).register("content",svgModule);
}
async function importImage(engine, blockId, file) {
  invariant(engine.block(blockId).type==="image","image","target is not an image block");
  invariant(IMAGE_MIMES.has(file.type),"image","unsupported raster image MIME");
  const bytes=await file.arrayBuffer();
  invariant(engine.block(blockId).type==="image","image","target changed while reading the file");
  return engine.context(blockId).commit("Import image",(payload,services)=>{
    payload.data.resourceId=services.importResource(bytes,file.type);
    if(!payload.data.alt)payload.data.alt=file.name||"Image";
  });
}

export { IMAGE_MIMES, textModule, imageModule, svgModule, registerContent, importImage };
