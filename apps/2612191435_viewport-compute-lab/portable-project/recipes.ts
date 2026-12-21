import {extrudeQuad,length,sub,type Grid,type Cell,type Value,type Command} from './runtime.ts';
// This belongs to the project, not the application. Edit or replace it freely.
export function depthRule(_cell:Cell,defaultMm:number){return defaultMm}
export function makePanels(cells:Grid,defaultMm:number,overrides:Record<string,number>):Value{
 const keys=new Set(cells.members.map(c=>c.id));
 const missing=Object.keys(overrides).filter(k=>!keys.has(k));
 return {kind:'collection',properties:{count:cells.members.length,unresolved:missing},members:cells.members.map(cell=>{
   const depthMm=overrides[cell.id]??depthRule(cell,defaultMm);
   const width=length(sub(cell.corners[1],cell.corners[0]));
   return {id:cell.id,source:cell.id,kind:'panel',properties:{depthMm,width,material:'blue glass'},geometry:extrudeQuad(cell.corners,cell.normal,depthMm/1000,0x78abc9)};
 })};
}
export function summarizePanels(panels:Value,thresholdMm:number):Value{
 const rows=(panels.members??[]).map(p=>({id:p.id,depthMm:Number(p.properties.depthMm),width:Number(p.properties.width),aboveThreshold:Number(p.properties.depthMm)>thresholdMm}));
 return {kind:'table',properties:{rows,thresholdMm,totalDepthMm:rows.reduce((s,p)=>s+p.depthMm,0),count:rows.length}};
}
// Optional UI descriptors; the recipe evaluates without these.
export const panelCommands:Command[]=[
 {name:'makePanels',label:'Build panels',category:'Project recipes',ports:[{label:'Cells',kind:'reference',accept:['collection']},{label:'Default depth (mm)',kind:'number',default:200},{label:'Depth overrides',kind:'json',default:{}}],memberOverride:{argument:2,property:'depthMm',label:'Depth override (mm)'}},
 {name:'summarizePanels',label:'Panel analysis',category:'Data / Analysis',ports:[{label:'Panel collection',kind:'reference',accept:['collection']},{label:'Threshold (mm)',kind:'number',default:250}]}
];
