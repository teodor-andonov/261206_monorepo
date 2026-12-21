import { freeGesture } from './operations.js';

class Gestures {
  constructor(session,viewport){
    this.session=session;this.viewport=viewport;this.drag=null;
    this.onDown=e=>this.down(e);this.onMove=e=>this.move(e);this.onUp=e=>this.up(e);
    this.onCancel=e=>this.cancel();
    viewport.addEventListener("pointerdown",this.onDown);
    viewport.addEventListener("pointermove",this.onMove);
    viewport.addEventListener("pointerup",this.onUp);
    viewport.addEventListener("pointercancel",this.onCancel);
    viewport.addEventListener("lostpointercapture",this.onCancel);
  }
  down(e){
    const s=this.session;
    if(s.preview||s.mode!=="composition"||e.button!==0||e.altKey)return;
    const node=e.target.closest("[data-block-id]");if(!node)return;
    e.preventDefault();
    const id=node.dataset.blockId;
    if(e.shiftKey||!s.selection.ids.includes(id)){if(!s.select(id,e.shiftKey))return;}
    if(e.shiftKey||s.selection.locked||s.selection.parent?.layout.type!=="freeform")return;
    const resize=e.target.closest("[data-resize-handle]")!==null;
    const entries=s.selection.entries;
    // Rotated blocks/ancestors have a transformed local basis; numeric controls remain available.
    if(entries.some(({block})=>block.placement.byLayout.freeform.rotation)||s.rotatedAncestor(id))return;
    const items=entries.map(({block})=>{
      const el=s.renderer.node(block.id),p=block.placement.byLayout.freeform;
      return {id:block.id,x:p.x,y:p.y,width:el.offsetWidth,height:el.offsetHeight,el,transform:el.style.transform,outline:el.style.outline};
    });
    this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,items,resize,dx:0,dy:0,scale:s.nav.mode==="canvas"?s.nav.camera.scale:1,source:s.engine.document};
    // Synthetic test events do not have an active native pointer ID.
    if(e.isTrusted)this.viewport.setPointerCapture?.(e.pointerId);
  }
  move(e){
    const d=this.drag;if(!d||d.id!==e.pointerId)return;
    d.dx=(e.clientX-d.x)/d.scale;d.dy=(e.clientY-d.y)/d.scale;
    for(const i of d.items){
      if(d.resize){i.el.style.outline="2px dashed var(--accent)";i.el.style.setProperty("--pb-gesture-w",Math.max(8,i.width+d.dx)+"px");i.el.style.setProperty("--pb-gesture-h",Math.max(8,i.height+d.dy)+"px");i.el.classList.add("gesture-resize");}
      else i.el.style.transform="translate("+d.dx+"px,"+d.dy+"px)";
    }
  }
  restore(){
    const d=this.drag;if(!d)return null;this.drag=null;
    for(const i of d.items){i.el.style.transform=i.transform;i.el.style.outline=i.outline;i.el.classList.remove("gesture-resize");i.el.style.removeProperty("--pb-gesture-w");i.el.style.removeProperty("--pb-gesture-h");}
    if(this.viewport.hasPointerCapture?.(d.id))this.viewport.releasePointerCapture(d.id);
    return d;
  }
  up(e){
    if(this.drag?.id!==e.pointerId)return;
    const d=this.restore();
    if(!d||d.source!==this.session.engine.document||Math.abs(d.dx)+Math.abs(d.dy)<2)return;
    this.session.change(d.resize?"Resize blocks":"Move blocks",tx=>freeGesture(tx,d.items,d.dx,d.dy,d.resize));
  }
  cancel(){this.restore();}
  dispose(){this.cancel();for(const [name,fn] of [["pointerdown",this.onDown],["pointermove",this.onMove],["pointerup",this.onUp],["pointercancel",this.onCancel],["lostpointercapture",this.onCancel]])this.viewport.removeEventListener(name,fn);}
}

export { Gestures };
