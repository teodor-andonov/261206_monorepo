import type {Port} from '../portable-project/core.ts';
import {definitions} from './portable-source.ts';
export function listReferences(text:string):string[]{
 const a=definitions('export const temp=f('+(text||'[]')+');').get('temp')?.args[0];
 return a?.refs??(a?.ref?[a.ref]:[]);
}
export const referenceList=(refs:readonly string[])=>'['+refs.join(', ')+']';
export function appendList(refs:string[],ref:string,repeat=false):string[]{return repeat||!refs.includes(ref)?[...refs,ref]:refs.slice()}
export function reorderList(refs:string[],from:number,to:number):string[]{if(from<0||to<0||from>=refs.length||to>=refs.length)return refs.slice();const result=refs.slice();const [item]=result.splice(from,1);result.splice(to,0,item);return result}
export function portReady(port:Port,text:string){return !!text&&(!port.ordered||listReferences(text).length>=(port.minItems??1))}
export function draftReady(ports:Port[],args:string[]){return ports.every((p,i)=>portReady(p,args[i]))}
