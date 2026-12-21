import {evaluate,type Files} from './portable-eval.ts';
self.onmessage=(event:MessageEvent<Files>)=>{
 try{self.postMessage({result:evaluate(event.data)})}catch(e){self.postMessage({error:e instanceof Error?e.message:String(e)})}
};

