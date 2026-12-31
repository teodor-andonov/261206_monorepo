import {evaluate,type ProjectFiles,type CompileCache} from './portable-eval.ts';
import {decodeAssets} from './rhino-browser.ts';
import {declaredEngine} from './smlib-host.ts';
const compiled:CompileCache=new Map();
self.onmessage=async(event:MessageEvent<ProjectFiles|{preview:true;files:ProjectFiles}>)=>{
 const input=event.data,preview=input.preview===true&&typeof input.files==='object'&&!(input.files instanceof Uint8Array),files=(preview?input.files:input) as ProjectFiles;
 try{self.postMessage({result:evaluate(files,compiled,await decodeAssets(files),preview,await declaredEngine(files))})}catch(e){self.postMessage({error:e instanceof Error?e.message:String(e)})}
};
