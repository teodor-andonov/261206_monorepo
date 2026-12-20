import {createModel,fixture} from "../model.mjs";

// The library supplies tab, tree navigation, command dialog and sortable behaviour.
// This file owns domain binding, SVG and panel resizing.
const element=(tag,attrs={},text)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,String(v));if(text!==undefined)e.textContent=text;return e;};
const button=(text,attrs={})=>element("button",{class:"btn","data-variant":"outline",type:"button",...attrs},text);
export function mountIde(host,report){
  const model=createModel(fixture),abort=new AbortController();
  const on=(e,t,fn)=>e.addEventListener(t,fn,{signal:abort.signal});
  const ide=element("section",{class:"ide"}),bar=element("div",{class:"ide-toolbar",role:"toolbar","aria-label":"Commands"}),tabs=element("div",{class:"ide-tabs tab-list",role:"tablist","aria-label":"Views"}),body=element("div",{class:"ide-body"}),explorer=element("aside",{class:"explorer","aria-label":"Explorer"}),viewport=element("div",{class:"viewport","aria-label":"Canvas"}),properties=element("aside",{class:"properties","aria-label":"Properties"}),status=element("div",{class:"ide-status","aria-live":"polite"});
  const undo=button("Undo"),redo=button("Redo"),clear=button("Clear"),command=button("Commands",{"data-command-trigger":"ide-command"});
  on(undo,"click",()=>model.undo());on(redo,"click",()=>model.redo());on(clear,"click",()=>model.clear());bar.append(undo,redo,clear,command);
  const tabButtons=["Plan","Detail"].map((name,i)=>button(name,{class:"tab-trigger",role:"tab",id:"view-"+i,"aria-controls":"view-panel-"+i,"aria-selected":String(i===0),...(i?{tabindex:-1}:{})}));
  const tabState=new MutationObserver(()=>{const next=tabs.querySelector('[aria-selected=true]')?.textContent;if(next!==model.get().tab)model.tab(next);});tabState.observe(tabs,{subtree:true,attributes:true,attributeFilter:["aria-selected"]});tabs.append(...tabButtons);
  const dialog=element("dialog",{id:"ide-command",class:"command","aria-label":"Command palette"}),content=element("div",{class:"command-content"}),input=element("input",{class:"command-input",type:"search","aria-label":"Search commands",placeholder:"Search commands"}),commands=element("div",{class:"command-list"});
  [["Undo",()=>model.undo()],["Redo",()=>model.redo()],["Clear selection",()=>model.clear()]].forEach(([name,action])=>{const b=button(name,{class:"command-item"});on(b,"click",action);commands.append(b);});content.append(input,commands,element("div",{class:"command-empty",hidden:""},"No results"));dialog.append(content);
  const tree=element("ul",{class:"tree",role:"tree","aria-label":"Model objects","aria-multiselectable":"true"}),branch=element("li",{class:"tree-item",role:"treeitem","aria-expanded":"true"}),details=element("details",{class:"tree-branch",open:""}),summary=element("summary",{class:"tree-branch-trigger",id:"ide-group"},"Building"),group=element("ul",{class:"tree-group sortable",role:"group"});
  const nodes=new Map(fixture.objects.map(o=>{const row=element("li",{class:"tree-item sortable-item",role:"treeitem",draggable:"true","data-object-id":o.id}),b=button(o.name,{class:"tree-leaf child",tabindex:0,"data-object-id":o.id});on(b,"click",e=>model.select(o.id,{toggle:e.ctrlKey||e.metaKey,range:e.shiftKey}));row.append(b);group.append(row);return [o.id,row];}));
  // Upstream sortable-change reports the moved item; maintain shared object order.
  on(group,"sortable-change",e=>{const item=e.detail.item,next=item.nextElementSibling;model.reorder(item.dataset.objectId,next?.dataset.objectId??null);});
  details.append(summary,group);branch.append(details);tree.append(branch);explorer.append(element("h3",{},"Explorer"),tree);
  let view={expanded:true};on(details,"toggle",()=>{view.expanded=details.open;syncReport();});
  function splitter(panel,reverse){const handle=element("div",{class:"handle",role:"separator",tabindex:0,"aria-orientation":"vertical","aria-label":reverse?"Resize right panel":"Resize left panel","aria-valuemin":20,"aria-valuemax":65});let value=Math.round((reverse?145:140)/Math.max(innerWidth,1)*100);const apply=n=>{value=Math.max(20,Math.min(65,n));panel.style.width=value+"%";handle.setAttribute("aria-valuenow",Math.round(value));view[reverse?"propertiesPercent":"explorerPercent"]=value;syncReport();};handle.setAttribute("aria-valuenow",Math.max(20,value));on(handle,"pointerdown",e=>handle.setPointerCapture(e.pointerId));on(handle,"pointermove",e=>{if(handle.hasPointerCapture(e.pointerId)){const r=body.getBoundingClientRect();apply(100*(reverse?r.right-e.clientX:e.clientX-r.left)/r.width);}});on(handle,"keydown",e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();apply(value+(e.key==="ArrowRight"?5:-5)*(reverse?-1:1));}});return handle;}
  body.append(explorer,splitter(explorer,false),viewport,splitter(properties,true),properties);ide.append(bar,tabs,body,status,dialog);host.append(ide);
  // Tab library expects panels. They are semantic markers; shared canvas renders the selected model view.
  for(let i=0;i<2;i++)ide.append(element("div",{id:"view-panel-"+i,role:"tabpanel","aria-labelledby":"view-"+i,...(i?{hidden:""}:{}) ,style:"display:none"}));
  on(document,"keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){e.preventDefault();if(!dialog.open)command.click();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!["INPUT","TEXTAREA"].includes(e.target.tagName)){e.preventDefault();e.shiftKey?model.redo():model.undo();}});
  function syncReport(){report({...model.get(),canUndo:model.canUndo(),canRedo:model.canRedo(),view:{...view}});}
  function render(){
    const s=model.get();tabButtons.forEach(b=>{const selected=b.textContent===s.tab;if(b.getAttribute("aria-selected")!==String(selected))b.setAttribute("aria-selected",String(selected));b.tabIndex=selected?0:-1;});undo.disabled=!model.canUndo();redo.disabled=!model.canRedo();
    const current=[...group.children].map(x=>x.dataset.objectId).join(),desired=s.objects.map(o=>o.id).join();
    if(current!==desired)s.objects.forEach(o=>group.append(nodes.get(o.id)));
    for(const o of s.objects){const row=nodes.get(o.id);row.setAttribute("aria-selected",String(s.selection.includes(o.id)));row.firstElementChild.textContent=o.name;}
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",s.tab==="Detail"?"20 15 175 130":"0 0 240 170");svg.setAttribute("aria-label",s.tab+" view");svg.onclick=e=>{if(e.target===svg)model.clear();};
    for(const o of s.objects){const rect=document.createElementNS(ns,"rect"),selected=s.selection.includes(o.id);for(const [k,v] of Object.entries({x:o.x,y:o.y,width:o.width,height:o.height,rx:2,class:"object"+(selected?" selected":""),tabindex:0,role:"button","aria-label":o.name,"aria-pressed":selected}))rect.setAttribute(k,v);const select=e=>model.select(o.id,{toggle:e.ctrlKey||e.metaKey,range:e.shiftKey});rect.onclick=select;rect.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select(e);}};svg.append(rect);}viewport.replaceChildren(svg);
    properties.replaceChildren(element("h3",{},"Properties"));const selected=s.objects.filter(o=>s.selection.includes(o.id));
    if(selected.length===1){const o=selected[0];for(const key of ["name","x","y","width","height"]){const label=element("label",{},key[0].toUpperCase()+key.slice(1)),field=element("input",{class:"input",type:key==="name"?"text":"number",value:o[key],"aria-label":key,...(["width","height"].includes(key)?{min:1}:{})});field.onchange=()=>{if(!model.edit(o.id,key,field.value)){field.value=o[key];status.textContent="Invalid "+key;}};label.append(field);properties.append(label);}}else properties.append(element("p",{class:"hint"},selected.length?selected.length+" objects selected":"No selection"));
    status.textContent=s.objects.length+" objects · "+s.selection.length+" selected · "+s.tab;syncReport();
  }
  const unsubscribe=model.subscribe(render);render();return()=>{unsubscribe();abort.abort();tabState.disconnect();};
}
