import {memberAt,type Command,type Member,type Port} from '../portable-project/core.ts';
import type {Argument,Definition} from './portable-source.ts';
import type {Evaluation} from './portable-eval.ts';
// A member override is local by the project command's explicit contract, not by selection depth.
export function memberOverrideScope(cmd:Command|undefined,def:Definition|undefined,member:Member|undefined,path:string[]){
 const override=cmd?.memberOverride;if(!override||!member||path.length!==1)return;
 const arg=def?.args[override.argument],value=arg?.literal;
 return arg?.editable&&value!==null&&typeof value==='object'&&!Array.isArray(value)&&typeof member.properties[override.property]==='number'?override:undefined
}
export function writableInput(port:Port,arg:Argument){
 return arg.editable&&(port.kind==='reference'?!!arg.ref:port.kind==='objects'?!!arg.refs||!!arg.ref:arg.literal!==undefined)
}


// Follow only explicit selection and assembly relationships. The same exact
// returned panel must survive every step, including the producer boundary.
export function panelScope(model:Evaluation,defs:Map<string,Definition>,binding:string,path:string[]){
 const panel=memberAt(model.values[binding],path);
 if(path.length!==2||panel?.kind!=='panel'||typeof panel.properties.depthMm!=='number')return;
 const [key]=path,seen=new Set<string>();
 let name=binding;
 while(!seen.has(name)){
  seen.add(name);
  const def=defs.get(name),command=def?.command;
  if(!def)break;
  if(command==='adaptiveModules'){
   const cmd=model.commands.find(c=>c.name===command);
   const override=memberOverrideScope(cmd,def,memberAt(model.values[name],[key]),[key]);
   if(!override)return {name,reason:'The override argument needs an editable object literal.'};
   return {name,key,override,field:def.args[1]?.ref,local:Object.hasOwn(def.args[override.argument].literal as object,key),depth:Number(panel.properties.depthMm)};
  }
  const refs=command==='assemble'?def.args[0]?.refs:
   command==='filterMembers'||command==='pickMembers'?[def.args[0]?.ref]:undefined;
  const matches=refs?.filter((ref):ref is string=>!!ref&&!!model.values[ref]&&memberAt(model.values[ref],path)===panel);
  if(matches?.length!==1)break;
  name=matches[0];
 }
 return {name,reason:'Cannot trace one generating call through the known references.'}
}
