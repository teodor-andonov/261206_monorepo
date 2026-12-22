import ts from 'typescript';
import {collectValues,memberEntries,type Command,type Value} from '../portable-project/core.ts';
import type {TraceRule} from './trace-model.ts';
export type Files=Record<string,string>;
export type Evaluation={values:Record<string,Value>;commands:Command[];display:string[];groups:Record<string,string[]>;traceRules?:TraceRule[]};
export type CompileCache=Map<string,{source:string;code:string}>;
export function evaluate(files:Files,compiledCache?:CompileCache):Evaluation{
 const cache=new Map<string,{exports:Record<string,unknown>}>();
 const load=(name:string):Record<string,unknown>=>{
  if(!Object.hasOwn(files,name)||!name.endsWith('.ts'))throw Error('Missing local module: '+name);
  if(cache.has(name))return cache.get(name)!.exports;
  const module={exports:{} as Record<string,unknown>};cache.set(name,module);
  let compiled=compiledCache?.get(name);
  if(!compiled||compiled.source!==files[name]){const fresh=ts.transpileModule(files[name],{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.CommonJS},reportDiagnostics:true,fileName:name});
   if(fresh.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error))throw Error(fresh.diagnostics.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; '));
   compiled={source:files[name],code:fresh.outputText};compiledCache?.set(name,compiled);
  }
  const requireLocal=(ref:string)=>{
   if(!/^\.\.?\/[A-Za-z0-9_./-]+\.ts$/.test(ref))throw Error('Use relative local .ts imports: '+ref);
   const parts=name.split('/').slice(0,-1);
   for(const segment of ref.split('/')){if(segment==='.')continue;if(segment==='..'){if(!parts.length)throw Error('Import escapes project: '+ref);parts.pop()}else parts.push(segment)}
   return load(parts.join('/'));
  };
  new Function('exports','module','require',compiled.code)(module.exports,module,requireLocal);
  return module.exports;
 };
 if(Object.values(files).reduce((s,t)=>s+t.length,0)>500000)throw Error('Project source exceeds 500 KB');
 const p=load('project.ts');
 const values=collectValues(p);for(const v of Object.values(values))memberEntries(v);
 return {values,commands:Array.isArray(p.commands)?(p.commands as Command[]).filter(c=>c&&typeof c.name==="string"&&Array.isArray(c.ports)):[],display:Array.isArray(p.display)?p.display as string[]:Object.keys(values),traceRules:Array.isArray(p.traceRules)?p.traceRules.filter((x):x is TraceRule=>!!x&&typeof x.producer==='string'&&typeof x.cellSource==='string'&&Array.isArray(x.guideSets)&&x.guideSets.every((g:unknown)=>typeof g==='string')):[],groups:p.groups&&typeof p.groups==='object'?p.groups as Record<string,string[]>:{}};
}

