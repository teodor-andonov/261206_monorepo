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

// Match the required capacity of each port before distributing list extras.
export function assignmentPlan(ports:Port[],picks:string[],accepts:(ref:string,port:Port)=>boolean){
 const refs=[...new Set(picks)];
 const inputs=ports.flatMap((port,index)=>port.kind==='reference'||port.kind==='objects'?[{
  index,list:port.kind==='objects',min:port.kind==='objects'?port.minItems??1:1,
  matches:refs.filter(r=>accepts(r,port))
 }]:[]);
 type Input=typeof inputs[number];
 const owner=new Map<string,Input>();
 // Prefer free picks in selection order. When blocked, move the latest
 // compatible pick along an augmenting path, keeping earlier picks stable.
 function assign(input:Input,seen=new Set<Input>()):boolean{
  if(seen.has(input))return false;
  seen.add(input);
  const free=input.matches.find(r=>!owner.has(r));
  if(free!==undefined){owner.set(free,input);return true}
  for(let i=input.matches.length-1;i>=0;i--){
   const ref=input.matches[i];
   if(assign(owner.get(ref)!,seen)){owner.set(ref,input);return true}
  }
  return false
 }
 for(const input of [...inputs].sort((a,b)=>Number(a.list)-Number(b.list))){
  for(let n=0;n<input.min;n++)if(!assign(input))break;
 }
 for(const input of inputs)if(input.list){
  for(const ref of input.matches)if(!owner.has(ref))owner.set(ref,input);
  // A scalar may still hold a list item while a scalar-only pick is free.
  while(owner.size<refs.length&&assign(input))continue;
 }

 const args=ports.map(p=>p.default===undefined?'':JSON.stringify(p.default));
 const missing:string[]=[],ambiguous:string[]=[];
 const counts=new Map<Input,number>();
 for(const input of inputs){
  const assigned=input.matches.filter(r=>owner.get(r)===input);
  counts.set(input,assigned.length);
  args[input.index]=input.list?referenceList(assigned):assigned[0]??'';
  if(assigned.length<input.min)missing.push(ports[input.index].label);
 }
 // Another assignment exists if a chain of replacements can return to
 // the starting port or reach an unused pick. A spare list item can
 // move only if another list can absorb the displaced pick.
 for(const start of inputs){
  const seen=new Set<Input>();
  function alternative(input:Input):boolean{
   if(seen.has(input))return false;
   seen.add(input);
   return input.matches.some(ref=>{
    const other=owner.get(ref);
    if(other===input)return false;
    if(!other||other===start||alternative(other))return true;
    return counts.get(other)!>other.min&&inputs.some(p=>p.list&&p!==other&&(p===start||alternative(p)))
   })
  }
  if(alternative(start))ambiguous.push(ports[start.index].label);
 }
 const unused=refs.filter(r=>!owner.has(r)),used=owner.size;
 return {args,unused,used,missing,ambiguous,rank:!used?0:missing.length?1:unused.length?2:3};
}
