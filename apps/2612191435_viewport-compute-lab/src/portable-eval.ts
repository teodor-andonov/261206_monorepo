import ts from 'typescript';
import type {Command,Value} from '../portable-project/runtime.ts';
export type Files=Record<string,string>;
export type Evaluation={values:Record<string,Value>;commands:Command[];display:string[];groups:Record<string,string[]>};
export function evaluate(files:Files):Evaluation{
 const cache=new Map<string,{exports:Record<string,unknown>}>();
 const load=(name:string):Record<string,unknown>=>{
  if(!Object.hasOwn(files,name)||!name.endsWith('.ts'))throw Error('Missing local module: '+name);
  if(cache.has(name))return cache.get(name)!.exports;
  const module={exports:{} as Record<string,unknown>};cache.set(name,module);
  const compiled=ts.transpileModule(files[name],{compilerOptions:{target:ts.ScriptTarget.ES2023,module:ts.ModuleKind.CommonJS},reportDiagnostics:true,fileName:name});
  if(compiled.diagnostics?.some(x=>x.category===ts.DiagnosticCategory.Error))throw Error(compiled.diagnostics.map(x=>ts.flattenDiagnosticMessageText(x.messageText,' ')).join('; '));
  const requireLocal=(ref:string)=>{
   if(!/^\.\/[A-Za-z0-9_-]+\.ts$/.test(ref))throw Error('Use local .ts imports in the portable prototype: '+ref);
   return load(ref.slice(2));
  };
  new Function('exports','module','require',compiled.outputText)(module.exports,module,requireLocal);
  return module.exports;
 };
 if(Object.values(files).reduce((s,t)=>s+t.length,0)>500000)throw Error('Project source exceeds 500 KB');
 const p=load('project.ts');
 const values=Object.fromEntries(Object.entries(p).filter(([,v])=>!!v&&typeof v==='object'&&typeof (v as Value).kind==='string')) as Record<string,Value>;
 return {values,commands:Array.isArray(p.commands)?p.commands as Command[]:[],display:Array.isArray(p.display)?p.display as string[]:Object.keys(values),groups:p.groups&&typeof p.groups==='object'?p.groups as Record<string,string[]>:{}};
}

