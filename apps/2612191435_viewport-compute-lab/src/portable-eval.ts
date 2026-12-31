import ts from 'typescript';
import {declaresSmlib,SMLIB_PACKAGE,type Smlib} from './smlib-host.ts';
import {collectEvaluation,type Evaluation,type ProjectFiles} from '../portable-project/publication-model.ts';
export type {Evaluation,ProjectFiles} from '../portable-project/publication-model.ts';
export type Files=Record<string,string>;
export type CompileCache=Map<string,{source:string;code:string}>;
const boundaryCaches=new WeakMap<CompileCache,{source:string;cache:Map<string,import('../portable-project/core.ts').Primitive[]>}>();
export function evaluate(files:ProjectFiles,compiledCache?:CompileCache,assets:Record<string,import("../portable-project/rhino-reference.ts").RhinoAsset>={},interactivePreview=false,engine?:Smlib):Evaluation{
 const run=()=>evaluateProject(files,compiledCache,assets,interactivePreview,engine);
 if(!engine)return run();
 // Free native intermediates even when an authored function forgets to scope
 // them. All returned values must be transferable plain design data.
 return engine.scope(()=>{
  const result=run(),seen=new WeakSet<object>();
  const visit=(v:unknown)=>{
   if(!v||typeof v!=='object'||seen.has(v))return;seen.add(v);
   const proto=Object.getPrototypeOf(v);
   if(ArrayBuffer.isView(v)||v instanceof ArrayBuffer)return;
   if(proto!==Object.prototype&&proto!==Array.prototype&&proto!==null)throw Error('Native objects must stay inside evaluation; return plain data and preview buffers');
   for(const child of Object.values(v))visit(child);
  };
  visit(result);return result;
 });
}
function evaluateProject(files:ProjectFiles,compiledCache:CompileCache|undefined,assets:Record<string,import("../portable-project/rhino-reference.ts").RhinoAsset>,interactivePreview:boolean,engine?:Smlib):Evaluation{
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
   if(ref===SMLIB_PACKAGE){if(!declaresSmlib(files))throw Error('Declare the pinned SMLib dependency in package.json');if(!engine)throw Error('Declared SMLib engine unavailable');return engine}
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
 if(compiledCache&&typeof files['core.ts']==='string'){
  const core=load('core.ts'),set=core.setBoundaryMeshCache,mode=core.setBoundaryPreviewMode;
  if(typeof mode==='function')mode(interactivePreview);
  if(typeof set==='function'){
   let entry=boundaryCaches.get(compiledCache);
   if(!entry||entry.source!==files['core.ts']){entry={source:files['core.ts'],cache:new Map()};boundaryCaches.set(compiledCache,entry)}
   set(entry.cache);
  }
 }
 const p=load('project.ts');
 return collectEvaluation(p);
}
