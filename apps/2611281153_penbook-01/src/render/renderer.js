import { invariant } from '../core/json.js';
import { effectiveCommon } from '../core/model.js';
import { applyStyles, installStyles, placeholder } from './style.js';
import { containerBox } from '../layouts/render.js';

function signature(value){return JSON.stringify(value);}

// Presentation never receives authoring commands or the transaction/commit service.
function presentationContext(context,onResourceUrl){
  return Object.freeze({
    id:context.id,type:context.type,data:context.data,properties:context.properties,
    storedProperties:context.storedProperties,
    resourceInfo:context.resourceInfo,readResource:context.readResource,
    acquireResourceUrl:id=>{const lease=context.acquireResourceUrl(id);onResourceUrl?.(id,lease.url);return lease;}
  });
}

class Renderer {
  #engine; #registry; #host; #doc; #entries=new Map(); #roots=[]; #observer; #scheduled=false; #disposed=false;
  #mode; #rootSize; #onResourceUrl; #pendingFrame=null; #measurements=new Map();
  constructor({engine,registry,host,mode="editor",rootSize={x:true,y:false},observe=true,installCSS=true,onResourceUrl}){
    this.#engine=engine;this.#registry=registry;this.#host=host;this.#doc=host.ownerDocument;
    this.#mode=mode;this.#rootSize=rootSize;this.#onResourceUrl=onResourceUrl;
    if(installCSS)installStyles(this.#doc);
    const Observer=this.#doc.defaultView?.ResizeObserver;
    if(observe&&Observer)this.#observer=new Observer(()=>this.#schedule());
  }
  get element(){return this.#roots[0]?.outer||null;}
  get count(){return this.#entries.size;}
  node(id){return this.#entries.get(id)?.outer||null;}
  contentNode(id){return this.#entries.get(id)?.inner||null;}
  bounds(id){return this.#measurements.get(id)||null;}
  // Transient editor draft: reuse the module visual update, never change the model.
  previewData(id,data){
    invariant(this.#mode==="editor","renderer","drafts are editor-only");
    const e=this.#entries.get(id);
    if(!e?.module?.update)return;
    const context=this.#engine.context(id);
    e.signature=null; // next committed reconciliation must restore the authoritative data
    e.module.update(e.state,{...presentationContext(context),data});
    this.measure();
  }
  #schedule(){
    if(this.#disposed||this.#scheduled)return;
    this.#scheduled=true;
    const win=this.#doc.defaultView;
    const callback=()=>{this.#scheduled=false;this.#pendingFrame=null;if(!this.#disposed)this.measure();};
    if(win?.requestAnimationFrame)this.#pendingFrame=win.requestAnimationFrame(callback);
    else queueMicrotask(callback);
  }
  #create(block){
    const outer=this.#doc.createElement("div"),inner=this.#doc.createElement("div");
    outer.className="pb-block";outer.dataset.blockId=block.id;
    inner.className=block.kind==="container"?"pb-container":"pb-content";
    outer.append(inner);
    const entry={id:block.id,kind:block.kind,type:block.type,outer,inner,outerStyles:{},innerStyles:{},signature:null,
      module:null,state:null,children:[],origin:{x:0,y:0},box:null,block:null};
    this.#entries.set(block.id,entry);this.#observer?.observe(outer);
    return entry;
  }
  #remove(entry){
    entry.module?.unmount?.(entry.state);
    this.#observer?.unobserve(entry.outer);entry.outer.remove();this.#entries.delete(entry.id);this.#measurements.delete(entry.id);
  }
  #ensure(block){
    let entry=this.#entries.get(block.id);
    if(entry&&(entry.kind!==block.kind||entry.type!==block.type)){
      this.#remove(entry);entry=null;
    }
    return entry||this.#create(block);
  }
  #setContent(entry,block,allocation){
    const module=this.#registry.get("content",block.type);
    const scoped=module?this.#engine.context(block.id):null;
    const context=scoped&&this.#mode==="presentation"?presentationContext(scoped,this.#onResourceUrl):scoped;
    const mount=module&&(this.#mode==="presentation"?(module.renderPresentation||module.mount):module.mount);
    const props=module?context.properties:block.properties;
    const key=signature([block.data,props]);
    entry.innerStyles=applyStyles(entry.inner,{
      width:allocation.x.definite?"100%":"auto",
      height:allocation.y.definite?"100%":"max-content",
      maxWidth:"100%",
      boxSizing:"border-box"
    },entry.innerStyles);
    if(entry.signature===key)return;
    if(!module||typeof mount!=="function"){
      entry.inner.replaceChildren(placeholder(this.#doc,"Unsupported content: "+block.type));
    }else if(entry.module===module&&module.update){
      module.update(entry.state,context);
    }else{
      entry.module?.unmount?.(entry.state);entry.inner.replaceChildren();
      entry.state=mount.call(module,entry.inner,context);
      entry.module=module;
    }
    entry.signature=key;
  }
  #placeOrder(host,entries){
    // Preserve mounted nodes; moving a DOM child is only necessary when its actual order changes.
    let cursor=host.firstChild;
    for(const entry of entries){
      if(entry.outer===cursor)cursor=cursor.nextSibling;
      else host.insertBefore(entry.outer,cursor);
    }
  }
  #renderBlock(block,allocation,outerStyle,seen){
    const entry=this.#ensure(block);seen.add(block.id);entry.block=block;entry.allocation=allocation;
    entry.outerStyles=applyStyles(entry.outer,outerStyle,entry.outerStyles);
    entry.outer.dataset.kind=block.kind;
    if(block.kind==="content"){this.#setContent(entry,block,allocation);entry.children=[];return entry;}
    const definition=this.#registry.require("layout",block.layout.type),visual=definition.visual;
    invariant(visual&&typeof visual.child==="function",block.id,"layout renderer unavailable");
    const box=containerBox(block,allocation,block.placement===null);
    entry.box=box;entry.visual=visual;
    if(!visual.bounds){this.#measurements.delete(block.id);entry.origin={x:0,y:0};}
    const context={definite:box.definite,origin:entry.origin};
    const style={...box.styles,...visual.container(block,context)};
    // Measured auto/freeform dimensions survive ordinary reconciliation until the next measurement.
    const cached=this.#measurements.get(block.id);
    if(visual.bounds&&cached){
      if(!box.definite.x)style.width=cached.width+"px";
      if(!box.definite.y)style.height=cached.height+"px";
    }
    entry.innerStyles=applyStyles(entry.inner,style,entry.innerStyles);
    const children=block.children.map(child=>{
      const childBox=visual.child(child,block,context);
      return this.#renderBlock(child,childBox.allocation,childBox.styles,seen);
    });
    entry.children=children;this.#placeOrder(entry.inner,children);
    return entry;
  }
  render(){
    invariant(!this.#disposed,"renderer","disposed");
    const root=this.#engine.document.root,seen=new Set();
    const allocation={x:{definite:this.#rootSize.x},y:{definite:this.#rootSize.y}};
    const entry=this.#renderBlock(root,allocation,{position:"relative",width:"max-content",height:"max-content",
      minWidth:"0",minHeight:"0",display:effectiveCommon(root).visible?"block":"none"},seen);
    if(root.extent.x.mode==="available"&&allocation.x.definite){
      entry.outerStyles=applyStyles(entry.outer,{...entry.outerStyles,width:"100%"},entry.outerStyles);
    }
    if(root.extent.y.mode==="available"&&allocation.y.definite){
      entry.outerStyles=applyStyles(entry.outer,{...entry.outerStyles,height:"100%"},entry.outerStyles);
    }
    this.#roots=[entry];this.#placeOrder(this.#host,this.#roots);
    for(const [id,old] of [...this.#entries])if(!seen.has(id))this.#remove(old);
    this.measure();
    return entry.outer;
  }
  measure(){
    if(this.#disposed)return;
    // Postorder: nested auto boards settle before their parent bounds are measured.
    const visit=entry=>{
      if(entry.outer.hidden||entry.block.common.visible===false)return;
      for(const child of entry.children)visit(child);
      if(!entry.visual?.bounds||entry.kind!=="container")return;
      const parent=entry.block;
      const items=entry.children.map(child=>({
        ...child.block.placement.byLayout[parent.layout.type],visible:child.block.common.visible!==false,
        width:child.outer.offsetWidth,height:child.outer.offsetHeight
      }));
      const bounds=entry.visual.bounds(items,entry.box.definite,parent.layout.padding||0);
      const next={...entry.innerStyles};
      if(!entry.box.definite.x)next.width=bounds.width+"px";
      if(!entry.box.definite.y)next.height=bounds.height+"px";
      entry.innerStyles=applyStyles(entry.inner,next,entry.innerStyles);
      entry.origin={x:bounds.x,y:bounds.y};
      this.#measurements.set(entry.id,bounds);
      for(const child of entry.children){
        const box=entry.visual.child(child.block,parent,{definite:entry.box.definite,origin:entry.origin});
        child.outerStyles=applyStyles(child.outer,box.styles,child.outerStyles);
      }
    };
    for(const root of this.#roots)visit(root);
  }
  dispose(){
    if(this.#disposed)return;
    this.#disposed=true;this.#observer?.disconnect();
    if(this.#pendingFrame!==null)this.#doc.defaultView?.cancelAnimationFrame?.(this.#pendingFrame);
    for(const entry of [...this.#entries.values()])this.#remove(entry);
    this.#roots=[];
  }
}

export { Renderer, presentationContext };
