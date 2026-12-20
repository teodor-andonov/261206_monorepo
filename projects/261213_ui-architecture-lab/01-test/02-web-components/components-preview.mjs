import {examples} from "../catalog.mjs";
import * as controls from "./component-controls.mjs";
import * as ide from "./component-ide.mjs";

const root=document.getElementById("demo");
const params=new URLSearchParams(location.search);
const example=examples.some(x=>x[0]===params.get("example"))?params.get("example"):"button";
document.documentElement.dataset.theme=params.get("theme")==="dark"?"dark":"light";
const registry={
  button:["lab-button",controls.LabButton,controls.LabAction],
  inputs:["lab-inputs",controls.LabInputs],select:["lab-select",controls.LabSelect],
  search:["lab-search",controls.LabSearch],palette:["lab-search",controls.LabSearch],
  tabs:["lab-tabs",controls.LabTabs],tooltip:["lab-tooltip",controls.LabTooltip],
  context:["lab-menu",controls.LabMenu],dialog:["lab-dialog",controls.LabDialog],
  accordion:["lab-accordion",controls.LabAccordion],resize:["lab-resize",controls.LabResize,controls.LabSplitter],
  tree:["lab-tree-example",ide.LabTreeExample,ide.LabTree],
  multi:["lab-tree-example",ide.LabTreeExample,ide.LabTree],
  reorder:["lab-tree-example",ide.LabTreeExample,ide.LabTree],
  ide:["lab-ide",ide.LabIde,ide.LabTree,ide.LabCanvas,ide.LabProperties,controls.LabSplitter]
};
let component,events=[],mutations=0,observer,pending=false;
function schedule(){
  if(pending)return;
  pending=true;requestAnimationFrame(()=>{pending=false;publish();});
}
function log(type,detail){
  events.push({type,detail,time:Math.round(performance.now())});
  if(events.length>50)events.shift();schedule();
}
function shadowRoots(){
  return [...root.querySelectorAll("*")].filter(node=>node.shadowRoot).map(node=>({host:node.localName,html:node.shadowRoot.innerHTML}));
}
function publish(){
  if(parent===window)return;
  const [tag,...classes]=registry[example],model=component.model;
  const snapshot={
    type:"uilab:snapshot",example,source:classes.map(c=>c.name).join(" + "),
    sourceText:classes.map(c=>c.toString()).join("\n\n"),
    sourceFiles:["assets/components.html","assets/component-controls.mjs","assets/component-ide.mjs","assets/components-preview.mjs","assets/components.css","assets/reference.css","model.mjs","testlab-theme.css"],
    dom:root.outerHTML,shadowDom:shadowRoots(),
    state:model?{...model.get(),canUndo:model.canUndo(),canRedo:model.canRedo(),view:component.state}:component.state,
    events,mutations,viewport:{width:innerWidth,height:innerHeight},
    architecture:"Browser: customElements + HTMLElement + DOM + Shadow DOM\n  ↓\nCustom elements, properties, lifecycle and custom events\n  ↓\nShared domain model (tree and IDE)\n  ↓\nObserved DOM, including open shadow roots, and exposed state",
    dependencies:"Direct third-party dependencies: 0\nBuild dependencies: 0\nRuntime: native Web Components and browser APIs\nStyling: shared neutral reference CSS + custom-element layout rules + shadow button CSS"
  };
  parent.postMessage(snapshot,location.origin);
}
function reset(){
  observer?.disconnect();events=[];mutations=0;root.replaceChildren();
  const [tag]=registry[example];component=document.createElement(tag);
  if(example==="palette")component.setAttribute("palette","");
  if(example==="multi")component.setAttribute("multi","");
  if(example==="reorder")component.setAttribute("reorder","");
  if(example==="ide")root.append(component);
  else{
    const [,title,description]=examples.find(x=>x[0]===example);
    const section=document.createElement("section");section.className="demo";
    const heading=document.createElement("h2");heading.textContent=title;
    const p=document.createElement("p");p.textContent=description;
    section.append(heading,p,component);root.append(section);
  }
  observer=new MutationObserver(records=>{mutations+=records.length;schedule();});
  observer.observe(root,{subtree:true,childList:true,attributes:true,characterData:true});
  for(const node of root.querySelectorAll("*"))if(node.shadowRoot)observer.observe(node.shadowRoot,{subtree:true,childList:true,attributes:true,characterData:true});
  schedule();
}
for(const type of ["click","input","change","keydown","contextmenu","dragstart","drop","focusin"]){
  document.addEventListener(type,event=>{
    const node=event.composedPath()[0];
    log(type,(node.getAttribute?.("aria-label")||node.id||node.tagName||"").slice(0,80)+(event.key?" "+event.key:""));
  },true);
}
for(const type of ["lab-state","lab-activate","lab-select","lab-reorder","lab-edit","lab-expand","lab-resize","lab-command","lab-selection","lab-clear"]){
  root.addEventListener(type,event=>log(type,JSON.stringify(event.detail??null).slice(0,240)));
}
window.addEventListener("message",event=>{
  if(event.origin!==location.origin||event.source!==parent)return;
  if(event.data?.type==="uilab:reset")reset();
  if(event.data?.type==="uilab:theme"){document.documentElement.dataset.theme=event.data.theme==="dark"?"dark":"light";schedule();}
});
window.addEventListener("resize",schedule);
reset();
