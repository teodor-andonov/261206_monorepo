import { Renderer, Navigator, convertLayout } from '../index.js';
import { Selection } from './selection.js';
import { shiftOrder, stack, relocate, insertionOptions } from './operations.js';
import { renderInspector } from './inspector.js';
import { Gestures } from './gestures.js';
import { element } from '../content/editors.js';
import { fixedPages } from '../views/navigation.js';
import { normalizePreset, validateConfiguration, creationOptions, addPage, templateFromBlock } from '../presets/config.js';
import { copyJson } from '../core/json.js';

class Session {
  constructor({engine,registry,ui,view,mode}){
    this.active=normalizePreset(engine.document.preset);
    view=view||this.active.view;mode=mode||this.active.mode;this.active.view=view;this.active.mode=mode;
    this.engine=engine;this.registry=registry;this.ui=ui;this.mode=mode;this.preview=false;this.editor=null;this.disposed=false;
    this.selection=new Selection(engine);
    this.renderer=new Renderer({engine,registry,host:ui.stage,rootSize:{x:true,y:true}});
    this.renderer.render();
    this.nav=new Navigator({engine,registry,renderer:this.renderer,viewport:ui.viewport,stage:ui.stage,view});
    this.gestures=new Gestures(this,ui.viewport);
    this.click=e=>{
      if(this.preview||e.altKey||e.button!==0)return;
      const node=e.target.closest("[data-block-id]");
      if(this.mode==="content"&&node){e.preventDefault();this.select(node.dataset.blockId);}
      else if(this.mode==="composition"&&e.target.closest("a"))e.preventDefault();
    };
    ui.stage.addEventListener("click",this.click);
    this.selection.select(engine.document.root.id);this.applyPanels();this.refresh();
    if(view==="canvas")this.nav.fit();
  }
  get selectedBlock(){return this.selection.entries.at(-1)?.block||null;}
  get insertionParent(){const b=this.selectedBlock;return b?.kind==="container"?b:this.selection.parent||this.engine.document.root;}
  report(message=""){this.ui.result.textContent=message;}
  status(){
    const ui=this.ui;
    ui.status.textContent=this.mode+" · "+this.nav.mode+" · "+(this.nav.mode==="canvas"?Math.round(this.nav.camera.scale*100):100)+"% · "+this.renderer.count+" blocks · "+(this.engine.dirty||this.editor?.state?.dirty?.()?"Modified":"Unmodified");
    ui.mode.value=this.mode;ui.view.value=this.nav.mode;
    ui.pageControls.hidden=this.nav.mode!=="paged"||!this.nav.pageCount;
    ui.pageNumber.textContent=(this.nav.page+1)+" / "+this.nav.pageCount;
    ui.prev.disabled=this.nav.page===0;ui.next.disabled=this.nav.page>=this.nav.pageCount-1;
  }
  rotatedAncestor(id){
    const index=this.selection.index;let e=index.get(id);
    while(e?.parent){e=index.get(e.parent.id);if(e.block.placement?.byLayout.freeform?.rotation&&e.parent?.layout.type==="freeform")return true;}return false;
  }
  reveal(id){
    if(this.nav.mode!=="paged")return;
    let e=this.selection.index.get(id);while(e?.parent&&e.parent.id!==this.engine.document.root.id)e=this.selection.index.get(e.parent.id);
    const page=fixedPages(this.engine.document.root).findIndex(b=>b.id===e?.block.id);
    if(page>=0)this.nav.goTo(page);
  }
  select(id,extend=false){
    if(this.mode==="content"&&this.editor?.id===id)return true;
    if(!this.finishEditor())return false;
    this.selection.select(id,this.mode==="composition"&&extend);
    this.reveal(id);this.refresh(false);
    if(this.mode==="content")this.activateEditor();
    this.ui.onChange?.();
    return true;
  }
  setMode(mode){
    if(mode===this.mode)return true;
    if(!this.finishEditor()){this.status();return false;}
    this.gestures.cancel();this.mode=mode;this.active.mode=mode;
    if(mode==="content"&&this.selection.ids.length>1)this.selection.set([this.selection.primary]);
    this.refresh(false);if(mode==="content")this.activateEditor();this.ui.onChange?.();return true;
  }
  setView(view){
    this.gestures.cancel();this.active.view=view;this.nav.setView(view);this.refresh(false);
    if(view==="canvas")this.nav.fit();
  }
  change(label,fn,{flush=true}={}){
    if(this.preview)return false;
    if(flush&&!this.finishEditor())return false;
    try{
      const result=this.engine.transact(label,fn);this.refresh();
      if(this.mode==="content")this.activateEditor();return result;
    }catch(e){this.report(e.message);this.refresh(false);if(this.mode==="content")this.activateEditor();return false;}
  }
  commitEditor(label,fn){
    const editor=this.editor;if(!editor||this.disposed)throw Error("Editor no longer active");
    const result=this.engine.context(editor.id).commit(label,fn);
    this.renderer.render();this.nav.refresh();this.selection.reconcile();this.decorate();this.renderTree();this.status();
    return result;
  }
  finishEditor(cancel=false){
    const e=this.editor;if(!e)return true;
    if(!cancel){try{e.state.commit?.();}catch(error){this.report(error.message);e.state.focus?.();return false;}}
    this.editor=null;e.state.dispose?.();this.ui.tools.replaceChildren();
    if(!this.disposed){this.renderer.render();this.nav.refresh();}
    return true;
  }
  activateEditor(){
    if(this.preview||this.mode!=="content"||this.editor)return;
    const block=this.selectedBlock,host=this.ui.tools;
    host.replaceChildren();
    if(!block||block.kind!=="content"||this.selection.locked){host.textContent="Select an unlocked content block.";return;}
    const module=this.registry.get("content",block.type);
    if(!module?.createEditor){host.textContent="No native editor for this content.";return;}
    const context=this.engine.context(block.id),token={id:block.id,state:null};
    this.editor=token;
    const services={commit:(label,fn)=>{if(!services.active())throw Error("Editor closed");return this.commitEditor(label,fn);},
      changed:()=>{if(services.active())this.status();},previewData:data=>{if(services.active())this.renderer.previewData(block.id,data);},error:msg=>this.report(msg),active:()=>!this.disposed&&this.editor===token};
    try{
      token.state=module.createEditor(host,context,services);
      const row=element(host.ownerDocument,"div",{className:"editor-tools"});
      for(const [label,cancel] of [["Apply",false],["Cancel",true]]){
        const b=element(host.ownerDocument,"button",{type:"button",textContent:label});
        b.onclick=()=>{if(this.finishEditor(cancel)){this.refresh();this.activateEditor();}};row.append(b);
      }
      host.append(row);this.status();this.ui.onChange?.();
    }catch(e){this.editor=null;host.textContent=e.message;}
  }
  renderTree(){
    const host=this.ui.hierarchy,doc=host.ownerDocument;
    host.replaceChildren();
    const walk=(block,depth)=>{
      const b=element(doc,"button",{className:"tree-row",type:"button",textContent:(block.kind==="container"?"▾ ":"· ")+(block.common.name|| (block===this.engine.document.root?"Document":block.id))});
      b.dataset.treeId=block.id;b.style.paddingLeft=(8+depth*14)+"px";
      b.setAttribute("aria-pressed",String(this.selection.ids.includes(block.id)));
      b.title=block.kind==="container"?block.layout.type:block.type;
      if(block.common.visible===false)b.classList.add("is-hidden");
      if(block.common.locked)b.classList.add("is-locked");
      b.onclick=e=>this.select(block.id,e.shiftKey);
      host.append(b);
      if(block.kind==="container")block.children.forEach(child=>walk(child,depth+1));
    };
    walk(this.engine.document.root,0);
  }
  decorate(){
    const all=this.ui.stage.querySelectorAll("[data-block-id]");
    for(const node of all){
      const selected=!this.preview&&this.selection.ids.includes(node.dataset.blockId);
      node.classList.toggle("pb-selected",selected);
      node.classList.toggle("pb-active",selected&&this.mode==="content");
      const existing=node.querySelector(":scope > [data-resize-handle]");
      const handle=selected&&this.mode==="composition"&&!this.selection.locked&&this.selection.parent?.layout.type==="freeform"&&!this.rotatedAncestor(node.dataset.blockId)&&!this.engine.block(node.dataset.blockId).placement?.byLayout.freeform?.rotation;
      if(handle&&!existing){
        const h=element(node.ownerDocument,"span",{className:"pb-resize-handle"});h.dataset.resizeHandle="";h.setAttribute("aria-hidden","true");node.append(h);
      }else if(!handle)existing?.remove();
    }
  }
  refresh(render=true){
    if(render){this.renderer.render();this.nav.refresh();}
    this.selection.reconcile();this.renderTree();this.decorate();renderInspector(this.ui.properties,this);this.status();
    this.ui.documentTitle.textContent=this.engine.document.title;
    this.ui.contextLabel.textContent=this.selectedBlock?(this.selectedBlock.common.name||this.selectedBlock.id):"No selection";
    if(this.mode!=="content"&&!this.editor)this.ui.tools.textContent="Switch to Content mode to edit a block.";
    this.ui.onChange?.();
  }
  convert(id,type){this.change("Convert layout",tx=>{const warnings=convertLayout(tx,id,{type});this.report(warnings.join("\n"));});}
  reparent(target){if(this.selection.locked)return;const index=this.selection.index;let e=index.get(target);while(e){if(e.block.common.locked){this.report("Destination is locked");return false;}e=e.parent?index.get(e.parent.id):null;}return this.change("Reparent",tx=>relocate(tx,this.selection.ids,target));}
  applyPanels(){
    for(const [key,cls] of [["hierarchy","hide-left"],["properties","hide-properties"],["tools","hide-tools"]])this.ui.shell.classList.toggle(cls,!this.active.panels[key]);
    this.ui.shell.classList.toggle("hide-right",!this.active.panels.properties&&!this.active.panels.tools);
  }
  togglePanel(key){this.active.panels[key]=!this.active.panels[key];this.applyPanels();this.status();}
  activatePreset(config){
    if(!this.finishEditor())return false;
    let next;try{next=validateConfiguration(config,this.registry,this.engine);}catch(error){if(this.mode==="content")this.activateEditor();throw error;}
    this.active=next;this.applyPanels();this.setMode(next.mode);this.setView(next.view);this.refresh(false);if(this.mode==="content")this.activateEditor();return true;
  }
  savePresetToDocument(){
    if(!this.finishEditor())return false;
    let value;try{value=validateConfiguration(this.active,this.registry,this.engine);}catch(error){if(this.mode==="content")this.activateEditor();throw error;}
    return this.change("Save document preset",tx=>{tx.draft.preset=copyJson(value);},{flush:false});
  }
  captureTemplate(kind){
    if(!this.finishEditor())return false;
    try{
      const block=kind==="document"?this.engine.document.root:this.selectedBlock;
      const value=copyJson(this.active);value.templates[kind]=templateFromBlock(block);
      this.active=validateConfiguration(value,this.registry,this.engine);this.report("Captured "+kind+" template in active preset. Not saved.");return true;
    }finally{if(this.mode==="content")this.activateEditor();}
  }
  addPage(){
    if(!this.active.templates.page||this.engine.document.root.common.locked)return;
    const options=insertionOptions(this.engine.document.root,"container");
    const result=this.change("Add page",tx=>addPage(tx,this.active,this.registry,options));
    if(result)this.select(result.value);
  }
  add(type){
    if(this.selection.locked)return;
    const parent=this.insertionParent,options=creationOptions(insertionOptions(parent,type),this.active,type);
    const result=this.change("Add "+type,tx=>type==="container"?tx.addContainer(parent.id,options):tx.addContent(parent.id,type,options));
    if(result)this.select(result.value);
  }
  remove(){
    if(!this.selection.parent||this.selection.locked)return;
    const ids=[...this.selection.ids],parent=this.selection.parent.id;
    if(this.change("Delete blocks",tx=>ids.forEach(id=>tx.remove(id))))this.select(parent);
  }
  duplicate(){
    if(!this.selection.parent||this.selection.locked)return;
    const ids=[...this.selection.ids];
    const result=this.change("Duplicate blocks",tx=>ids.map(id=>tx.duplicate(id)));
    if(result){this.finishEditor(true);this.selection.set(result.value);this.refresh(false);if(this.mode==="content")this.activateEditor();}
  }
  history(redo=false){
    if(this.preview||!this.finishEditor())return;
    this.gestures.cancel();if(redo)this.engine.redo();else this.engine.undo();this.refresh();
    if(this.mode==="content")this.activateEditor();
  }
  setPreview(value){
    if(!this.finishEditor())return false;
    this.gestures.cancel();this.preview=value;this.ui.shell.classList.toggle("preview-mode",value);
    this.decorate();if(!value&&this.mode==="content")this.activateEditor();this.ui.onChange?.();return true;
  }
  commands(){
    const editable=!!this.selection.parent&&!this.selection.locked,container=this.selectedBlock?.kind==="container"?this.selectedBlock:this.selection.parent;
    const command=(id,label,run,enabled=true)=>({id,label,run,enabled});
    const result=[
      command("mode.composition","Composition mode",()=>this.setMode("composition")),
      command("mode.content","Content mode",()=>this.setMode("content")),
      command("view.fit","Fit canvas",()=>this.nav.fit(),this.nav.mode==="canvas"),
      command("view.reset","Reset view",()=>this.nav.reset()),
      command("view.preview",this.preview?"Exit preview":"Preview document",()=>this.setPreview(!this.preview)),
      command("history.undo","Undo",()=>this.history(),this.engine.canUndo||!!this.editor?.state?.dirty?.()),
      command("history.redo","Redo",()=>this.history(true),this.engine.canRedo),
      command("page.add","Add page from active template",()=>this.addPage(),!!this.active.templates.page&&!this.engine.document.root.common.locked),
      command("block.container","Add container",()=>this.add("container"),!this.selection.locked),
      ...this.registry.list("content").map(m=>command("block.add."+m.id,"Add "+m.id,()=>this.add(m.id),!this.selection.locked)),
      command("block.delete","Delete selected blocks",()=>this.remove(),editable),
      command("block.duplicate","Duplicate selected blocks",()=>this.duplicate(),editable),
      command("block.earlier","Move earlier in hierarchy",()=>this.change("Move earlier",tx=>shiftOrder(tx,this.selection.ids,-1)),editable),
      command("block.later","Move later in hierarchy",()=>this.change("Move later",tx=>shiftOrder(tx,this.selection.ids,1)),editable),
      command("block.front","Bring to front",()=>this.change("Bring to front",tx=>stack(tx,this.selection.ids,true)),editable),
      command("block.back","Send to back",()=>this.change("Send to back",tx=>stack(tx,this.selection.ids,false)),editable),
      ...["freeform","grid","flow"].map(type=>command("layout."+type,"Convert to "+type,()=>this.convert(container.id,type),!!container&&!this.selection.locked)),
      command("source.document","Edit document JSON",()=>this.ui.openSource("document")),
      command("source.block","Edit native block payload",()=>this.ui.openSource("block"),this.selectedBlock?.kind==="content"&&!this.selection.locked)
    ];
    if(this.preview)return result.filter(c=>c.id==="view.preview"||c.id==="view.fit"||c.id==="view.reset");
    if(this.editor){
      const module=this.registry.get("content",this.selectedBlock?.type);
      result.push(...(this.editor.state.commands||[]),...(module?.commands?.(this.engine.context(this.editor.id))||[]).map(c=>({...c,run:()=>{c.run();this.refresh();}})));
    }
    return result;
  }
  dispose(){if(this.disposed)return;this.disposed=true;this.finishEditor(true);this.gestures.dispose();this.ui.stage.removeEventListener("click",this.click);this.nav.dispose();this.renderer.dispose();this.engine.dispose();}
}

export { Session };
