import {selectionBlue,editableOrange,derivedGreen,downstreamPink,contextGray} from './focus-colors.ts';
import type {Evaluation} from './portable-eval.ts';
import {computeGraph} from './compute-graph.ts';
import {picksOverlap,type Pick} from '../portable-project/occurrence.ts';
import {isMemberSelection,selectionEntries,pathKey} from '../portable-project/core.ts';
export type FocusRole='handles'|'derived'|'downstream';
export type ContextRole=FocusRole|'target'|'context';
export type FocusPlan={target:Pick;targetOccurrences:Pick[];roles:Map<string,FocusRole>;partial:boolean;unresolved:{name:string;index:number}[]};
export function upstreamFocus(source:string,evaluation:Evaluation,target:Pick,classify:(name:string)=>'handles'|'derived'):FocusPlan{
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
 visit(target.name);
 // Start at the exact anchor; after the first hop, dependent calls are the known consumers.
 const downstream=new Set([target.name]);let changed=true;
 while(changed){changed=false;for(const n of graph.values())if(!downstream.has(n.name)&&n.inputs.some(i=>i.refs.some(r=>downstream.has(r.pick.name)&&(r.pick.name!==target.name||picksOverlap(target,r.pick))))){downstream.add(n.name);if(!roles.has(n.name))roles.set(n.name,'downstream');partial ||=n.partial;changed=true}}
 return {target,targetOccurrences:contextOccurrences(evaluation,target),roles,partial,unresolved}
}
export {selectionBlue,editableOrange,derivedGreen,downstreamPink,contextGray};
export function contextOccurrences(evaluation:Evaluation,p:Pick):Pick[]{
 const value=evaluation.values[p.name];if(!value||p.member||!isMemberSelection(value))return [p];
 const owners=Object.entries(evaluation.values).filter(([,v])=>v===value.target).map(([name])=>name);
 return owners.length?owners.flatMap(name=>selectionEntries(value).map(({path})=>({name,member:pathKey(path)}))):[p];
}
