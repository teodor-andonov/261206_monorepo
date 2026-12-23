import {evaluate,type Files,type CompileCache} from './portable-eval.ts';
const compiled:CompileCache=new Map();
self.onmessage=(event:MessageEvent<Files>)=>{
 try{self.postMessage({result:evaluate(event.data,compiled)})}catch(e){self.postMessage({error:e instanceof Error?e.message:String(e)})}
};

