import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function withChromium(browser,action){
const profile=await mkdtemp(join(tmpdir(),"penbook-offline-profile-"));
const child=spawn(browser,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--disable-default-apps","--no-first-run","--remote-debugging-port=0","--remote-debugging-address=127.0.0.1","--remote-allow-origins=*","--user-data-dir="+profile,"about:blank"],{stdio:"ignore"});
let ws;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,message,limit=30000){
  const deadline=Date.now()+limit;
  let error;
  while(Date.now()<deadline){try{const result=await fn();if(result)return result;}catch(e){error=e;}await delay(200);}
  throw Error(message+(error?": "+error.message:""));
}
try{
  const port=await until(async()=>Number((await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]),"DevTools port unavailable");
  const target=await until(async()=>{const list=await (await fetch("http://127.0.0.1:"+port+"/json/list")).json();return list.find(t=>t.type==="page")?.webSocketDebuggerUrl;},"page target unavailable");
  ws=new WebSocket(target);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  let seq=0;const pending=new Map();
  ws.addEventListener("message",event=>{
    const v=JSON.parse(event.data);
    if(v.id&&pending.has(v.id)){const {resolve,reject}=pending.get(v.id);pending.delete(v.id);if(v.error)reject(Error(v.error.message));else resolve(v.result);}
  });
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));
    setTimeout(()=>{if(pending.delete(id))reject(Error("CDP timeout: "+method));},90000).unref();
  });
  async function evaluate(expression){
    const out=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(out.exceptionDetails)throw Error(out.exceptionDetails.exception?.description||out.exceptionDetails.text);
    return out.result.value;
  }
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable");
  await send("Network.setCacheDisabled",{cacheDisabled:true});
  return await action({send,evaluate,until});
}finally{
  ws?.close();child.kill("SIGTERM");await delay(400);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
}
export { withChromium };
