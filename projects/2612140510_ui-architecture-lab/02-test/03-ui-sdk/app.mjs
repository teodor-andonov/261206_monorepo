import {createWorkspaceModel,labels,groups,commands,inspectorSource,selectedTitle} from "../shared/model.mjs";
import {createViewer} from "../shared/viewer.bundle.mjs";
import {planSvg} from "../shared/plan.mjs";
import {connectInspection} from "../shared/protocol.mjs";
const model=createWorkspaceModel(),app=document.querySelector("#app");
let viewer,dragged,lastLayout,disposers=[];
const el=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e};
const append=(n,...children)=>(n.append(...children),n);
const btn=(text,run,attrs={})=>{const b=el("button",{type:"button",...attrs},text);b.onclick=run;return b};
function choice(values,value,label,change){const s=el("select",{"aria-label":label});values.forEach(([id,name])=>s.add(new Option(name,id,false,id===value)));s.onchange=()=>change(s.value);return s}
const tools=(...nodes)=>append(el("div",{class:"tools"}),...nodes);
function search(label,value,change){const i=el("input",{type:"search","aria-label":label,placeholder:label,value});i.oninput=()=>change(i.value);return i}
function observe(render){disposers.push(model.subscribe(render));render(model.get(),"initial")}
function commandWidget(onAction){const root=el("ui-command"),field=el("input",{type:"search","aria-label":"Search commands",placeholder:"Search commands"}),list=el("ui-command-list");const all=commands(model,viewer);for(const [name] of all)list.append(el("ui-command-item",{value:name},name));root.append(append(el("ui-command-input"),field),el("ui-command-empty",{hidden:""},"No results"),list);root.addEventListener("action",e=>{const name=e.detail.value;onAction?.();commands(model,viewer).find(x=>x[0]===name)?.[1]()});return root}
const dialog=el("ui-dialog"),dialogContent=el("ui-dialog-content",{hidden:""});
dialog.append(el("ui-dialog-backdrop",{hidden:""}),dialogContent);
function openCommands(){dialogContent.replaceChildren(el("ui-dialog-title",{},"Commands"),commandWidget(()=>dialog.open=false));dialog.open=true}
const header=append(el("header"),el("strong",{},"Canopy study"),btn("Build",()=>model.log("Sample model rebuilt")),btn("Undo",()=>model.undo()),btn("Redo",()=>model.redo()),btn("Commands",openCommands,{"aria-label":"Commands"}),btn("Reset layout",()=>model.resetLayout()));
const workspace=el("main",{class:"workspace"}),status=el("footer",{class:"status"});app.append(header,workspace,status,dialog);
document.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){e.preventDefault();openCommands()}});
function explorer(panel){
 const s=model.get(),holder=el("div",{style:"display:flex;flex-direction:column;flex:1;min-height:0"});panel.append(tools(btn("Refresh",()=>model.log("Project refreshed")),btn("Clear",()=>model.setSelection([]))),el("div",{class:"heading"},"Canopy study"),tools(choice([["project","Project"],["objects","Objects"]],s.perspective,"Explorer perspective",v=>model.patch({perspective:v},"perspective")),search("Search Explorer",s.query,v=>model.patch({query:v},"query")),choice([["layer","Layers"],["type","Types"],["material","Materials"],["none","None"]],s.groupBy,"Group by",v=>model.patch({groupBy:v},"group"))),holder);
 let tree,syncing=false;
 function draw(s,reason){if(reason==="selection"&&tree){if(JSON.stringify(tree.value)!==JSON.stringify(s.selection)){syncing=true;tree.value=s.selection;syncing=false}return}if(!["initial","query","perspective","group","tree","objects","visibility"].includes(reason))return;
 tree=el("ui-tree",{mode:"multiple","default-value":s.selection.join(","),"default-expanded":[...new Set(s.expanded.concat(s.query?groups(s).map(x=>x[0]):[]))].join(","),"aria-label":"Model objects"});let destination=tree;
 function branch(label,parent){const item=el("ui-tree-item",{value:label}),labelNode=append(el("ui-tree-item-label"),el("ui-tree-item-indicator"),document.createTextNode(label)),children=el("ui-tree-group");item.append(labelNode,children);parent.append(item);return children}
 if(s.perspective==="project")destination=branch("Canopy study",tree);
 for(const [name,objects] of groups(s)){const children=branch(name,destination);for(const o of objects)children.append(append(el("ui-tree-item",{value:o.id,"data-object-id":o.id}),el("ui-tree-item-label",{"data-hidden":s.hidden.includes(o.id)},"◇ "+o.name)))}
 tree.addEventListener("valuechange",e=>{if(syncing)return;const input=e.detail?.event,id=input?.target?.closest?.("[data-object-id]")?.dataset.objectId;if(id&&input instanceof MouseEvent&&!input.ctrlKey&&!input.metaKey&&!input.shiftKey){e.preventDefault();queueMicrotask(()=>{model.setSelection([id])});return}model.setSelection((Array.isArray(e.detail.value)?e.detail.value:[e.detail.value]).filter(x=>s.objects.some(o=>o.id===x)))});
 tree.addEventListener("expandedchange",e=>{model.patch({expanded:e.detail.value},"expansion-state")});holder.replaceChildren(tree);
 }
 observe(draw)
}
function modelPanel(panel){const host=el("div",{class:"viewer"});panel.append(tools(btn("Frame",()=>viewer?.frame()),btn("Show all",()=>model.showAll()),btn("Isolate",()=>model.isolate()),btn("Top",()=>viewer?.top()),btn("Iso",()=>viewer?.iso())),host);viewer=createViewer(host,model);const current=viewer;disposers.push(()=>{current.dispose();if(viewer===current)viewer=null})}
function inspector(panel){const heading=el("div",{class:"heading"}),field=el("textarea",{class:"source","aria-label":"Object JSON"}),hint=el("div",{class:"hint"});const save=btn("Save",()=>{const id=model.get().selection[0];if(id)model.edit(id,field.value)});panel.append(tools(save,btn("Discard",()=>update(model.get(),"objects")),btn("Undo",()=>model.undo())),heading,field,hint);function update(s,r){if(!["initial","selection","objects"].includes(r))return;heading.textContent=selectedTitle(s);field.value=inspectorSource(s);field.readOnly=s.selection.length!==1;save.disabled=field.readOnly;hint.textContent=field.readOnly?"Select one object.":"Edit synthetic JSON and save."}observe(update)}
function canvas(panel){const sheet=el("div",{class:"sheet"}),drawing=el("div",{style:"display:contents"});sheet.append(drawing,el("footer",{},"CANOPY STUDY · PLAN · A-01"));panel.append(tools(btn("Refresh view",()=>draw(model.get()))),sheet);function draw(s){drawing.innerHTML=planSvg(s);drawing.querySelectorAll("[data-object-id]").forEach(n=>{n.onclick=e=>model.select(n.dataset.objectId,{toggle:e.ctrlKey||e.metaKey});n.onkeydown=e=>{if(e.key==="Enter")n.click()}})}observe(draw)}
function consolePanel(panel){const logs=el("div");panel.append(tools(btn("Clear console",()=>model.clearConsole())),logs);observe(s=>logs.replaceChildren(...s.logs.map(x=>el("div",{class:"log"},x))))}
const panels={project:explorer,viewer:modelPanel,inspector,canvas,console:consolePanel,commands:panel=>panel.append(commandWidget())};
function dock(n,path=[]){if(!n)return el("div",{class:"empty"},"No open panels. Use Commands.");
 if(n.kind==="split"){
   const split=el("ui-resizable",{orientation:n.axis==="y"?"vertical":"horizontal",step:4,"default-layout":n.ratio*100+","+(100-n.ratio*100)}),a=el("ui-resizable-panel",{"min-size":12}),b=el("ui-resizable-panel",{"min-size":12}),handle=el("ui-resizable-handle",{"aria-label":"Resize panel"});
   a.append(dock(n.a,[...path,"a"]));b.append(dock(n.b,[...path,"b"]));split.append(a,handle,b);
   split.addEventListener("layoutcommit",e=>{const value=e.detail.value;if(Array.isArray(value)&&Math.abs(value[0]/100-n.ratio)>.001)model.resize(path,value[0]/100)});
   return split;
 }
 const tabs=el("ui-tabs",{"default-value":n.active,"data-stack":n.id}),bar=el("div",{class:"tabbar"}),list=el("ui-tabs-list",{"aria-label":"Dock tabs"});
 for(const id of n.tabs){const trigger=btn(labels[id],null,{draggable:true});trigger.ondragstart=e=>{dragged=id;e.dataTransfer.setData("text/plain",id)};trigger.ondragend=()=>{dragged=null};list.append(append(el("ui-tabs-tab",{value:id}),trigger));}
 bar.append(list,btn("×",()=>model.close(n.active),{"aria-label":"Close "+labels[n.active]}),choice([["","+"],...Object.entries(labels)],"","Open panel",id=>{if(id)model.open(id,n.id)}));tabs.append(bar);
 for(const id of n.tabs){const panel=el("ui-tabs-panel",{value:id,"data-panel":id,...(id===n.active?{}:{hidden:""})});if(id===n.active)panels[id]?.(panel);tabs.append(panel)}
 tabs.addEventListener("valuechange",e=>{if(e.detail.value!==n.active){e.preventDefault();queueMicrotask(()=>model.activate(e.detail.value))}});
 const zone=e=>{const r=tabs.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;return x<.22?"left":x>.78?"right":y<.22?"top":y>.78?"bottom":"center"};
 tabs.ondragover=e=>{if(dragged){e.preventDefault();tabs.dataset.drop=zone(e)}};tabs.ondragleave=e=>{if(!tabs.contains(e.relatedTarget))delete tabs.dataset.drop};tabs.ondrop=e=>{if(dragged){e.preventDefault();e.stopPropagation();model.dock(dragged,n.id,zone(e));dragged=null;delete tabs.dataset.drop}};
 return tabs;
}
function render(s){status.textContent=s.status+" · "+s.selection.length+" selected";if(s.layout===lastLayout)return;lastLayout=s.layout;disposers.splice(0).forEach(f=>f());workspace.replaceChildren(dock(s.layout))}
// Insert the actual parts before the browser SDK lazily registers them.
model.subscribe(render);render(model.get());connectInspection(model,"03-ui-sdk",["app.mjs","style.css","../shared/model.mjs","../shared/dock-model.mjs"],"Genuine @ui-sdk/web beta.25: headless tree, tabs, resizable panels, command and dialog. Plain CSS styles their parts. App owns domain bindings, drag-to-dock and JSON editing. Shared Three.js renderer.");
