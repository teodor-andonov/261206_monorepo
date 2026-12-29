import {dataReferences} from './data-references.ts';
import {computeGraph} from './compute-graph.ts';
import {definitions,editArgument,editDisplay,editVisibility,replaceSpan} from './portable-source.ts';
import {listReferences} from './command-session.ts';
import type {Evaluation} from './portable-eval.ts';
import type {Value,Member,Port,PageItem} from '../portable-project/core.ts';
import type {Pick} from './viewport.ts';

export function acceptsPort(value:Value|Member|undefined,port:Port):boolean{
 if(!value||port.accept?.length&&!port.accept.includes(value.kind))return false;
 if(port.collectionOf?.length&&value.kind==='collection'){
  const allowed=(v:Value|Member):boolean=>port.collectionOf!.includes(v.kind)||v.kind==='collection'&&!!v.members?.length&&v.members.every(allowed);
  return !!value.members?.length&&value.members.every(allowed);
 }
 return true;
}

// Patch input edits can refer to a newly drawn curve. Relocate only the
// later, traceable authored prerequisites, preserving their original order;
// never reorder an opaque expression or any unrelated statement.
export function editPatchSource(source:string,model:Evaluation,name:string,args:string[]):string{
 const defs=definitions(source),target=defs.get(name),command=model.commands.find(c=>c.name===target?.command);
 if(!target||command?.name!=='discoverPatches'||args.length>command.ports.length||args.length<2)throw Error('Choose an authored Patch call');
 const index=dataReferences(model.values),graph=new Map(computeGraph(source,model).map(n=>[n.name,n]));
 const roots=listReferences(args[0]).map(ref=>{
  const found=index.resolve(ref);
  if(!found||!acceptsPort(found.value,command.ports[0]))throw Error('Choose only curves or lists of curves');
  return found.pick.name;
 });
 const move=new Set<string>(),visiting=new Set<string>();
 function visit(n:string){
  if(n===name||visiting.has(n))throw Error('This input would create a cycle through '+name);
  const d=defs.get(n);if(!d)throw Error('Cannot locate the declaration for '+n);
  if(d.from<target!.from)return;
  if(move.has(n))return;
  const node=graph.get(n),known=!!d.command&&model.commands.some(c=>c.name===d.command);
  if(!node||node.partial||!(known||d.value.editable)||[...defs.values()].some(other=>other.name!==n&&other.from===d.from))throw Error('Cannot safely move '+n+' before '+name+'; edit its source order in Script');
  visiting.add(n);
  for(const input of node.inputs)for(const r of input.refs)visit(r.pick.name);
  visiting.delete(n);move.add(n);
 }
 roots.forEach(visit);
 let next=source;
 for(const [i,value] of args.entries()){
  const before=target.args[i];if(before){if(value!==before.text)next=editArgument(next,name,i,value)}
  else if(value!==JSON.stringify(command.ports[i].default)){const d=definitions(next).get(name)!;next=replaceSpan(next,d.value,d.value.text.slice(0,-1)+', '+value+')')}
 }
 if(!move.size)return next;
 const updated=definitions(next),statements=[...move].map(n=>updated.get(n)!).sort((a,b)=>a.from-b.from);
 const at=updated.get(name)!.from,block=statements.map(s=>s.text).join('\n')+'\n';
 for(const s of statements.slice().reverse())next=replaceSpan(next,s,'');
 return next.slice(0,at)+block+next.slice(at);
}

// Delete authored calls, never generated members. Only bookkeeping references
// are removed automatically; real design and publication dependencies block.
export function deleteBindings(source:string,model:Evaluation,picks:Pick[]):string{
 if(!picks.length)throw Error('Select authored calls to delete');
 if(picks.some(p=>p.member))throw Error('Generated results cannot be deleted directly. Edit their producing call or select the whole binding.');
 const names=new Set(picks.map(p=>p.name)),defs=definitions(source),index=dataReferences(model.values);
 for(const n of names)if(!defs.has(n)||!model.values[n]||['display','groups','visibility','commands'].includes(n))throw Error('Select an authored project binding');
 const removed=(ref:unknown)=>typeof ref==='string'&&names.has(index.resolve(ref)?.pick.name??ref);
 const consumers=new Set<string>();
 for(const n of computeGraph(source,model))if(!names.has(n.name)&&n.inputs.some(i=>i.refs.some(r=>names.has(r.pick.name))))consumers.add(n.name);
 for(const [n,value] of Object.entries(model.values))if(!names.has(n)){
  const p=value.properties;
  if(value.kind==='view'&&Array.isArray(p?.objects)&&p.objects.some(removed))consumers.add(n);
  if(value.kind==='page'&&Array.isArray(p?.items)&&(p.items as PageItem[]).some(item=>removed(item.ref)))consumers.add(n);
  if(value.kind==='placement'&&removed(p?.ref))consumers.add(n);
 }
 if(consumers.size)throw Error('Still used by '+[...consumers].join(', ')+'. Select these calls too, or change their inputs first.');
 let next=source;
 const display=model.display.filter(n=>!removed(n));
 if(display.length!==model.display.length&&defs.has('display'))next=editDisplay(next,display);
 const groups=Object.fromEntries(Object.entries(model.groups).map(([n,items])=>[n,items.filter(i=>!removed(i))]));
 if(JSON.stringify(groups)!==JSON.stringify(model.groups)){
  const d=definitions(next).get('groups');if(!d?.value.editable||!d.value.literal)throw Error('Edit computed groups in Script before deleting');
  next=replaceSpan(next,d.value,JSON.stringify(groups));
 }
 const visibility=Object.fromEntries(Object.entries(model.visibility??{}).filter(([n])=>!names.has(n)).map(([n,v])=>[n,{...(v.show?{show:v.show.filter(i=>!removed(i))}:{}),...(v.hide?{hide:v.hide.filter(i=>!removed(i))}:{})}]));
 if(JSON.stringify(visibility)!==JSON.stringify(model.visibility??{}))next=editVisibility(next,visibility);
 const updated=definitions(next),spans=[...names].map(n=>updated.get(n)!);
 for(const span of spans)if([...updated.values()].some(d=>d.from===span.from&&!names.has(d.name)))throw Error('Select all bindings in the same declaration, or edit Script');
 for(const span of [...new Map(spans.map(d=>[d.from,d])).values()].sort((a,b)=>b.from-a.from))next=replaceSpan(next,span,'');
 return next;
}
