import {selectionBlue,editableOrange,derivedGreen,downstreamPink,contextGray} from './focus-colors.ts';
import type {Evaluation} from './portable-eval.ts';
import {computeGraph} from './compute-graph.ts';
import {dataReferences} from './data-references.ts';
import {viewMarks,mergeMarks,markOccurrences,type Mark,type ViewSettings} from './portable-page.ts';
import {pickContains,picksOverlap,type Pick} from '../portable-project/occurrence.ts';
import {isMemberSelection,selectionEntries,pathKey} from '../portable-project/core.ts';
export type FocusRole='handles'|'derived'|'downstream';
export type ContextRole=FocusRole|'target'|'context';
export type FocusPlan={target:Pick;targetOccurrences:Pick[];roles:Map<string,FocusRole>;partial:boolean;unresolved:{name:string;index:number}[]};
export type EditContext={handles:boolean;derived:boolean;downstream:boolean;context:boolean;interact:boolean;opacity:number};
export const defaultEditContext=():EditContext=>({handles:true,derived:true,downstream:true,context:true,interact:false,opacity:.18});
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
export function contextRole(plan:FocusPlan,p:Pick):ContextRole{
 return picksOverlap(plan.target,p)||plan.targetOccurrences.some(q=>pickContains(q,p))?'target':plan.roles.get(p.name)??'context'
}
export function roleShown(role:ContextRole,c:EditContext){return role==='target'||c[role]}
export function roleInteractive(role:ContextRole,c:EditContext){return roleShown(role,c)&&(role!=='context'||c.interact)}
export function focusMarks(evaluation:Evaluation,normal:Mark[],settings:ViewSettings,plan:FocusPlan,c:EditContext=defaultEditContext(),revealed:Pick[]=[],suppressed:Pick[]=[]):Mark[]{
 const index=dataReferences(evaluation.values),target=index.pick(plan.target);
 if(!target)return normal;
 const marks:Mark[]=[];
 const revealPaths=revealed.flatMap(p=>contextOccurrences(evaluation,p)),hidePaths=suppressed.flatMap(p=>contextOccurrences(evaluation,p));
 const explicit=(p:Pick)=>revealPaths.some(q=>picksOverlap(q,p));
 // A saved Hide suppresses temporary revelation in this edit session until explicitly selected again.
 const allowed=(p:Pick)=>explicit(p)||!hidePaths.some(q=>pickContains(q,p));
 const add=(m:Mark)=>{
  const eligible=markOccurrences(m).filter(p=>allowed(p)&&(explicit(p)||roleShown(contextRole(plan,p),c)));
  if(!eligible.length)return;
  const pick=eligible.includes(m.pick)?m.pick:eligible[0],role=contextRole(plan,pick);
  marks.push({...m,pick,occurrences:eligible,focusRole:role,contextOpacity:c.opacity,label:role==='context'?undefined:m.label})
 };
 // Explicit reveals and anchor have priority over shared aliases; geometry exists only once.
 const reveal= revealed.flatMap(p=>{const r=index.pick(p);return r?[r.expression]:[]});
 if(reveal.length)for(const m of viewMarks(evaluation,{...settings,objects:reveal,temporary:true}))add(m);
 for(const m of viewMarks(evaluation,{...settings,objects:[target.expression],temporary:true}))add(m);
 const related=[...plan.roles.keys()].filter(n=>roleShown(plan.roles.get(n)!,c));
 for(const m of viewMarks(evaluation,{...settings,objects:related,temporary:true}))add(m);
 for(const m of normal)add(m);
 return mergeMarks(marks,index.order);
}
