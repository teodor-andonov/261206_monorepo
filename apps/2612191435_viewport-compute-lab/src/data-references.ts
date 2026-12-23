import {memberEntries,keyPath,pathKey,memberAt,hasGeometry,type Value,type Member} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';
import {canonicalReference} from './portable-source.ts';
const access=(key:string|number)=>typeof key==='number'?'['+key+']':/^[A-Za-z_$][\w$]*$/.test(key)?'.'+key:'['+JSON.stringify(key)+']';
export const pickKey=(pick:Pick)=>JSON.stringify([pick.name,pick.member??'']);
export type DataReference={pick:Pick;expression:string;value:Value|Member};
export function dataReferences(values:Record<string,Value>){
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
 return {refs,byPick,resolve:(text:string)=>refs.get(text)??refs.get(canonicalReference(text)??''),
 pick:(p:Pick)=>byPick.get(pickKey(p))};
}
export type DataReferences=ReturnType<typeof dataReferences>;
export const compatibleValue=(value:Value|Member|undefined,accept:string[]|undefined)=>!!value&&(!accept?.length||accept.includes(value.kind));
export function referenceCandidates(index:DataReferences,accept:string[]|undefined){return [...index.refs.values()].filter(x=>compatibleValue(x.value,accept))}
