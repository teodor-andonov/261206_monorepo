import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const [browser,url]=process.argv.slice(2);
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
    setTimeout(()=>{if(pending.delete(id))reject(Error("CDP timeout: "+method));},20000).unref();
  });
  async function evaluate(expression){
    const out=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(out.exceptionDetails)throw Error(out.exceptionDetails.exception?.description||out.exceptionDetails.text);
    return out.result.value;
  }
  await send("Page.enable");await send("Runtime.enable");await send("Network.enable");
  await send("Network.setCacheDisabled",{cacheDisabled:true});
  await send("Page.navigate",{url});
  await until(()=>evaluate('document.documentElement.dataset.previewReady==="true"&&document.documentElement.dataset.offlineReady==="true"&&!!navigator.serviceWorker.controller'),"service worker did not control application");
  // Real time for native filesystem operations; temporary test-only directory.
  const native=await evaluate("(async()=>{\n    const {getSession,workspace}=await import(\"./src/ui/app.js\");\n    const root=await navigator.storage.getDirectory(),name=\"penbook-test-\"+crypto.randomUUID();\n    const folder=await root.getDirectoryHandle(name,{create:true});\n    try{\n      const original=getSession().engine.document;\n      workspace.folder=folder;await workspace.refreshFolder();\n      if(!await workspace.saveInFolder(\"native.html\"))throw Error(\"native HTML write failed: \"+getSession().ui.result.textContent);\n      const entry=workspace.entries.find(x=>x.name===\"native.html\");\n      if(!await workspace.openEntry(entry))throw Error(\"native HTML read failed\");\n      let next=getSession();\n      if(JSON.stringify(next.engine.document)!==JSON.stringify(original))throw Error(\"native HTML roundtrip\");\n      next.engine.context(\"heading\").commit(\"Native write\",p=>{p.data.markdown=\"# Native filesystem\";});next.refresh();\n      if(!await workspace.save())throw Error(\"native save-back failed\");\n      if(!(await (await entry.handle.getFile()).text()).includes(\"Native filesystem\"))throw Error(\"native save-back missing\");\n      if(!await workspace.saveInFolder(\"native.json\"))throw Error(\"native JSON write failed\");\n      const json=workspace.entries.find(x=>x.name===\"native.json\");\n      if(!await workspace.openEntry(json))throw Error(\"native JSON read failed\");\n      if(getSession().engine.block(\"heading\").data.markdown!==\"# Native filesystem\")throw Error(\"native JSON source mismatch\");\n      return true;\n    }finally{workspace.closeFolder();await root.removeEntry(name,{recursive:true});}\n  })()");
  assert.equal(native,true);
  console.log("PASS Chromium native filesystem handles: HTML, JSON, save-back, reopen and cleanup (temporary test-only OPFS)");
  const cache=await evaluate('caches.keys().then(keys=>keys.filter(k=>k.startsWith("testlab-penbook-01-app-")))');
  assert.equal(cache.length,1);
  await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send("Page.navigate",{url:new URL("?offline-test=1",url).href});
  await until(()=>evaluate('location.search==="?offline-test=1"&&navigator.onLine===false&&document.documentElement.dataset.previewReady==="true"&&!!document.querySelector("[data-block-id=heading] h1")'),"offline navigation failed");
  const result=await evaluate('(async()=>{const {getSession}=await import("./src/ui/app.js");const {encodeDocument}=await import("./src/index.js");const s=getSession();const encoded=await encodeDocument(s.engine,s.registry,"html");return {heading:document.querySelector("[data-block-id=heading] h1").textContent,html:encoded.text.includes("document-source"),offline:!navigator.onLine};})()');
  assert.deepEqual(result,{heading:"Penbook foundation",html:true,offline:true});
  console.log("PASS scoped static editor reload and HTML generation with Chromium network offline");
}finally{
  ws?.close();child.kill("SIGTERM");await delay(400);
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
