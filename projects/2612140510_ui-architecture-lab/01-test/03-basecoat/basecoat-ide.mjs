import {createModel,fixture} from "../model.mjs";

// Basecoat has no tree primitive at this version. This is the deliberately
// separate native fallback; it binds application domain state to a tree.
export function mountTree(host,model,{multi=true,reorder=true,onExpand=()=>{}}={}){
  const controller=new AbortController(),signal=controller.signal;
  const on=(e,t,fn)=>e.addEventListener(t,fn,{signal});
  host.innerHTML='<div class="tree" role="tree" aria-label="Objects"><button type="button" class="btn" data-variant="ghost" role="treeitem" aria-expanded="true" id="group">▾ Building</button><div role="group"></div></div>';
  const tree=host.firstElementChild,group=tree.lastElementChild,head=tree.firstElementChild;
  if(multi)tree.setAttribute("aria-multiselectable","true");
  let expanded=true,dragId=null;
  const nodes=new Map(fixture.objects.map(o=>{
    const b=document.createElement("button");b.type="button";b.className="btn child";b.dataset.variant="ghost";b.dataset.objectId=o.id;b.setAttribute("role","treeitem");b.setAttribute("aria-level","2");b.draggable=reorder;
    on(b,"click",e=>model.select(o.id,{toggle:multi&&(e.ctrlKey||e.metaKey),range:multi&&e.shiftKey}));
    if(reorder){
      on(b,"dragstart",e=>{dragId=o.id;e.dataTransfer.setData("text/plain",o.id);});
      on(b,"dragover",e=>e.preventDefault());on(b,"drop",e=>{e.preventDefault();model.reorder(dragId||e.dataTransfer.getData("text/plain"),o.id);});
      on(b,"keydown",e=>{if(!e.altKey||!["ArrowUp","ArrowDown"].includes(e.key))return;e.preventDefault();const items=model.get().objects,i=items.findIndex(x=>x.id===o.id),next=items[i+(e.key==="ArrowUp"?-1:1)];if(next){if(e.key==="ArrowUp")model.reorder(o.id,next.id);else model.reorder(next.id,o.id);}});
    }
    return [o.id,b];
  }));
  function render(){const s=model.get(),focus=document.activeElement?.dataset?.objectId;group.replaceChildren(...(expanded?s.objects.map(o=>nodes.get(o.id)):[]));head.setAttribute("aria-expanded",String(expanded));head.textContent=(expanded?"▾":"▸")+" Building";for(const o of s.objects){const b=nodes.get(o.id);b.textContent=o.name;b.setAttribute("aria-selected",String(s.selection.includes(o.id)));}if(focus)nodes.get(focus)?.focus();onExpand(expanded);}
  on(head,"click",()=>{expanded=!expanded;render();});
  on(tree,"keydown",e=>{if(e.altKey)return;const list=[...tree.querySelectorAll('[role=treeitem]')],index=list.indexOf(document.activeElement);if(["ArrowDown","ArrowUp"].includes(e.key)){e.preventDefault();list[Math.max(0,Math.min(list.length-1,index+(e.key==="ArrowDown"?1:-1)))]?.focus();}else if(document.activeElement===head&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();expanded=e.key==="ArrowRight";render();head.focus();}});
  const unsubscribe=model.subscribe(render);render();return()=>{controller.abort();unsubscribe();};
}
export function mountIde(host,report){
  const model=createModel(fixture),controller=new AbortController(),signal=controller.signal;
  const on=(e,t,fn)=>e.addEventListener(t,fn,{signal});
  // The two nested .resizable groups and .tabs are owned by Basecoat.
  host.innerHTML='<section class="ide"><div class="ide-toolbar" role="toolbar" aria-label="Commands"><button class="btn" data-variant="outline">Undo</button><button class="btn" data-variant="outline">Redo</button><button class="btn" data-variant="outline">Clear</button><button class="btn" data-variant="outline">Commands</button></div><div class="tabs"><nav class="ide-tabs" role="tablist" aria-label="Views"><button role="tab" aria-selected="true" id="plan-tab" aria-controls="plan-panel">Plan</button><button role="tab" aria-selected="false" id="detail-tab" aria-controls="detail-panel" tabindex="-1">Detail</button></nav></div><div class="resizable ide-body"><div id="explorer-wrap"><aside class="explorer" aria-label="Explorer"><h3>Explorer</h3><div class="tree-host"></div></aside></div><div role="separator" aria-label="Resize left panel" aria-controls="explorer-wrap" aria-orientation="vertical" aria-valuemin="10" aria-valuemax="65"></div><div class="resizable"><div class="viewport" id="canvas" aria-label="Canvas"></div><div role="separator" aria-label="Resize viewport panel" aria-controls="canvas" aria-orientation="vertical" aria-valuemin="20" aria-valuemax="90"></div><div><aside class="properties" aria-label="Properties"></aside></div></div></div><div class="ide-status" aria-live="polite"></div><dialog class="dialog" aria-label="Command palette"><div><div class="command"><header><input type="text" role="combobox" aria-label="Search commands" aria-autocomplete="list" aria-expanded="true" aria-controls="ide-options" placeholder="Search commands"></header><div role="listbox" id="ide-options" aria-label="Commands" data-empty="No results"><div role="option" data-filter="Undo">Undo</div><div role="option" data-filter="Redo">Redo</div><div role="option" data-filter="Clear selection">Clear selection</div></div></div></div></dialog></section>';
  const get=s=>host.querySelector(s),tabs=get(".tabs"),viewport=get(".viewport"),properties=get(".properties"),status=get(".ide-status"),dialog=get("dialog"),[undo,redo,clear,command]=host.querySelectorAll(".ide-toolbar button"),handles=host.querySelectorAll('[role="separator"]');
  const handleWidth=innerWidth<480?5:7, available=innerWidth-handleWidth, left=(innerWidth<480?104:140)/available*100, right=(innerWidth<480?110:145)/(available*(1-left/100)-handleWidth)*100;
  handles[0].setAttribute("aria-valuenow",String(left));handles[1].setAttribute("aria-valuenow",String(100-right));
  let view={expanded:true,explorerPercent:left,viewportPercent:100-right};
  const sync=()=>report({...model.get(),canUndo:model.canUndo(),canRedo:model.canRedo(),view:{...view}});
  const cleanupTree=mountTree(get(".tree-host"),model,{onExpand:value=>{view.expanded=value;sync();}});
  on(undo,"click",()=>model.undo());on(redo,"click",()=>model.redo());on(clear,"click",()=>model.clear());on(command,"click",()=>dialog.showModal());
  const actions=[()=>model.undo(),()=>model.redo(),()=>model.clear()];dialog.querySelectorAll("[role=option]").forEach((item,i)=>on(item,"click",()=>{actions[i]();dialog.close();}));
  const tabObserver=new MutationObserver(()=>{const value=tabs.querySelector('[aria-selected=true]')?.textContent;if(value!==model.get().tab)model.tab(value);});tabObserver.observe(tabs,{attributes:true,subtree:true,attributeFilter:["aria-selected"]});
  const resizeObserver=new MutationObserver(()=>{view.explorerPercent=Number(handles[0].getAttribute("aria-valuenow"));view.viewportPercent=Number(handles[1].getAttribute("aria-valuenow"));sync();});for(const handle of handles)resizeObserver.observe(handle,{attributes:true,attributeFilter:["aria-valuenow"]});
  on(document,"keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="p"){e.preventDefault();if(!dialog.open)dialog.showModal();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!["INPUT","TEXTAREA"].includes(e.target.tagName)){e.preventDefault();e.shiftKey?model.redo():model.undo();}});
  function render(){
    const s=model.get();undo.disabled=!model.canUndo();redo.disabled=!model.canRedo();
    const selectedTab=[...tabs.querySelectorAll('[role=tab]')].find(t=>t.textContent===s.tab);
    if(selectedTab?.getAttribute("aria-selected")!=="true"){if(tabs.select)tabs.select(selectedTab);else for(const tab of tabs.querySelectorAll("[role=tab]"))tab.setAttribute("aria-selected",String(tab===selectedTab));}
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox",s.tab==="Detail"?"20 15 175 130":"0 0 240 170");svg.setAttribute("aria-label",s.tab+" view");svg.onclick=e=>{if(e.target===svg)model.clear();};
    for(const object of s.objects){const rect=document.createElementNS(ns,"rect"),selected=s.selection.includes(object.id);for(const [k,v] of Object.entries({x:object.x,y:object.y,width:object.width,height:object.height,rx:2,class:"object"+(selected?" selected":""),tabindex:0,role:"button","aria-label":object.name,"aria-pressed":selected}))rect.setAttribute(k,v);const select=e=>model.select(object.id,{toggle:e.ctrlKey||e.metaKey,range:e.shiftKey});rect.onclick=select;rect.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();select(e);}};svg.append(rect);}viewport.replaceChildren(svg);
    properties.innerHTML="<h3>Properties</h3>";const selected=s.objects.filter(o=>s.selection.includes(o.id));if(selected.length===1){const object=selected[0];for(const key of ["name","x","y","width","height"]){const label=document.createElement("label");label.textContent=key[0].toUpperCase()+key.slice(1);const input=document.createElement("input");input.className="input";input.type=key==="name"?"text":"number";input.value=object[key];input.setAttribute("aria-label",key);if(["width","height"].includes(key))input.min=1;input.onchange=()=>{if(!model.edit(object.id,key,input.value)){input.value=object[key];status.textContent="Invalid "+key;}};label.append(input);properties.append(label);}}else{const p=document.createElement("p");p.className="hint";p.textContent=selected.length?selected.length+" objects selected":"No selection";properties.append(p);}
    status.textContent=s.objects.length+" objects · "+s.selection.length+" selected · "+s.tab;sync();
  }
  const unsubscribe=model.subscribe(render);render();return()=>{cleanupTree();unsubscribe();controller.abort();tabObserver.disconnect();resizeObserver.disconnect();};
}
