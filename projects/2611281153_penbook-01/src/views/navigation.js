import { invariant } from '../core/json.js';
import { clamp, px } from '../render/style.js';

// The view owns camera/page session state only. The renderer owns the authored composition.
function zoomAt(camera, factor, x, y) {
  const scale=clamp(camera.scale*factor,0.05,16), ratio=scale/camera.scale;
  return {scale,x:x-(x-camera.x)*ratio,y:y-(y-camera.y)*ratio};
}
function screenToDocument(camera,x,y,origin={x:0,y:0}){
  return {x:(x-camera.x)/camera.scale+origin.x,y:(y-camera.y)/camera.scale+origin.y};
}
function fitCamera(width,height,contentWidth,contentHeight,padding=32){
  const scale=clamp(Math.min(Math.max(1,width-2*padding)/Math.max(1,contentWidth),
    Math.max(1,height-2*padding)/Math.max(1,contentHeight)),0.05,16);
  return {scale,x:(width-contentWidth*scale)/2,y:(height-contentHeight*scale)/2};
}
function fixedPages(root){
  return root.children.filter(b=>b.kind==="container"&&b.extent.x.mode==="fixed"&&b.extent.y.mode==="fixed");
}

const viewVisuals={
  scroll:{
    enter(view){view.viewport.style.overflow="auto";view.stage.style.position="relative";view.stage.style.transform="";view.stage.style.minWidth="100%";view.stage.style.width="100%";view.stage.style.height="100%";},
    update(){},
    exit(){}
  },
  canvas:{
    enter(view){view.viewport.style.overflow="hidden";view.stage.style.position="absolute";view.stage.style.left="0px";view.stage.style.top="0px";view.stage.style.minWidth="0";view.stage.style.width="100%";view.stage.style.height="100%";this.update(view);},
    update(view){const c=view.camera;view.stage.style.transform="translate("+px(c.x)+","+px(c.y)+") scale("+c.scale+")";},
    exit(view){view.stage.style.left="";view.stage.style.top="";}
  },
  paged:{
    enter(view){view.viewport.style.overflow="auto";view.stage.style.position="relative";view.stage.style.transform="";view.stage.style.minWidth="100%";view.stage.style.width="100%";view.stage.style.height="100%";},
    update(view){
      // Hide sibling pages as a view-only operation. No root or block structure is rewritten.
      const pages=fixedPages(view.engine.document.root);
      view.page=clamp(view.page,0,Math.max(0,pages.length-1));
      const selected=pages[view.page];
      for(const child of view.engine.document.root.children){
        const node=view.renderer.node(child.id);
        if(node)node.hidden=!!selected&&child.id!==selected.id;
      }
    },
    exit(view){for(const child of view.engine.document.root.children){const node=view.renderer.node(child.id);if(node)node.hidden=false;}}
  }
};

class Navigator {
  #registry;#visual;#drag;#listeners=[];#mode;#disposed=false;
  constructor({engine,registry,renderer,viewport,stage,view="scroll"}){
    this.engine=engine;this.renderer=renderer;this.viewport=viewport;this.stage=stage;this.#registry=registry;
    this.camera={scale:1,x:0,y:0};this.page=0;this.onChange=null;
    this.viewport.classList.add("pb-viewport");this.stage.classList.add("pb-stage");
    const on=(type,fn,opts)=>{viewport.addEventListener(type,fn,opts);this.#listeners.push(()=>viewport.removeEventListener(type,fn,opts));};
    on("wheel",e=>{
      if(this.#mode!=="canvas")return;e.preventDefault();
      const rect=viewport.getBoundingClientRect();
      this.camera=zoomAt(this.camera,Math.exp(-e.deltaY*0.0015),e.clientX-rect.left,e.clientY-rect.top);this.refresh();
    },{passive:false});
    on("pointerdown",e=>{
      if(this.#mode!=="canvas"||!(e.button===1||(e.button===0&&(e.altKey||e.target===viewport||e.target===stage))))return;
      e.preventDefault();this.#drag={id:e.pointerId,x:e.clientX,y:e.clientY};viewport.setPointerCapture?.(e.pointerId);
    });
    on("pointermove",e=>{
      if(!this.#drag||this.#drag.id!==e.pointerId)return;
      this.pan(e.clientX-this.#drag.x,e.clientY-this.#drag.y);this.#drag.x=e.clientX;this.#drag.y=e.clientY;
    });
    const stop=e=>{if(this.#drag?.id===e.pointerId){this.#drag=null;if(viewport.hasPointerCapture?.(e.pointerId))viewport.releasePointerCapture(e.pointerId);}};
    on("pointerup",stop);on("pointercancel",stop);on("lostpointercapture",stop);
    this.setView(view);
  }
  get mode(){return this.#mode;}
  get pageCount(){return fixedPages(this.engine.document.root).length;}
  setView(id){
    invariant(!this.#disposed,"view","disposed");
    const definition=this.#registry.require("view",id);
    invariant(definition.visual,"view","navigation implementation unavailable");
    this.#visual?.exit(this);
    if(this.#drag&&this.viewport.hasPointerCapture?.(this.#drag.id))this.viewport.releasePointerCapture(this.#drag.id);
    this.#drag=null;this.#mode=id;this.#visual=definition.visual;
    this.viewport.scrollLeft=0;this.viewport.scrollTop=0;this.#visual.enter(this);this.refresh();this.renderer.measure();
  }
  refresh(){this.#visual?.update(this);this.onChange?.();}
  pan(dx,dy){this.camera={...this.camera,x:this.camera.x+dx,y:this.camera.y+dy};this.refresh();}
  zoom(factor,x=this.viewport.clientWidth/2,y=this.viewport.clientHeight/2){this.camera=zoomAt(this.camera,factor,x,y);this.refresh();}
  reset(){this.camera={scale:1,x:0,y:0};this.viewport.scrollLeft=0;this.viewport.scrollTop=0;this.refresh();}
  fit(){
    const root=this.renderer.element;if(!root)return;
    this.camera=fitCamera(this.viewport.clientWidth,this.viewport.clientHeight,root.offsetWidth,root.offsetHeight);this.refresh();
  }
  toDocument(clientX,clientY){
    const root=this.renderer.contentNode(this.engine.document.root.id);
    if(!root)return {x:0,y:0};
    const rect=root.getBoundingClientRect(),scale=this.#mode==="canvas"?this.camera.scale:1;
    const bounds=this.renderer.bounds(this.engine.document.root.id)||{x:0,y:0};
    const pad=this.engine.document.root.layout.padding||0;
    const origin=this.engine.document.root.layout.type==="freeform"?{x:bounds.x-pad,y:bounds.y-pad}:{x:0,y:0};
    return {x:(clientX-rect.left)/scale-root.clientLeft+origin.x,y:(clientY-rect.top)/scale-root.clientTop+origin.y};
  }
  goTo(index){this.page=clamp(Math.round(index),0,Math.max(0,this.pageCount-1));this.refresh();}
  dispose(){if(this.#disposed)return;if(this.#drag&&this.viewport.hasPointerCapture?.(this.#drag.id))this.viewport.releasePointerCapture(this.#drag.id);this.#drag=null;this.#visual?.exit(this);this.#listeners.forEach(fn=>fn());this.#listeners=[];this.#disposed=true;}
}

export { zoomAt, screenToDocument, fitCamera, fixedPages, viewVisuals, Navigator };
