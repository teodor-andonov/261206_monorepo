import {examples} from "../catalog.mjs";
import {createModel,fixture} from "../model.mjs";
import {makeTree,makeIde,commandValue,makeCommand} from "./franken-ide.mjs";

const root=document.querySelector("#demo"),params=new URLSearchParams(location.search),example=params.get("example")||"button",choices=["Wall","Slab","Core","Roof","Column"];
let state={},events=[],mutations=0,observer,pending=false,teardown=[];
function setTheme(value){document.documentElement.dataset.theme=value==="dark"?"dark":"light";document.documentElement.classList.toggle("dark",value==="dark");}
setTheme(params.get("theme"));
function element(tag,attrs={},text){const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;}
function button(text,attrs={}){return element("button",{class:"uk-btn uk-btn-default",type:"button",...attrs},text);}
function output(d){const p=element("p",{class:"hint","aria-live":"polite"});d.append(p);return p;}
function report(patch){Object.assign(state,patch);schedule();}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;publish();});}
function watchAttrs(el,attrs,fn){const o=new MutationObserver(fn);o.observe(el,{attributes:true,subtree:true,attributeFilter:attrs});teardown.push(()=>o.disconnect());}
function showButton(d){const b=button("Build model");d.append(b);const p=output(d);let count=0;const sync=()=>{p.textContent="Activated "+count+" times";report({count});};b.onclick=()=>{count++;sync();};sync();}
function showInputs(d){d.insertAdjacentHTML("beforeend",'<label>Name<input type="text" class="uk-input" aria-label="Object name" value="Wall"></label><label>Width<input type="number" class="uk-input" aria-label="Width" value="100" min="1"></label>');const [name,width]=d.querySelectorAll("input"),p=output(d),sync=()=>{p.textContent=name.value+" / "+width.value;report({name:name.value,width:width.valueAsNumber||null});};name.oninput=width.oninput=sync;sync();}
function showSelect(d){const select=element("select",{class:"uk-select","aria-label":"Object"});choices.forEach(label=>select.add(new Option(label)));d.append(select);const out=output(d);const sync=()=>{out.textContent="Selected: "+select.value;report({selected:select.value});};select.onchange=sync;sync();}
function showSearch(d){
  // Franken UI LitElement-backed custom select; the library constructs its dropdown.
  const select=element("uk-select",{name:"object",searchable:"",placeholder:"Search objects…","cls-custom":"uk-btn uk-btn-default"}),options=element("select",{hidden:""});choices.forEach(label=>options.append(element("option",{value:label},label)));select.append(options);d.append(select);const out=output(d);
  select.addEventListener("uk-select:input",e=>{const value=e.detail?.value;out.textContent=value?"Selected: "+value:"";report({selected:value??null});});
  select.addEventListener("uk-select:search",e=>report({query:e.detail?.value??null}));report({selected:null,query:""});
}
function showTabs(d){
  const names=["Plan","Detail","Notes"],list=element("ul",{class:"uk-tab","data-uk-tab":"connect: #panels; animation: false; swiping: false","aria-label":"Document tabs"}),panels=element("ul",{class:"uk-switcher",id:"panels"});
  names.forEach(name=>{const li=element("li"),link=element("a",{href:"#"},name);li.append(link);list.append(li);panels.append(element("li",{},name+" content"));});d.append(list,panels);
  const sync=()=>report({tab:list.querySelector(".uk-active")?.textContent??names[0]});watchAttrs(list,["class","aria-selected"],sync);sync();
}
function showTooltip(d){
  const b=button("Build",{"data-uk-tooltip":"title: Build the active model; pos: bottom-left; delay: 0; duration: 0; animation: false; container: #demo"}),wrapper=element("div",{style:"width:max-content"});wrapper.append(b);d.append(wrapper);
  const sync=()=>report({visible:!!root.querySelector('.uk-tooltip.uk-active')});watchAttrs(root,["class"],sync);root.addEventListener("shown",sync,{signal:resetController.signal});root.addEventListener("hidden",sync,{signal:resetController.signal});report({visible:false});
}
function showMenu(d){
  const wrapper=element("div",{style:"position:relative"}),b=button("Object actions",{id:"target","aria-haspopup":"menu"}),menu=element("div",{"data-uk-drop":"mode: click; pos: bottom-left; animation: false; duration: 0",role:"menu",id:"actions",class:"uk-drop"});
  const actions=["Rename","Duplicate","Delete"].map(label=>button(label,{role:"menuitem",class:"uk-btn uk-btn-default uk-width-1-1"}));
  actions.forEach(item=>item.onclick=()=>{report({action:item.textContent});window.UIkit.drop(menu).hide(false);});menu.append(...actions);wrapper.append(b,menu);d.append(wrapper);
  b.addEventListener("contextmenu",e=>{e.preventDefault();window.UIkit.drop(menu).show(b);});
  b.addEventListener("keydown",e=>{if(e.key==="ContextMenu"||(e.shiftKey&&e.key==="F10")||e.key==="ArrowDown"){e.preventDefault();window.UIkit.drop(menu).show(b);actions[0].focus();}});
  menu.addEventListener("shown",()=>{actions[0].focus();report({open:true});});menu.addEventListener("hidden",()=>{report({open:false});b.focus();});
  menu.addEventListener("keydown",e=>{if(["ArrowUp","ArrowDown"].includes(e.key)){e.preventDefault();actions[(actions.indexOf(document.activeElement)+(e.key==="ArrowDown"?1:-1)+actions.length)%actions.length].focus();}if(e.key==="Escape"){e.preventDefault();window.UIkit.drop(menu).hide(false);}});
  report({open:false,action:null});
}
function showDialog(d){
  const trigger=button("Rename object",{"data-uk-toggle":"target: #rename-modal"}),modal=element("div",{id:"rename-modal","data-uk-modal":"container: false; animation: false; duration: 0","aria-label":"Rename object"}),body=element("div",{class:"uk-modal-dialog uk-modal-body stack"}),field=element("input",{class:"uk-input","aria-label":"Name",value:"Wall"}),row=element("div",{class:"row"}),cancel=button("Cancel",{class:"uk-btn uk-btn-default uk-modal-close"}),save=button("Save",{id:"save"});row.append(cancel,save);body.append(element("h3",{},"Rename object"),field,row);modal.append(body);d.append(trigger,modal);const out=output(d);
  modal.addEventListener("shown",()=>{report({open:true});field.focus();});modal.addEventListener("hidden",()=>{report({open:false});trigger.focus();});save.onclick=()=>{out.textContent="Name: "+field.value;report({name:field.value});window.UIkit.modal(modal).hide();};report({open:false,name:"Wall"});
}
function showAccordion(d){
  const list=element("ul",{class:"uk-accordion","data-uk-accordion":"multiple: true; animation: false; active: false"});
  for(const name of ["Geometry","Material","Metadata"]){const item=element("li");item.append(element("a",{class:"uk-accordion-title",href:"#"},name),element("div",{class:"uk-accordion-content"},name+" properties"));list.append(item);}d.append(list);
  const sync=()=>report({expanded:[...list.querySelectorAll(".uk-open>.uk-accordion-title")].map(e=>e.textContent)});watchAttrs(list,["class","aria-expanded"],sync);sync();
}
function showPalette(d){
  const trigger=button("Find a command…",{"data-uk-toggle":"target: #commands"}),items=["Build model","Rename object","Clear selection","Undo","Redo"],command=makeCommand("commands",items);d.append(trigger,command);const out=output(d);
  command.addEventListener("uk-command:click",e=>{const selected=commandValue(e);if(selected){out.textContent="Command: "+selected;report({selected});}});report({selected:null});
}
function showResize(d){
  // UIkit has no two-panel resize primitive. This fallback is application code.
  const split=element("div",{class:"split"}),left=element("div",{},"Explorer"),right=element("div",{},"Viewport"),handle=element("div",{class:"handle",role:"separator",tabindex:0,"aria-label":"Resize left panel","aria-valuemin":20,"aria-valuemax":65,"aria-valuenow":45,"aria-orientation":"vertical"});split.append(left,handle,right);d.append(split);
  let percent=45;function update(value){percent=Math.max(20,Math.min(65,value));left.style.width=percent+"%";handle.setAttribute("aria-valuenow",Math.round(percent));report({leftPercent:Math.round(percent)});}
  handle.onpointerdown=e=>handle.setPointerCapture(e.pointerId);handle.onpointermove=e=>{if(handle.hasPointerCapture(e.pointerId)){const r=split.getBoundingClientRect();update((e.clientX-r.left)/r.width*100);}};handle.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();update(percent+(e.key==="ArrowRight"?5:-5));}};update(45);
}
function showTree(d,{multi=false,reorder=false}={}){
  const model=createModel(fixture),host=element("div"),out=element("p",{class:"hint","aria-live":"polite"});d.append(host,out);teardown.push(makeTree(host,model,{multi,reorder,onExpand:expanded=>report({expanded})}));
  function sync(){const s=model.get();out.textContent=s.selection.length+" selected";report(s);}teardown.push(model.subscribe(sync));sync();
  if(multi)d.append(element("p",{},"Ctrl/Cmd-click toggles; Shift-click selects a range."));if(reorder)d.append(element("p",{},"Drag rows, or use Alt + Up/Down."));
}
function showIde(d){teardown.push(makeIde(d,report));}
const handlers={button:showButton,inputs:showInputs,select:showSelect,search:showSearch,tabs:showTabs,tooltip:showTooltip,context:showMenu,dialog:showDialog,accordion:showAccordion,palette:showPalette,resize:showResize,tree:showTree,multi:d=>showTree(d,{multi:true}),reorder:d=>showTree(d,{reorder:true}),ide:showIde};
function publish(){if(parent===window)return;const handler=handlers[example];parent.postMessage({type:"uilab:snapshot",example,source:handler?.name||"Unknown",sourceText:example==="ide"?makeIde.toString():["tree","multi","reorder"].includes(example)?makeTree.toString():handler?.toString(),sourceFiles:["assets/franken.html","assets/franken.mjs","assets/franken-ide.mjs","assets/franken.css","assets/reference.css","model.mjs","vendor/franken-ui/package.json","vendor/franken-ui/LICENSE","vendor/franken-ui/core.min.css","vendor/franken-ui/core.iife.js","vendor/package-assets.json"],dom:root.outerHTML+[...document.querySelectorAll("body > [data-host-inner]")].map(el=>el.outerHTML).join("\n"),shadowDom:[...root.querySelectorAll("*")].filter(el=>el.shadowRoot).map(el=>({host:el.localName,html:el.shadowRoot.innerHTML})),state,events,mutations,viewport:{width:innerWidth,height:innerHeight},architecture:"HTML + Franken UI semantic CSS\n↓\nUIkit runtime (tabs, dropdowns, modal, tooltip, accordion, sortable) + LitElement custom select/command\n↓\nApplication domain bindings and native fallback for tree selection and resizing",dependencies:"franken-ui 2.1.0, MIT; locally bundled published core CSS and JS. UIkit and LitElement included in the upstream runtime. No React or authored Tailwind. Experimental parity: modal/drop presentation, library layout, and native fallback controls differ from A."},location.origin);}
let resetController;
function reset(){observer?.disconnect();resetController?.abort();teardown.forEach(fn=>fn());teardown=[];resetController=new AbortController();for(const modal of document.querySelectorAll("body > [data-host-inner]")){window.UIkit?.modal(modal)?.$destroy(true);modal.remove();}root.replaceChildren();state={};events=[];mutations=0;
  const [,title,desc]=examples.find(x=>x[0]===example)||["","Example",""];const d=element("section",{class:example==="ide"?"ide-host":"demo"});if(example!=="ide")d.append(element("h2",{},title),element("p",{},desc));root.append(d);handlers[example]?.(d);observer=new MutationObserver(records=>{mutations+=records.length;schedule();});observer.observe(root,{subtree:true,childList:true,attributes:true,characterData:true});schedule();
}
for(const type of ["click","input","change","keydown","focusin","uk-select:input","uk-select:search","uk-command:click","shown","hidden","moved"]){document.addEventListener(type,e=>{events.push({type,detail:e.target.getAttribute?.("aria-label")||e.target.id||e.target.tagName,time:Math.round(performance.now())});if(events.length>50)events.shift();schedule();},true);}
window.addEventListener("message",e=>{if(e.origin!==location.origin||e.source!==parent)return;if(e.data?.type==="uilab:reset")reset();if(e.data?.type==="uilab:theme"){setTheme(e.data.theme);schedule();}});window.addEventListener("resize",schedule);reset();
