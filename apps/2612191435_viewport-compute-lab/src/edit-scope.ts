import type {Command,Member} from '../portable-project/core.ts';
import type {Argument,Definition} from './portable-source.ts';
import type {Port} from '../portable-project/core.ts';
// A member override is local by the project command's explicit contract, not by selection depth.
export function memberOverrideScope(cmd:Command|undefined,def:Definition|undefined,member:Member|undefined,path:string[]){
 const override=cmd?.memberOverride;if(!override||!member||path.length!==1)return;
 const arg=def?.args[override.argument],value=arg?.literal;
 return arg?.editable&&value!==null&&typeof value==='object'&&!Array.isArray(value)&&typeof member.properties[override.property]==='number'?override:undefined
}
export function writableInput(port:Port,arg:Argument){
 return arg.editable&&(port.kind==='reference'?!!arg.ref:port.kind==='objects'?!!arg.refs||!!arg.ref:arg.literal!==undefined)
}
