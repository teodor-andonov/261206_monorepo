import type {Port} from '../portable-project/core.ts';
import {definitions} from './portable-source.ts';
export function listReferences(text:string):string[]{
 const a=definitions('export const temp=f('+(text||'[]')+');').get('temp')?.args[0];
 return a?.refs??(a?.ref?[a.ref]:[]);
}
export const referenceList=(refs:readonly string[])=>'['+refs.join(', ')+']';
export function appendList(refs:string[],ref:string,repeat=false):string[]{return repeat||!refs.includes(ref)?[...refs,ref]:refs.slice()}
export function reorderList(refs:string[],from:number,to:number):string[]{if(from<0||to<0||from>=refs.length||to>=refs.length)return refs.slice();const result=refs.slice();const [item]=result.splice(from,1);result.splice(to,0,item);return result}
export function portReady(port:Port,text:string){return !!text&&(port.kind!=='objects'||listReferences(text).length>=(port.minItems??1))}
export function draftReady(ports:Port[],args:string[]){return ports.every((p,i)=>portReady(p,args[i]))}

// Reserve scarce single inputs before assigning remaining picks to lists.
// Keep the user's order within every list and among equally constrained ports.
export function assignmentPlan(ports:Port[],picks:string[],accepts:(ref:string,port:Port)=>boolean){
 const unused=new Set(picks),args=ports.map(p=>p.kind==='reference'?'':p.default===undefined?'':JSON.stringify(p.default));
 const slots=ports.map((port,index)=>({port,index,matches:port.kind==='objects'||port.kind==='reference'?picks.filter(r=>accepts(r,port)):[]}));
 const singles=slots.filter(s=>s.port.kind==='reference').sort((a,b)=>a.matches.length-b.matches.length);
 for(const {index,matches} of singles){
  const ref=matches.find(r=>unused.has(r));
  if(ref){args[index]=ref;unused.delete(ref)}
 }
 for(const {port,index,matches} of slots)if(port.kind==='objects'){
  const refs=matches.filter(r=>unused.delete(r));args[index]=referenceList(refs);
 }
 const used=picks.length-unused.size;
 const complete=slots.every(({port,index})=>port.kind!=='reference'&&port.kind!=='objects'||portReady(port,args[index]));
 return {args,unused:[...unused],used,rank:!used?0:complete&&!unused.size?3:complete?2:1};
}
