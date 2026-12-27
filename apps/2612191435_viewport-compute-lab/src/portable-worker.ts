import {evaluate,type ProjectFiles,type CompileCache} from './portable-eval.ts';
import {decodeAssets} from './rhino-browser.ts';
const compiled:CompileCache=new Map();
self.onmessage=async(event:MessageEvent<ProjectFiles>)=>{
 try{self.postMessage({result:evaluate(event.data,compiled,await decodeAssets(event.data))})}catch(e){self.postMessage({error:e instanceof Error?e.message:String(e)})}
};
