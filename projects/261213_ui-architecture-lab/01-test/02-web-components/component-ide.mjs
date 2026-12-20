import {createModel,fixture} from "../model.mjs";
import {LabControl,LabSplitter} from "./component-controls.mjs";

function make(tag, attributes={}, text) {
  const node=document.createElement(tag);
  for(const [key,value] of Object.entries(attributes))node.setAttribute(key,String(value));
  if(text!==undefined)node.textContent=text;
  return node;
}
function action(text, run, attributes={}) {
  const node=make("button",{type:"button",...attributes},text);
  node.onclick=run; return node;
}

// Properties receive state, custom events carry user intent to the parent.
// The tree does not know about the IDE's property panel or canvas.
export class LabTree extends LabControl {
  mount() {
    this.expanded=true;
    this.groupId=this.getAttribute("group-id")||"group";
    this.tree=make("div",{class:"tree",role:"tree","aria-label":this.getAttribute("label")||"Objects"});
    if(this.hasAttribute("multi"))this.tree.setAttribute("aria-multiselectable","true");
    this.replaceChildren(this.tree);
    this.on(this.tree,"keydown",event=>{
      if(event.altKey)return;
      const items=[...this.tree.querySelectorAll('[role="treeitem"]')],i=items.indexOf(document.activeElement);
      if(["ArrowDown","ArrowUp"].includes(event.key)){
        event.preventDefault();
        items[Math.max(0,Math.min(items.length-1,i+(event.key==="ArrowDown"?1:-1)))]?.focus();
      }else if(document.activeElement?.id===this.groupId&&["ArrowLeft","ArrowRight"].includes(event.key)){
        event.preventDefault();this.expanded=event.key==="ArrowRight";this.draw();this.tree.firstElementChild.focus();
        this.emit("lab-expand",{expanded:this.expanded});
      }
    });
    if(this.data)this.draw();
  }
  set value(data) { this.data=data; if(this.tree)this.draw(); }
  draw() {
    const s=this.data;if(!s)return;
    const multi=this.hasAttribute("multi"),reorder=this.hasAttribute("reorder");
    const focus=document.activeElement?.dataset?.objectId;
    const group=action((this.expanded?"▾":"▸")+" Building",()=>{
      this.expanded=!this.expanded;this.draw();this.emit("lab-expand",{expanded:this.expanded});
    },{role:"treeitem","aria-expanded":String(this.expanded),id:this.groupId});
    this.tree.replaceChildren(group);
    if(this.expanded)s.objects.forEach((object,i)=>{
      const b=action(object.name,e=>this.emit("lab-select",{id:object.id,toggle:multi&&(e.ctrlKey||e.metaKey),range:multi&&e.shiftKey}),{
        role:"treeitem","aria-level":2,"aria-selected":String(s.selection.includes(object.id)),class:"child",draggable:String(reorder),"data-object-id":object.id
      });
      if(reorder){
        b.ondragstart=e=>e.dataTransfer.setData("text/plain",object.id);
        b.ondragover=e=>e.preventDefault();
        b.ondrop=e=>{e.preventDefault();this.emit("lab-reorder",{id:e.dataTransfer.getData("text/plain"),before:object.id});};
        b.onkeydown=e=>{
          if(!e.altKey||!["ArrowUp","ArrowDown"].includes(e.key))return;
          e.preventDefault();const target=s.objects[i+(e.key==="ArrowUp"?-1:1)];
          if(target)this.emit("lab-reorder",e.key==="ArrowUp"?{id:object.id,before:target.id}:{id:target.id,before:object.id});
        };
      }
      this.tree.append(b);
    });
    if(focus)this.tree.querySelector('[data-object-id="'+focus+'"]')?.focus();
  }
}
export class LabTreeExample extends LabControl {
  mount() {
    this.model=createModel(fixture);
    this.innerHTML='<lab-tree></lab-tree><p class="hint" aria-live="polite"></p>';
    const tree=this.find("lab-tree");
    if(this.hasAttribute("multi")){
      tree.setAttribute("multi","");tree.tree.setAttribute("aria-multiselectable","true");
      this.append(make("p",{},"Ctrl/Cmd-click toggles; Shift-click selects a range."));
    }
    if(this.hasAttribute("reorder")){
      tree.setAttribute("reorder","");
      this.append(make("p",{},"Drag rows, or use Alt + Up/Down."));
    }
    this.on(tree,"lab-select",e=>this.model.select(e.detail.id,e.detail));
    this.on(tree,"lab-reorder",e=>this.model.reorder(e.detail.id,e.detail.before));
    this.on(tree,"lab-expand",e=>this.report(e.detail));
    const update=()=>{
      const state=this.model.get();tree.value=state;
      this.find(".hint").textContent=state.selection.length+" selected";
      this.report({expanded:tree.expanded});
    };
    this.unsubscribe=this.model.subscribe(update);update();
  }
  disconnectedCallback(){this.unsubscribe?.();super.disconnectedCallback();}
}
export class LabCanvas extends LabControl {
  mount(){if(this.data)this.draw();}
  set value(data){this.data=data;this.draw();}
  draw(){
    const state=this.data,ns="http://www.w3.org/2000/svg";
    const svg=document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox",state.tab==="Detail"?"20 15 175 130":"0 0 240 170");
    svg.setAttribute("aria-label",state.tab+" view");
    svg.onclick=e=>{if(e.target===svg)this.emit("lab-clear",{});};
    for(const object of state.objects){
      const rect=document.createElementNS(ns,"rect");
      const selected=state.selection.includes(object.id);
      const attrs={x:object.x,y:object.y,width:object.width,height:object.height,rx:2,class:"object"+(selected?" selected":""),tabindex:0,role:"button","aria-label":object.name,"aria-pressed":selected};
      for(const [key,value] of Object.entries(attrs))rect.setAttribute(key,String(value));
      const select=e=>this.emit("lab-select",{id:object.id,toggle:e.ctrlKey||e.metaKey,range:e.shiftKey});
      rect.onclick=select;
      rect.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select(e);}};
      svg.append(rect);
    }
    this.replaceChildren(svg);
  }
}
export class LabProperties extends LabControl {
  mount(){if(this.data)this.draw();}
  set value(data){this.data=data;this.draw();}
  draw(){
    const objects=this.data.objects.filter(o=>this.data.selection.includes(o.id));
    this.replaceChildren(make("h3",{},"Properties"));
    if(objects.length!==1){
      this.append(make("p",{class:"hint"},objects.length?objects.length+" objects selected":"No selection"));return;
    }
    const object=objects[0];
    for(const key of ["name","x","y","width","height"]){
      const label=make("label",{},key[0].toUpperCase()+key.slice(1));
      const input=make("input",{type:key==="name"?"text":"number",value:object[key],"aria-label":key,...(["width","height"].includes(key)?{min:1}:{})});
      input.onchange=()=>{
        const event=new CustomEvent("lab-edit",{detail:{id:object.id,key,value:input.value},bubbles:true,composed:true,cancelable:true});
        if(!this.dispatchEvent(event))input.value=object[key];
      };
      label.append(input);this.append(label);
    }
  }
}
export class LabIde extends LabControl {
  mount(){
    this.model=createModel(fixture);
    this.innerHTML='<section class="ide"><div class="ide-toolbar" role="toolbar" aria-label="Commands"><button type="button">Undo</button><button type="button">Redo</button><button type="button">Clear</button><button type="button">Commands</button></div><div class="ide-tabs" role="tablist"><button type="button" role="tab">Plan</button><button type="button" role="tab">Detail</button></div><div class="ide-body"><aside class="explorer" aria-label="Explorer"><h3>Explorer</h3><lab-tree multi reorder group-id="ide-group" label="Model objects"></lab-tree></aside><lab-splitter></lab-splitter><div class="viewport" aria-label="Canvas"><lab-canvas></lab-canvas></div><lab-splitter reverse></lab-splitter><aside class="properties" aria-label="Properties"><lab-properties></lab-properties></aside></div><div class="ide-status" aria-live="polite"></div><dialog aria-label="Command palette"><input type="search" placeholder="Search commands" aria-label="Search commands"><div class="stack"></div></dialog></section>';
    const tree=this.find("lab-tree"),canvas=this.find("lab-canvas"),properties=this.find("lab-properties"),body=this.find(".ide-body");
    const handles=[...this.querySelectorAll("lab-splitter")];
    handles.forEach((handle,i)=>{handle.panel=this.find(i?".properties":".explorer");handle.container=body;handle.percent=Math.round((i?145:140)/Math.max(1,innerWidth)*100);handle.firstElementChild.setAttribute("aria-valuenow",String(Math.max(20,Math.min(65,handle.percent))));});
    const [undo,redo,clear,commands]=this.querySelectorAll(".ide-toolbar button"),tabs=[...this.querySelectorAll(".ide-tabs button")],status=this.find(".ide-status"),dialog=this.find("dialog");
    undo.onclick=()=>this.model.undo();redo.onclick=()=>this.model.redo();clear.onclick=()=>this.model.clear();
    commands.onclick=()=>{if(!dialog.open)dialog.showModal();};
    tabs.forEach(tab=>tab.onclick=()=>this.model.tab(tab.textContent));
    const commandInput=dialog.querySelector("input"),list=dialog.querySelector(".stack");
    const commandActions=[["Undo",()=>this.model.undo()],["Redo",()=>this.model.redo()],["Clear selection",()=>this.model.clear()]];
    const filter=()=>list.replaceChildren(...commandActions.filter(([name])=>name.toLowerCase().includes(commandInput.value.toLowerCase())).map(([name,run])=>action(name,()=>{run();dialog.close();})));
    this.on(commandInput,"input",filter);
    this.on(commandInput,"keydown",e=>{if(e.key==="Enter"){e.preventDefault();list.querySelector("button")?.click();}});
    filter();
    this.on(this,"lab-select",e=>this.model.select(e.detail.id,e.detail));
    this.on(this,"lab-clear",()=>this.model.clear());
    this.on(this,"lab-reorder",e=>this.model.reorder(e.detail.id,e.detail.before));
    this.on(this,"lab-edit",e=>{const {id,key,value}=e.detail;if(!this.model.edit(id,key,value)){e.preventDefault();status.textContent="Invalid "+key;}});
    this.on(this,"lab-expand",e=>this.report(e.detail));
    this.on(this,"lab-resize",e=>this.report({[e.detail.reverse?"propertiesPercent":"explorerPercent"]:e.detail.percent}));
    this.on(document,"keydown",e=>{
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){e.preventDefault();if(!dialog.open)dialog.showModal();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!["INPUT","TEXTAREA"].includes(e.target.tagName)){e.preventDefault();e.shiftKey?this.model.redo():this.model.undo();}
    });
    const update=()=>{
      const state=this.model.get();tree.value=state;canvas.value=state;properties.value=state;
      undo.disabled=!this.model.canUndo();redo.disabled=!this.model.canRedo();
      tabs.forEach(tab=>tab.setAttribute("aria-selected",String(tab.textContent===state.tab)));
      status.textContent=state.objects.length+" objects · "+state.selection.length+" selected · "+state.tab;
      this.report({expanded:tree.expanded});
    };
    this.unsubscribe=this.model.subscribe(update);update();
  }
  disconnectedCallback(){this.unsubscribe?.();super.disconnectedCallback();}
}
for(const [tag,Class] of [["lab-tree",LabTree],["lab-tree-example",LabTreeExample],["lab-canvas",LabCanvas],["lab-properties",LabProperties],["lab-ide",LabIde]])customElements.define(tag,Class);
