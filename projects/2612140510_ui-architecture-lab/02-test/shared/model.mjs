import {defaultLayout,activatePanel,closePanel,revealPanel,movePanel,findStack,stackContaining,isValidLayout} from "./dock-model.mjs";
export const labels={project:"Explorer",viewer:"Model Editor",inspector:"Inspector",canvas:"Canvas",console:"Console",commands:"Commands"};
export const fixture=[
{id:"base",name:"Podium",layer:"Structure",type:"Slab",material:"Concrete",position:[0,0,.2],size:[10,8,.4],color:"#a2a8ad"},
{id:"column-a",name:"Column A",layer:"Structure",type:"Column",material:"Concrete",position:[-3,-2,1.8],size:[.5,.5,3.2],color:"#afb4b9"},
{id:"column-b",name:"Column B",layer:"Structure",type:"Column",material:"Concrete",position:[3,-2,1.8],size:[.5,.5,3.2],color:"#afb4b9"},
{id:"column-c",name:"Column C",layer:"Structure",type:"Column",material:"Concrete",position:[-3,2,1.8],size:[.5,.5,3.2],color:"#afb4b9"},
{id:"column-d",name:"Column D",layer:"Structure",type:"Column",material:"Concrete",position:[3,2,1.8],size:[.5,.5,3.2],color:"#afb4b9"},
{id:"core",name:"Service core",layer:"Envelope",type:"Wall",material:"Concrete",position:[0,1,1.7],size:[2.5,2,3],color:"#8b9399"},
{id:"roof",name:"Canopy",layer:"Roof",type:"Slab",material:"Aluminium",position:[0,0,3.6],size:[9,7,.4],color:"#c5c9cc"}
];
const copy=x=>structuredClone(x);
export function createWorkspaceModel(){
 let s={objects:copy(fixture),selection:[],hidden:[],layout:defaultLayout(),perspective:"project",groupBy:"layer",query:"",expanded:["Structure","Envelope","Roof","Canopy study","Models"],logs:["Sample project loaded. Geometry is a synthetic UI fixture."],theme:"light",status:"Ready",camera:"iso",isolate:false,canvasTitle:"Canopy study · A-01"};
 const listeners=new Set(),past=[],future=[];
 function notify(reason){for(const f of listeners)f(s,reason)}
 function patch(p,reason){s={...s,...p};notify(reason)}
 function history(){past.push(copy(s.objects));future.length=0;}
 function log(message){patch({status:message,logs:[...s.logs,message].slice(-80)},"log")}
 const api={get:()=>s,subscribe(f){listeners.add(f);return()=>listeners.delete(f)},patch,
 select(id,{toggle=false,range=false}={}){if(!id){patch({selection:[]},"selection");return}if(!s.objects.some(x=>x.id===id))return;let next=[id];if(toggle)next=s.selection.includes(id)?s.selection.filter(x=>x!==id):[...s.selection,id];else if(range&&s.selection.length){const ids=s.objects.map(x=>x.id),a=ids.indexOf(s.selection[0]),b=ids.indexOf(id);next=ids.slice(Math.min(a,b),Math.max(a,b)+1)}patch({selection:next},"selection")},
 setSelection(ids){patch({selection:[...new Set(ids)].filter(id=>s.objects.some(o=>o.id===id))},"selection")},
 groupSelect(ids){api.setSelection(ids)},
 toggleGroup(id){patch({expanded:s.expanded.includes(id)?s.expanded.filter(x=>x!==id):[...s.expanded,id]},"tree")},
 edit(id,source){try{const next=typeof source==="string"?JSON.parse(source):source,old=s.objects.find(o=>o.id===id);if(!old||!next||typeof next!=="object")throw Error("Invalid object");const candidate={...old,...next,id:old.id};if(!candidate.name?.trim()||!candidate.layer?.trim()||!candidate.material?.trim()||!Array.isArray(candidate.size)||candidate.size.length!==3||candidate.size.some(x=>!Number.isFinite(x)||x<=0)||!Array.isArray(candidate.position)||candidate.position.length!==3||candidate.position.some(x=>!Number.isFinite(x)))throw Error("Name, layer, material and finite geometry dimensions are required");history();patch({objects:s.objects.map(o=>o.id===id?candidate:o),status:"Saved "+candidate.name},"objects");return true}catch(e){log(e.message);return false}},
 undo(){if(!past.length)return;future.push(copy(s.objects));patch({objects:past.pop(),status:"Undo"},"objects")},
 redo(){if(!future.length)return;past.push(copy(s.objects));patch({objects:future.pop(),status:"Redo"},"objects")},
 open(panel,stack,zone="center"){if(!labels[panel])return;patch({layout:revealPanel(s.layout,panel,stack,zone)},"layout")},
 activate(panel){patch({layout:activatePanel(s.layout,panel)},"layout")},
 close(panel){patch({layout:closePanel(s.layout,panel)},"layout")},
 dock(panel,target,zone){patch({layout:movePanel(s.layout,panel,target,zone)},"layout")},
 resize(path,ratio){const next=copy(s.layout);let node=next;for(const key of path)node=node?.[key];if(node?.kind!=="split")return;node.ratio=Math.max(.12,Math.min(.88,ratio));if(isValidLayout(next))patch({layout:next},"resize")},
 resetLayout(){patch({layout:defaultLayout()},"layout")},
 hide(){patch({hidden:[...new Set([...s.hidden,...s.selection])]},"visibility")},showAll(){patch({hidden:[],isolate:false},"visibility")},isolate(){patch({isolate:!s.isolate},"visibility")},
 log,clearConsole(){patch({logs:[]},"log")},canUndo:()=>past.length>0,canRedo:()=>future.length>0
 };return api;
}
export function groups(s){const query=s.query.trim().toLowerCase(),visible=s.objects.filter(o=>[o.name,o.layer,o.type,o.material].some(x=>String(x).toLowerCase().includes(query))),group=new Map();for(const o of visible){const label=s.groupBy==="none"?"Objects":o[s.groupBy]||"Objects";if(!group.has(label))group.set(label,[]);group.get(label).push(o);}return [...group];}
export function commands(model,view){return [
["Open Explorer",()=>model.open("project")],["Open Model Editor",()=>model.open("viewer")],["Open Inspector",()=>model.open("inspector")],["Open Canvas",()=>model.open("canvas",stackContaining(model.get().layout,"viewer")?.id)],["Open Console",()=>model.open("console",undefined,"bottom")],["Open Commands",()=>model.open("commands",undefined,"bottom")],["Reset workspace",()=>model.resetLayout()],["Build sample model",()=>model.log("Sample model rebuilt (synthetic fixture)")],["Frame selection or model",()=>view?.frame?.()],["Top view",()=>{view?.top?.();model.patch({camera:"top"},"camera")}],["Isometric view",()=>{view?.iso?.();model.patch({camera:"iso"},"camera")}],["Clear selection",()=>model.setSelection([])],["Select all",()=>model.setSelection(model.get().objects.map(o=>o.id))],["Hide selected",()=>model.hide()],["Show all objects",()=>model.showAll()],["Isolate selection",()=>model.isolate()],["Undo",()=>model.undo()],["Redo",()=>model.redo()],["Clear console",()=>model.clearConsole()]
];}
export function inspectorSource(s){const selected=s.objects.filter(o=>s.selection.includes(o.id));return selected.length===1?JSON.stringify(selected[0],null,2):JSON.stringify(selected,null,2)}
export function selectedTitle(s){return s.selection.length===1?s.objects.find(o=>o.id===s.selection[0])?.name||"Object":s.selection.length?s.selection.length+" objects selected":"No selection"}
