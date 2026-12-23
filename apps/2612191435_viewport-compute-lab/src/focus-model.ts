import {selectionBlue,editableOrange,derivedGreen,contextGray} from './focus-colors.ts';
import type {Evaluation} from './portable-eval.ts';
import {computeGraph} from './compute-graph.ts';
import {dataReferences} from './data-references.ts';
import {viewMarks,mergeMarks,markOccurrences,type Mark,type ViewSettings} from './portable-page.ts';
import type {Pick} from './viewport.ts';
import type {Primitive} from '../portable-project/core.ts';
export type FocusRole='handles'|'inputs'|'derived';
export type FocusPlan={target:Pick;roles:Map<string,FocusRole>;partial:boolean;unresolved:{name:string;index:number}[]};
export function upstreamFocus(source:string,evaluation:Evaluation,target:Pick,classify:(name:string)=>FocusRole):FocusPlan{
 const graph=new Map(computeGraph(source,evaluation).map(n=>[n.name,n])),roles=new Map<string,FocusRole>(),visited=new Set<string>();let partial=false;const unresolved:FocusPlan["unresolved"]=[];
 function visit(name:string){
  if(visited.has(name))return;visited.add(name);
  const node=graph.get(name);if(!node){partial=true;return}
  partial ||=node.partial;for(const input of node.inputs)if(input.partial)unresolved.push({name,index:input.index});
  for(const input of node.inputs)for(const ref of input.refs){
   const parent=ref.pick.name;if(parent===target.name)continue;
   if(!roles.has(parent))roles.set(parent,classify(parent));visit(parent)
  }
 }
 visit(target.name);return {target,roles,partial,unresolved}
}
export {selectionBlue,editableOrange,derivedGreen,contextGray} from './focus-colors.ts';
export function focusMarks(evaluation:Evaluation,normal:Mark[],settings:ViewSettings,plan:FocusPlan):Mark[]{
 const index=dataReferences(evaluation.values),target=index.pick(plan.target);
 if(!target)return normal;
 const marks:Mark[]=[];
 const add=(m:Mark,role:'target'|'context'|FocusRole)=>{
  marks.push(interactionMark(m,role))
 };
 // Target first: an assembly can refer to the same primitives as the calls that compute its parts.
 // Keep those primitives once, then reveal distinct upstream and ordinary context geometry.
 for(const m of viewMarks(evaluation,{...settings,objects:[target.expression],temporary:true}))add(m,'target');
 const upstream=[...plan.roles.keys()].sort((a,b)=>(plan.roles.get(a)==='handles'?0:1)-(plan.roles.get(b)==='handles'?0:1));
 for(const m of viewMarks(evaluation,{...settings,objects:upstream,temporary:true}))add(m,plan.roles.get(m.pick.name)??'derived');
 for(const m of normal)add(m,'context');
 return mergeMarks(marks,index.order);
}

// Normal mode annotates only already-visible upstream geometry; Edit additionally reveals it.
// In Edit, an unselected anchor uses opaque neutral tones so original orange/green/blue
// materials cannot masquerade as editable, derived or selected geometry.
function neutralTarget(color=0x9ca3af){const y=.2126*(color>>>16&255)+.7152*(color>>>8&255)+.0722*(color&255),gray=Math.round(90+y*.55);return gray*0x010101}
export function interactionMark(m:Mark,role:'target'|'context'|FocusRole):Mark{
 const color=role==='target'?neutralTarget(m.primitive.color):role==='context'?contextGray:role==='handles'||role==='inputs'?editableOrange:derivedGreen;
 const opacity=role==='target'||role==='handles'?1:role==='inputs'?.72:role==='context'?.14:.28;
 return {...m,focusRole:role,primitive:{...m.primitive,color,opacity},label:role==='context'?undefined:m.label};
}
export function normalMarks(marks:Mark[],roles:Map<string,FocusRole>):Mark[]{
 return marks.map(m=>{const role=roles.get(m.pick.name);return role?interactionMark(m,role):m})
}
