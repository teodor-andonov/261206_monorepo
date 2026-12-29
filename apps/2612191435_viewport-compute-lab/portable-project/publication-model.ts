import {collectValues,memberEntries,type Command,type Value} from './core.ts';
import type {Visibility} from './visibility.ts';
export type ProjectFiles=Record<string,string|Uint8Array>;
export type Evaluation={values:Record<string,Value>;commands:Command[];display:string[];groups:Record<string,string[]>;visibility?:Visibility};
export function collectEvaluation(p:Record<string,unknown>):Evaluation{
 const values=collectValues(p);for(const v of Object.values(values))memberEntries(v);
 return {values,commands:Array.isArray(p.commands)?(p.commands as Command[]).filter(c=>c&&typeof c.name==='string'&&Array.isArray(c.ports)):[],display:Array.isArray(p.display)?p.display as string[]:Object.keys(values),groups:p.groups&&typeof p.groups==='object'?p.groups as Record<string,string[]>:{},visibility:p.visibility&&typeof p.visibility==='object'?p.visibility as Visibility:{}};
}
