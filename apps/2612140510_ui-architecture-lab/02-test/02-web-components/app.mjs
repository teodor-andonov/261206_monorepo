import {createWorkspaceModel,labels,groups,commands,inspectorSource,selectedTitle} from "../shared/model.mjs";
import {createViewer} from "../shared/viewer.bundle.mjs";
import {planSvg} from "../shared/plan.mjs";
import {connectInspection} from "../shared/protocol.mjs";
// Web Components own their own lifecycle. The application model is passed as
// a property, not a DOM-global event bus. Light DOM allows ordinary styling.
const model=createWorkspaceModel();
let viewer,dragged;
const node=(tag,cls="",text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el};
function action(text,handler,aria){const b=node("button","",text);b.type="button";if(aria)b.setAttribute("aria-label",aria);b.onclick=handler;return b}
function choice(values,value,label,handler){const s=node("select");s.setAttribute("aria-label",label);values.forEach(([id,name])=>s.add(new Option(name,id,false,id===value)));s.onchange=()=>handler(s.value);return s}
function input(label,value,handler){const i=node("input");i.type="search";i.placeholder=label;i.setAttribute("aria-label",label);i.value=value;i.oninput=()=>handler(i.value);return i}
function tools(...children){const t=node("div","tools");t.append(...children);return t}
class ModelElement extends HTMLElement {
 connectedCallback(){if(this.off)return;this.mount();this.off=model.subscribe((s,r)=>this.update?.(s,r));this.update?.(model.get(),"initial")}
 disconnectedCallback(){this.off?.();this.off=null;this.unmount?.()}
}
class ArchExplorer extends ModelElement{
 mount(){const s=model.get();this.tree=node("div","tree");this.replaceChildren(tools(action("Refresh",()=>model.log("Project refreshed")),action("Clear",()=>model.setSelection([]))),node("div","heading","Canopy study"),tools(choice([["project","Project"],["objects","Objects"]],s.perspective,"Explorer perspective",v=>model.patch({perspective:v},"perspective")),input("Search Explorer",s.query,v=>model.patch({query:v},"query")),choice([["layer","Layers"],["type","Types"],["material","Materials"],["none","None"]],s.groupBy,"Group by",v=>model.patch({groupBy:v},"group"))),this.tree)}
 update(s,reason){if(!["initial","query","perspective","group","tree","objects","visibility","selection"].includes(reason))return;if(reason==="selection"){this.tree.querySelectorAll("[data-object-id]").forEach(b=>b.setAttribute("aria-selected",String(s.selection.includes(b.dataset.objectId))));return}this.tree.replaceChildren();let parent=this.tree;
 if(s.perspective==="project"){const root=node("details");root.open=s.expanded.includes("Canopy study");root.append(node("summary","","Canopy study / models"),action("project.json",()=>model.log("Synthetic descriptor")));root.ontoggle=()=>{if(root.isConnected&&root.open!==model.get().expanded.includes("Canopy study"))model.toggleGroup("Canopy study")};this.tree.append(root);parent=root}
 for(const [name,objects] of groups(s)){const branch=node("details");branch.open=s.expanded.includes(name)||!!s.query;const title=node("summary","",name+" ("+objects.length+")");title.ondblclick=()=>model.groupSelect(objects.map(o=>o.id));branch.append(title);branch.ontoggle=()=>{if(branch.isConnected&&!s.query&&branch.open!==model.get().expanded.includes(name))model.toggleGroup(name)};for(const o of objects){const b=action("◇ "+o.name,e=>model.select(o.id,{toggle:e.ctrlKey||e.metaKey,range:e.shiftKey}));b.dataset.objectId=o.id;b.dataset.hidden=s.hidden.includes(o.id);b.setAttribute("aria-selected",String(s.selection.includes(o.id)));branch.append(b)}parent.append(branch)}}
}
class ArchViewer extends ModelElement{
 mount(){this.host=node("div","viewer");this.replaceChildren(tools(action("Frame",()=>this.view.frame()),action("Show all",()=>model.showAll()),action("Isolate",()=>model.isolate()),action("Top",()=>this.view.top()),action("Iso",()=>this.view.iso())),this.host);this.view=createViewer(this.host,model);viewer=this.view}
 unmount(){this.view?.dispose();if(viewer===this.view)viewer=null}
}
class ArchInspector extends ModelElement{
 mount(){this.heading=node("div","heading");this.source=node("textarea","source");this.source.setAttribute("aria-label","Object JSON");this.note=node("div","hint");this.save=action("Save",()=>{const id=model.get().selection[0];if(id)model.edit(id,this.source.value)});this.replaceChildren(tools(this.save,action("Discard",()=>this.update(model.get(),"objects")),action("Undo",()=>model.undo())),this.heading,this.source,this.note)}
 update(s,r){if(!["initial","objects","selection"].includes(r))return;this.heading.textContent=selectedTitle(s);this.source.value=inspectorSource(s);this.source.readOnly=s.selection.length!==1;this.save.disabled=this.source.readOnly;this.note.textContent=this.source.readOnly?"Select a single object.":"Edit JSON and save."}
}
class ArchCanvas extends ModelElement{
 mount(){this.sheet=node("div","sheet");this.plan=node("div");this.plan.style.display="contents";this.sheet.append(this.plan,node("footer","","CANOPY STUDY · PLAN · A-01"));this.replaceChildren(tools(action("Refresh view",()=>this.update(model.get()))),this.sheet)}
 update(s){this.plan.innerHTML=planSvg(s);this.plan.querySelectorAll("[data-object-id]").forEach(n=>{n.onclick=e=>model.select(n.dataset.objectId,{toggle:e.ctrlKey||e.metaKey});n.onkeydown=e=>{if(e.key==="Enter")n.click()}})}
}
class ArchConsole extends ModelElement{
 mount(){this.output=node("div");this.replaceChildren(tools(action("Clear console",()=>model.clearConsole())),this.output)}
 update(s){this.output.replaceChildren(...s.logs.map(x=>node("div","log",x)))}
}
class ArchCommands extends HTMLElement{
 connectedCallback(){this.search=input("Search commands","",()=>this.draw());this.list=node("div","commands");this.replaceChildren(this.search,this.list);this.search.onkeydown=e=>{if(e.key==="Enter")this.list.querySelector("button")?.click();if(e.key==="ArrowDown"){e.preventDefault();this.list.querySelector("button")?.focus()}};this.draw()}
 draw(){this.list.replaceChildren(...commands(model,viewer).filter(([name])=>name.toLowerCase().includes(this.search.value.toLowerCase())).map(([name,run])=>action(name,()=>{this.dispatchEvent(new CustomEvent("command",{bubbles:true,composed:true,detail:name}));run()})))}
}
const tags={project:"arch-explorer",viewer:"arch-viewer",inspector:"arch-inspector",canvas:"arch-canvas",console:"arch-console",commands:"arch-commands"};
function dockElement(tree,path=[]){if(!tree)return node("div","empty","No open panels. Use Commands.");const e=node(tree.kind==="split"?"arch-split":"arch-stack");e.layout=tree;e.path=path;return e}
class ArchSplit extends HTMLElement{
 connectedCallback(){const {layout,path}=this;this.setAttribute("axis",layout.axis);const a=node("div","pane"),b=node("div","pane"),handle=node("div");let ratio=layout.ratio;const size=()=>a.style.flexBasis="calc("+ratio*100+"% - 3px)";size();a.append(dockElement(layout.a,[...path,"a"]));b.append(dockElement(layout.b,[...path,"b"]));handle.tabIndex=0;handle.setAttribute("role","separator");handle.setAttribute("aria-label","Resize panel");handle.setAttribute("aria-orientation",layout.axis==="x"?"vertical":"horizontal");handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId);handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId)){const r=this.getBoundingClientRect();ratio=Math.max(.12,Math.min(.88,layout.axis==="x"?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height));size()}};handle.onpointerup=()=>model.resize(path,ratio);handle.onkeydown=e=>{if(/Arrow(Left|Right|Up|Down)/.test(e.key)){e.preventDefault();model.resize(path,ratio+(/Right|Down/.test(e.key)?.04:-.04))}};this.replaceChildren(a,handle,b)}
}
class ArchStack extends HTMLElement{
 connectedCallback(){const {layout}=this;this.dataset.stack=layout.id;const bar=node("nav");bar.setAttribute("role","tablist");for(const id of layout.tabs){const t=action(labels[id],()=>model.activate(id));t.draggable=true;t.setAttribute("role","tab");t.setAttribute("aria-selected",String(layout.active===id));t.ondragstart=e=>{dragged=id;e.dataTransfer.setData("text/plain",id)};t.ondragend=()=>{dragged=null};bar.append(t)}bar.append(action("×",()=>model.close(layout.active),"Close "+labels[layout.active]),choice([["","+"],...Object.entries(labels)],"","Open panel",id=>{if(id)model.open(id,layout.id)}));const panel=node(tags[layout.active]);panel.dataset.panel=layout.active;this.replaceChildren(bar,panel);
 const zone=e=>{const r=this.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;return x<.22?"left":x>.78?"right":y<.22?"top":y>.78?"bottom":"center"};
 this.ondragover=e=>{if(dragged){e.preventDefault();this.dataset.drop=zone(e)}};this.ondragleave=e=>{if(!this.contains(e.relatedTarget))delete this.dataset.drop};this.ondrop=e=>{if(dragged){e.preventDefault();e.stopPropagation();model.dock(dragged,layout.id,zone(e));dragged=null;delete this.dataset.drop}}}
}
class ArchWorkspace extends ModelElement{
 mount(){this.main=node("main");this.status=node("footer");this.dialog=node("dialog");const header=node("header");header.append(node("strong","","Canopy study"),action("Build",()=>model.log("Sample model rebuilt")),action("Undo",()=>model.undo()),action("Redo",()=>model.redo()),action("Commands",()=>this.palette(),"Commands"),action("Reset layout",()=>model.resetLayout()));this.replaceChildren(header,this.main,this.status,this.dialog);this.key=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){e.preventDefault();this.palette()}};document.addEventListener("keydown",this.key);this.dialog.addEventListener("command",()=>this.dialog.close())}
 palette(){const p=node("arch-commands");this.dialog.replaceChildren(p);if(!this.dialog.open)this.dialog.showModal();p.search?.focus()}
 update(s){this.status.textContent=s.status+" · "+s.selection.length+" selected";if(s.layout!==this.last){this.last=s.layout;this.main.replaceChildren(dockElement(s.layout))}}
 unmount(){document.removeEventListener("keydown",this.key)}
}
for(const [tag,cls] of [["arch-explorer",ArchExplorer],["arch-viewer",ArchViewer],["arch-inspector",ArchInspector],["arch-canvas",ArchCanvas],["arch-console",ArchConsole],["arch-commands",ArchCommands],["arch-split",ArchSplit],["arch-stack",ArchStack],["arch-workspace",ArchWorkspace]])customElements.define(tag,cls);
connectInspection(model,"02-web-components",["app.mjs","style.css","../shared/model.mjs","../shared/dock-model.mjs"],"Native custom elements with connected/disconnected lifecycle, light DOM and ordinary CSS. No framework. Tree, docking, resize and commands are custom; shared Three.js viewport.");
