import {examples} from "../catalog.mjs";
import {createModel,fixture} from "../model.mjs";
import {mountIde} from "./shadcn-ide.mjs";
import "../vendor/shadcn-html/dist/components/combobox/combobox.js";
import "../vendor/shadcn-html/dist/components/command/command.js";
import "../vendor/shadcn-html/dist/components/context-menu/context-menu.js";
import "../vendor/shadcn-html/dist/components/tree-view/tree-view.js";
import "../vendor/shadcn-html/dist/components/sortable/sortable.js";
// Upstream scripts are loaded as modules so their separate init functions do not collide.
import "../vendor/shadcn-html/dist/components/tabs/tabs.js";
import "../vendor/shadcn-html/dist/components/accordion/accordion.js";
import "../vendor/shadcn-html/dist/components/dialog/dialog.js";
import "../vendor/shadcn-html/dist/components/tooltip/tooltip.js";

const root=document.getElementById("demo"),params=new URLSearchParams(location.search);
const example=params.get("example")||"button",revision="0964e09e16034e39a244589d457a866171991f1d";
document.documentElement.dataset.theme=params.get("theme")==="dark"?"dark":"light";
let state={},events=[],mutations=0,observer,pending=false,dispose=()=>{};
const make=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;};
const button=(label,attrs={})=>make("button",{class:"btn","data-variant":"outline",type:"button",...attrs},label);
const hint=()=>make("p",{class:"hint","aria-live":"polite"});
function set(next){state={...state,...next};schedule();}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;publish();});}
function publish(){
  if(parent===window)return;
  const handler=handlers[example],component=example==="inputs"?"input":example;
  const vendorPath="vendor/shadcn-html/dist/components/"+component+"/"+component;
  const sourceFiles=["assets/shadcn-html.html","assets/shadcn-html.mjs","assets/shadcn-html.css","assets/reference.css","testlab-theme.css","vendor/shadcn-html/UPSTREAM.md","vendor/shadcn-html/LICENSE"];
  const upstream={button:["button"],inputs:["input"],select:["select"],tabs:["tabs"],accordion:["accordion"],dialog:["dialog"],tooltip:["tooltip"],search:["combobox"],palette:["command"],context:["context-menu"],tree:["tree-view"],multi:["tree-view"],reorder:["sortable"],resize:[],ide:["button","input","tabs","tree-view","sortable","command"]}[example]||[];
  for(const name of upstream){const path="vendor/shadcn-html/dist/components/"+name+"/"+name;sourceFiles.push(path+".css");if(!["button","input","select"].includes(name))sourceFiles.push(path+".js");}
  if(example==="ide")sourceFiles.push("assets/shadcn-ide.mjs","model.mjs");
  parent.postMessage({type:"uilab:snapshot",example,source:handler?.name||"Not implemented",sourceText:(example==="ide"?mountIde.toString():handler?.toString())||"No implementation for this example.",sourceFiles,dom:root.outerHTML,state,events,mutations,viewport:{width:innerWidth,height:innerHeight},architecture:"Browser-native HTML and DOM\n  ↓\nshadcn-html copied CSS and selected component JS\n  ↓\nLab-specific state, event glue and design overrides",dependencies:"shadcn-html @ "+revision+" (MIT). Selected upstream component files, unmodified and vendored locally. No runtime CDN, React or build tool. Custom code: application state, panel layout/resizing, selection integration, and context-menu keyboard glue. The upstream combobox and command palette use popover/modal UI rather than the always-visible A reference. Parity remains under review."},location.origin);
}
function buttonExample(d){
  const b=button("Build model"),out=hint();let count=0;
  b.addEventListener("click",()=>{count++;set({count});out.textContent="Activated "+count+" times";});
  out.textContent="Activated 0 times";set({count});d.append(b,out);
}
function inputsExample(d){
  const name=make("input",{class:"input",type:"text",value:"Wall","aria-label":"Object name"}),width=make("input",{class:"input",type:"number",value:100,min:1,"aria-label":"Width"}),out=hint();
  const a=make("label",{},"Name"),b=make("label",{},"Width");a.append(name);b.append(width);d.append(a,b,out);
  const update=()=>{set({name:name.value,width:width.valueAsNumber||null});out.textContent=name.value+" / "+width.value;};name.addEventListener("input",update);width.addEventListener("input",update);update();
}
function selectExample(d){
  const select=make("select",{class:"select","aria-label":"Object"}),out=hint();
  ["Wall","Slab","Core","Roof","Column"].forEach(x=>select.append(make("option",{},x)));
  const update=()=>{set({selected:select.value});out.textContent="Selected: "+select.value;};select.addEventListener("change",update);d.append(select,out);update();
}
function tabsExample(d){
  // Upstream tabs.js owns ARIA selection, roving tabindex, keyboard and panel visibility.
  const wrap=make("div",{class:"tabs"}),list=make("div",{class:"tab-list row",role:"tablist","aria-label":"Document tabs"});wrap.append(list);
  ["Plan","Detail","Notes"].forEach((name,i)=>{list.append(make("button",{class:"tab-trigger",type:"button",role:"tab",id:"tab-"+i,"aria-controls":"panel-"+i,"aria-selected":String(i===0),...(i?{tabindex:"-1"}:{})},name));wrap.append(make("div",{class:"tab-content",role:"tabpanel",id:"panel-"+i,"aria-labelledby":"tab-"+i,tabindex:"0",...(i?{hidden:""}:{})},name+" content"));});
  const sync=()=>set({tab:list.querySelector('[aria-selected="true"]')?.textContent});d.append(wrap);sync();
  // Read the library-managed state instead of reimplementing tab behaviour.
  const o=new MutationObserver(sync);o.observe(list,{attributes:true,attributeFilter:["aria-selected"],subtree:true});dispose=()=>o.disconnect();
}
function accordionExample(d){
  // Multi-open uses the native details element, as documented by shadcn-html.
  const wrap=make("div",{class:"accordion"}),items=["Geometry","Material","Metadata"].map(name=>{const x=make("details",{class:"accordion-item"});x.append(make("summary",{class:"accordion-trigger"},name),make("div",{class:"accordion-content"},name+" properties"));wrap.append(x);return x;});
  items.forEach(x=>x.addEventListener("toggle",()=>set({expanded:items.filter(t=>t.open).map(t=>t.firstElementChild.textContent)})));d.append(wrap);set({expanded:[]});
}
function dialogExample(d){
  // Upstream dialog.js owns opening, backdrop/cancel and focus restoration.
  const trigger=button("Rename object",{"data-dialog-trigger":"rename-dialog","aria-haspopup":"dialog"}),dialog=make("dialog",{class:"dialog",id:"rename-dialog","aria-modal":"true","aria-labelledby":"dialog-title"}),form=make("form",{method:"dialog",class:"dialog-content stack"}),input=make("input",{class:"input","aria-label":"Name",value:"Wall"}),out=hint(),row=make("div",{class:"row"});
  row.append(button("Cancel",{"data-dialog-close":""}),make("button",{class:"btn","data-variant":"outline",type:"submit",value:"save"},"Save"));form.append(make("h3",{id:"dialog-title"},"Rename object"),input,row);dialog.append(form);d.append(trigger,dialog,out);
  trigger.addEventListener("click",()=>{dialog.returnValue="";set({open:true});});dialog.addEventListener("close",()=>{if(dialog.returnValue==="save"){set({name:input.value});out.textContent="Name: "+input.value;}set({open:false});});set({open:false,name:"Wall"});
}
function tooltipExample(d){
  // Upstream tooltip.js owns delay, focus, popover state and positioning.
  const b=button("Build",{"data-tooltip-trigger":"tip","data-delay":"0"}),tip=make("div",{class:"tooltip",id:"tip",role:"tooltip",popover:"hint","data-side":"bottom","data-align":"start"},"Build the active model"),wrap=make("div",{style:"width:max-content"});
  wrap.append(b,tip);d.append(wrap);tip.addEventListener("toggle",()=>set({visible:tip.matches(":popover-open")}));set({visible:false});
}
function searchExample(d){
  const wrap=make("div",{class:"combobox"}),trigger=button("",{class:"btn combobox-trigger","aria-haspopup":"listbox","aria-expanded":"false","aria-controls":"combo-pop","aria-label":"Choose object"}),value=make("span",{class:"combobox-value","data-placeholder":"Search objects…"},"Search objects…"),pop=make("div",{id:"combo-pop",class:"combobox-content",popover:"auto"}),input=make("input",{class:"combobox-search-input",type:"search",role:"combobox","aria-label":"Search objects","aria-expanded":"true","aria-controls":"options","aria-autocomplete":"list",autocomplete:"off",placeholder:"Search objects…"}),list=make("div",{id:"options",class:"combobox-listbox",role:"listbox","aria-label":"Objects"}),out=hint();
  trigger.append(value);list.append(make("div",{class:"combobox-empty",hidden:""},"No results"));
  ["Wall","Slab","Core","Roof","Column"].forEach((label,i)=>list.append(make("div",{class:"combobox-item",id:"option-"+i,role:"option","data-value":label,"aria-selected":"false"},label)));
  pop.append(input,list);wrap.append(trigger,pop);d.append(wrap,out);
  const sync=()=>{const selected=list.querySelector('[aria-selected="true"]')?.textContent??null;out.textContent=selected?"Selected: "+selected:"";set({query:input.value,selected,active:list.querySelector("[data-highlighted]")?.textContent??null,open:pop.matches(":popover-open")});};
  const o=new MutationObserver(sync);o.observe(list,{subtree:true,attributes:true});input.addEventListener("input",sync);pop.addEventListener("toggle",sync);dispose=()=>o.disconnect();sync();
}
function paletteExample(d){
  const trigger=button("Find a command…",{"data-command-trigger":"cmd"}),dialog=make("dialog",{id:"cmd",class:"command","aria-label":"Command palette"}),content=make("div",{class:"command-content"}),input=make("input",{class:"command-input",type:"search","aria-label":"Search commands",placeholder:"Find a command…"}),list=make("div",{class:"command-list"}),out=hint();
  ["Build model","Rename object","Clear selection","Undo","Redo"].forEach(label=>{const b=button(label,{class:"command-item"});b.onclick=()=>{out.textContent="Command: "+label;set({selected:label});};list.append(b);});
  content.append(input,list,make("div",{class:"command-empty",hidden:""},"No results"));dialog.append(content);d.append(trigger,dialog,out);input.addEventListener("input",()=>set({query:input.value}));set({query:"",selected:null});
}
function contextExample(d){
  const trigger=button("Object actions",{class:"btn context-menu-trigger","data-context-menu":"actions","aria-haspopup":"menu","aria-expanded":"false"}),menu=make("div",{id:"actions",class:"context-menu popover",popover:"auto",role:"menu"});
  const items=["Rename","Duplicate","Delete"].map(label=>{const b=button(label,{class:"context-menu-item",role:"menuitem"});b.onclick=()=>set({action:label});return b;});menu.append(...items);d.append(trigger,menu);
  // Upstream owns the right-click and item dismissal. Add the reference's click and keyboard triggers.
  function open(){const r=trigger.getBoundingClientRect();trigger.dispatchEvent(new MouseEvent("contextmenu",{bubbles:true,cancelable:true,clientX:r.left,clientY:r.bottom+4}));items[0].focus();}
  trigger.addEventListener("click",open);trigger.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")||e.key==="ArrowDown"){e.preventDefault();open();}});
  menu.addEventListener("toggle",()=>{const open=menu.matches(":popover-open");trigger.setAttribute("aria-expanded",String(open));set({open});if(open)items[0].focus();else trigger.focus();});
  menu.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();items[(items.indexOf(document.activeElement)+(e.key==="ArrowDown"?1:-1)+items.length)%items.length].focus();}});set({open:false,action:null});
}
function resizeExample(d){
  // No shadcn-html resizable primitive at the pinned revision. Native pointer/keyboard glue.
  const split=make("div",{class:"split"}),left=make("div",{},"Explorer"),right=make("div",{},"Viewport"),handle=make("div",{class:"handle",role:"separator",tabindex:0,"aria-label":"Resize left panel","aria-valuemin":20,"aria-valuemax":65,"aria-valuenow":45,"aria-orientation":"vertical"});split.append(left,handle,right);d.append(split);
  let percent=45;const update=value=>{percent=Math.max(20,Math.min(65,value));left.style.width=percent+"%";handle.setAttribute("aria-valuenow",Math.round(percent));set({leftPercent:Math.round(percent)});};
  handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId);handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId)){const r=split.getBoundingClientRect();update(100*(e.clientX-r.left)/r.width);}};handle.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();update(percent+(e.key==="ArrowRight"?5:-5));}};set({leftPercent:45});
}
function treeExample(d,{multi=false}={}){
  const model=createModel(fixture),tree=make("ul",{class:"tree",role:"tree","aria-label":"Objects",...(multi?{"aria-multiselectable":"true"}:{})}),branch=make("li",{class:"tree-item",role:"treeitem","aria-expanded":"true"}),details=make("details",{class:"tree-branch",open:""}),summary=make("summary",{class:"tree-branch-trigger",id:"group"},"Building"),group=make("ul",{class:"tree-group",role:"group"}),out=hint();
  const nodes=fixture.objects.map(o=>{const row=make("li",{class:"tree-item",role:"treeitem","data-object-id":o.id}),b=button(o.name,{class:"tree-leaf child",tabindex:0});b.onclick=e=>model.select(o.id,{toggle:multi&&(e.ctrlKey||e.metaKey),range:multi&&e.shiftKey});row.append(b);group.append(row);return row;});
  details.append(summary,group);branch.append(details);tree.append(branch);d.append(tree,out);
  function sync(){const s=model.get();nodes.forEach(n=>n.setAttribute("aria-selected",String(s.selection.includes(n.dataset.objectId))));out.textContent=s.selection.length+" selected";set({...s,expanded:details.open});}
  details.addEventListener("toggle",sync);dispose=model.subscribe(sync);sync();
}
function reorderExample(d){
  const model=createModel(fixture),list=make("ul",{class:"sortable",role:"listbox","aria-label":"Objects"}),out=hint();
  fixture.objects.forEach(o=>list.append(make("li",{class:"sortable-item child",role:"option",draggable:"true",tabindex:0,"data-object-id":o.id},o.name)));
  // Upstream moves DOM nodes; translate its event to one domain operation.
  list.addEventListener("sortable-change",e=>{const item=e.detail.item,next=item.nextElementSibling;model.reorder(item.dataset.objectId,next?.dataset.objectId??null);set(model.get());out.textContent=model.get().objects.map(o=>o.name).join(", ");});
  d.append(list,out);set(model.get());
}
function ideExample(d){dispose=mountIde(d,set);}
const handlers={button:buttonExample,inputs:inputsExample,select:selectExample,tabs:tabsExample,accordion:accordionExample,dialog:dialogExample,tooltip:tooltipExample,search:searchExample,palette:paletteExample,context:contextExample,resize:resizeExample,tree:treeExample,multi:d=>treeExample(d,{multi:true}),reorder:reorderExample,ide:ideExample};
function reset(){
  observer?.disconnect();dispose();dispose=()=>{};root.replaceChildren();state={};events=[];mutations=0;
  const [,title,desc]=examples.find(x=>x[0]===example)||["","Unknown example",""];
  const d=make("section",{class:example==="ide"?"ide-host":"demo"});if(example!=="ide")d.append(make("h2",{},title),make("p",{},desc));root.append(d);
  if(handlers[example])handlers[example](d);else d.append(make("p",{class:"notice"},"Not implemented in this integration spike; no substitute is shown."));
  observer=new MutationObserver(records=>{mutations+=records.length;schedule();});observer.observe(root,{subtree:true,childList:true,attributes:true,characterData:true});schedule();
}
for(const type of ["click","input","change","keydown","focusin","toggle"]){document.addEventListener(type,e=>{events.push({type,detail:e.target.getAttribute?.("aria-label")||e.target.id||e.target.tagName,time:Math.round(performance.now())});if(events.length>50)events.shift();schedule();},true);}
window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==="uilab:reset")reset();if(e.data?.type==="uilab:theme"){document.documentElement.dataset.theme=e.data.theme==="dark"?"dark":"light";schedule();}});reset();
