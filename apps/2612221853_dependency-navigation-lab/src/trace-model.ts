import {memberAt,keyPath,type MemberPath} from '../portable-project/core.ts';
import type {Evaluation} from './portable-eval.ts';
import {distances,type Graph} from './dependency-graph.ts';
import type {Pick} from './viewport.ts';

export type TraceRule={producer:string;cellSource:string;guideSets:string[]};
export type LocalTrace={producer:string;cellSource:string;cellId:string;guideIds:string[];guideNames:string[];guidePaths:Map<string,number>;modulePath:MemberPath};
export type Trace={distance:Map<string,number>;local?:LocalTrace;limits:Map<string,MemberPath[]>;aggregate:Set<string>;missing:boolean};
export function localTrace(e:Evaluation,g:Graph,anchor:Pick):LocalTrace|undefined{
 if(!anchor.member)return;
 const root=e.values[anchor.name],path=keyPath(anchor.member);
 if(!root||!memberAt(root,path))return;
 for(let i=path.length;i>=1;i--){
  const member=memberAt(root,path.slice(0,i));if(!member?.provenance)continue;
  const {cellId,guideIds}=member.provenance;
  for(const rule of e.traceRules??[]){
   const producer=e.values[rule.producer],cells=e.values[rule.cellSource];
   if(!producer||!cells||memberAt(producer,[member.id])!==member||!memberAt(cells,[cellId]))continue;
   const fromProducer=distances(g,rule.producer,'upstream');
   if(!fromProducer.has(rule.cellSource)||!rule.guideSets.every(n=>fromProducer.has(n)))continue;
   const guideNames:string[]=[],guidePaths=new Map<string,number>();
   // The recipe declares stable IDs, while the graph resolves the actual named guide arguments.
   for(const set of rule.guideSets)for(const n of g.nodes.get(set)?.inputs??[]){
    const at=guideIds.indexOf(String(e.values[n]?.properties?.id??''));
    if(at>=0){guideNames.push(n);guidePaths.set(n,at)}
   }
   return {producer:rule.producer,cellSource:rule.cellSource,cellId,guideIds,guideNames,guidePaths,modulePath:[member.id]};
  }
 }
}
export function traceModel(e:Evaluation,g:Graph,anchor:Pick,direction:'upstream'|'downstream'):Trace{
 const value=e.values[anchor.name],missing=!value||!!anchor.member&&!memberAt(value,keyPath(anchor.member));
 const limits=new Map<string,MemberPath[]>(),aggregate=new Set<string>(),local=missing?undefined:localTrace(e,g,anchor);
 if(missing)return {distance:new Map(),limits,aggregate,missing:true};
 if(anchor.member)limits.set(anchor.name,[keyPath(anchor.member)]);
 let distance=distances(g,anchor.name,direction);
 if(local){
  if(direction==='upstream'){
   const branch=distances(g,local.producer,direction),offset=local.producer===anchor.name?0:1;
   distance=new Map([[anchor.name,0]]);
   for(const [name,d] of branch)if(name!==anchor.name)distance.set(name,d+offset);
   if(offset===0)for(const [name,d] of branch)distance.set(name,d);
   const possibleGuides=new Set((e.traceRules??[]).filter(r=>r.producer===local.producer).flatMap(r=>r.guideSets.flatMap(n=>(g.nodes.get(n)?.inputs??[]).filter(k=>['bayGuide','divisionGuide'].includes(e.values[k]?.kind)))));
   for(const n of possibleGuides)if(!local.guideNames.includes(n))distance.delete(n);
  }else if(local.producer!==anchor.name){
   for(const [name,d] of distances(g,local.producer,'downstream')){
    if(name===anchor.name)continue;const next=d+1;if(next<(distance.get(name)??Infinity))distance.set(name,next);
   }
  }
  if(local.producer!==anchor.name)limits.set(local.producer,[local.modulePath]);
  limits.set(local.cellSource,[[local.cellId]]);
 }
 // Other generated results are aggregates, not automatically exact per-member matches.
 if(anchor.member)for(const n of distance.keys()){
  if(n===anchor.name||limits.has(n))continue;
  const v=e.values[n];
  if(v?.members?.length||v?.kind==='selection'){limits.set(n,[]);aggregate.add(n)}
 }
 return {distance,limits,aggregate,local,missing:false};
}
