import ts from 'typescript';
import {collectValues,memberEntries,type Command,type Value} from '../portable-project/core.ts';
import type {Visibility} from './visibility.ts';
export type Files=Record<string,string>;
export type ProjectFiles=Record<string,string|Uint8Array>;
export type Evaluation={values:Record<string,Value>;commands:Command[];display:string[];groups:Record<string,string[]>;visibility?:Visibility};
export type CompileCache=Map<string,{source:string;code:string}>;
export function evaluate(files:ProjectFiles,compiledCache?:CompileCache,assets:Record<string,import("../portable-project/rhino-reference.ts").RhinoAsset>={}):Evaluation{
 const cache=new Map<string,{exports:Record<string,unknown>}>();
 const load=(name:string):Record<string,unknown>=>{
  if(typeof files[name]!=='string'||!name.endsWith('.ts'))throw Error('Missing local module: '+name);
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
 if(Object.values(files).reduce((s,t)=>s+(typeof t==='string'?t.length:0),0)>500000)throw Error('Project source exceeds 500 KB');
 if(files['rhino-reference.ts']) (load('rhino-reference.ts').setRhinoAssets as (a:typeof assets)=>void)(assets);
 const p=load('project.ts');
 const values=collectValues(p);for(const v of Object.values(values))memberEntries(v);
 return {values,commands:Array.isArray(p.commands)?(p.commands as Command[]).filter(c=>c&&typeof c.name==="string"&&Array.isArray(c.ports)):[],display:Array.isArray(p.display)?p.display as string[]:Object.keys(values),groups:p.groups&&typeof p.groups==='object'?p.groups as Record<string,string[]>:{},visibility:p.visibility&&typeof p.visibility==='object'?p.visibility as Visibility:{}};
}


