import {pickContains,type Pick} from './viewport.ts';
import type {DataReferences} from './data-references.ts';
import {keyPath} from '../portable-project/core.ts';
export type VisibilityOverride={show?:string[];hide?:string[]};
export type Visibility=Record<string,VisibilityOverride>;
const depth=(p:Pick)=>p.member?keyPath(p.member).length:0;
export function visibilityRules(index:DataReferences,objects:string[],override:VisibilityOverride={}){
 return [...objects.map(n=>({n,shown:true})),...(override.show??[]).map(n=>({n,shown:true})),...(override.hide??[]).map(n=>({n,shown:false}))].flatMap(({n,shown})=>{const ref=index.resolve(n);return ref?[{pick:ref.pick,shown,n}]:[]});
}
export function visibleAt(rules:ReturnType<typeof visibilityRules>,pick:Pick){
 let best=-1,shown=false;for(const r of rules)if(pickContains(r.pick,pick)&&depth(r.pick)>=best){best=depth(r.pick);shown=r.shown}return shown;
}
export function rootsForVisibility(rules:ReturnType<typeof visibilityRules>){return [...new Set(rules.filter(r=>r.shown).map(r=>r.pick.name))]}
