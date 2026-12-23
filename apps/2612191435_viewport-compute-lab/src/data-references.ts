import {memberEntries,keyPath,pathKey,memberAt,hasGeometry,type Value,type Member,type Primitive} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';
import {canonicalReference} from './portable-source.ts';
const access=(key:string|number)=>typeof key==='number'?'['+key+']':/^[A-Za-z_$][\w$]*$/.test(key)?'.'+key:'['+JSON.stringify(key)+']';
export const pickKey=(pick:Pick)=>JSON.stringify([pick.name,pick.member??'']);
export type DataReference={pick:Pick;expression:string;value:Value|Member};
const addressCache=new WeakMap<Record<string,Value>,ReturnType<typeof buildDataReferences>>();
export function dataReferences(values:Record<string,Value>){let index=addressCache.get(values);if(!index){index=buildDataReferences(values);addressCache.set(values,index)}return index}
function buildDataReferences(values:Record<string,Value>){
 const refs=new Map<string,DataReference>(),byPick=new Map<string,DataReference>();
 const add=(pick:Pick,expression:string,value:Value|Member)=>{const ref={pick,expression,value};refs.set(expression,ref);byPick.set(pickKey(pick),ref)};
 for(const [name,root] of Object.entries(values)){
  add({name},name,root);
  const addresses=new Map<string,{expression:string;legacyRoot?:string;legacyPath?:string[]}>();
  addresses.set(pathKey([]),{expression:name});
  for(const {path,member} of memberEntries(root)){
   const parent=addresses.get(pathKey(path.slice(0,-1)))!;
   const address=member.access!==undefined?{expression:parent.expression+access(member.access)}:{
    legacyRoot:parent.legacyRoot??parent.expression,legacyPath:[...(parent.legacyPath??[]),member.id],expression:''
   };
   if(address.legacyRoot)address.expression='memberAt('+address.legacyRoot+', '+JSON.stringify(address.legacyPath)+')!';
   addresses.set(pathKey(path),address);add({name,member:pathKey(path)},address.expression,member);
  }
 }
 const occurrences=new Map<Primitive,Pick[]>(),order=new Map<string,number>();
 for(const {pick,value} of byPick.values()){
  order.set(pickKey(pick),order.size);
  for(const primitive of value.geometry??[]){
   const addresses=occurrences.get(primitive)??[];
   if(!addresses.some(p=>pickKey(p)===pickKey(pick)))addresses.push(pick);
   occurrences.set(primitive,addresses);
  }
 }
 return {refs,byPick,occurrences,order,resolve:(text:string)=>refs.get(text)??refs.get(canonicalReference(text)??''),
 pick:(p:Pick)=>byPick.get(pickKey(p))};
}
export type DataReferences=ReturnType<typeof dataReferences>;
export const compatibleValue=(value:Value|Member|undefined,accept:string[]|undefined)=>!!value&&(!accept?.length||accept.includes(value.kind));
export function referenceCandidates(index:DataReferences,accept:string[]|undefined){return [...index.refs.values()].filter(x=>compatibleValue(x.value,accept))}

// Rendering order is not identity: stable evaluated binding/member order, with preference
// only for an exact selected address that is available and compatible.
export function occurrencePicks(picks:Pick[],order:Map<string,number>){
 return [...new Map(picks.map(p=>[pickKey(p),p])).values()].sort((a,b)=>(order.get(pickKey(a))??Infinity)-(order.get(pickKey(b))??Infinity));
}
export function resolveOccurrence(picks:Pick[],selected:Pick[],eligible?:(p:Pick)=>boolean){
 const available=eligible?picks.filter(eligible):picks;
 return selected.flatMap(s=>available.filter(p=>pickKey(p)===pickKey(s)))[0]??available[0];
}
