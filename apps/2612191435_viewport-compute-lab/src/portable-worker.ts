import {evaluate,type ProjectFiles,type CompileCache} from './portable-eval.ts';
import {decodeAssets} from './rhino-browser.ts';
import {declaredEngine,type Smlib} from './smlib-host.ts';
const compiled:CompileCache=new Map();
self.onmessage=async(event:MessageEvent<ProjectFiles|{preview:true;files:ProjectFiles}>)=>{
 const input=event.data,preview=input.preview===true&&typeof input.files==='object'&&!(input.files instanceof Uint8Array),files=(preview?input.files:input) as ProjectFiles;
 let engine:Smlib|undefined;const started=performance.now();let loadMs=0,evaluationMs=0;
 try{
  const assets=await decodeAssets(files);
  const loading=performance.now();engine=await declaredEngine(files);loadMs=performance.now()-loading;
  const evaluating=performance.now(),result=evaluate(files,compiled,assets,preview,engine);evaluationMs=performance.now()-evaluating;
  if(engine?.memoryUsage().crashes)throw Error('SMLib kernel fault; restart worker');
  self.postMessage({result,preview,...(engine?{qualificationMetrics:{loadMs,evaluationMs,workerMs:performance.now()-started,memory:engine.memoryUsage()}}:{})});
 }catch(e){const memory=engine?.memoryUsage();self.postMessage({error:e instanceof Error?e.message:String(e),restartRequired:!!memory?.crashes,...(memory?{qualificationMetrics:{loadMs,evaluationMs,workerMs:performance.now()-started,memory}}:{})})}
};
