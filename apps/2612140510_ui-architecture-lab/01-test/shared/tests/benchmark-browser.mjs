import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir,cpus,platform,release } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const [browser, base, output = "reference-screenshots", variant = "A"] = process.argv.slice(2);
if (!browser || !base) throw Error("Pass Chromium executable and served prototype URL");
const profile = await mkdtemp(join(tmpdir(), "ui-lab-chrome-"));
const chrome = spawn(browser, ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-networking", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir="+profile, "about:blank"], {stdio:"ignore"});
let socket, evaluate;
const errors = [];
async function until(fn, ms=10000) {
  const end=Date.now()+ms;
  while(Date.now()<end) { const value=await fn(); if(value)return value; await delay(100); }
  throw Error("Timed out waiting for browser condition");
}
try {
  const port=await until(async()=>{try{return (await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]}catch{return null}},25000);
  const target=await until(async()=>{try{return (await (await fetch("http://127.0.0.1:"+port+"/json/list")).json()).find(x=>x.type==="page")}catch{return null}});
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true})});
  let id=0; const pending=new Map();
  socket.addEventListener("message",event=>{const msg=JSON.parse(event.data),p=pending.get(msg.id);if(p){pending.delete(msg.id);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result)}else if(msg.method==="Runtime.exceptionThrown")errors.push(msg.params.exceptionDetails.text+" "+(msg.params.exceptionDetails.exception?.description||""));});
  function send(method,params={}){return new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});socket.send(JSON.stringify({id:n,method,params}));});}
  evaluate=async function(expression){const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
  await send("Runtime.enable");await send("Network.enable");await send("Network.setCacheDisabled",{cacheDisabled:true});
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await mkdir(output,{recursive:true});
  const previews={A:"assets/native.html",C:"assets/components.html",D:"assets/basecoat.html",E:"assets/shadcn-html.html",F:"assets/franken.html",G:"assets/sdk.html",H:"assets/react.html",I:"assets/react-base.html",J:"assets/react-sdk.html"};
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(preview,example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=async(selector,value)=>{await evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.focus();const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,"+JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(40);};
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  const result={method:"Chromium headless, 800x440 light, cache disabled. Three fresh navigations per stack and fixture. Readiness = first actual button/IDE plus settled document, sampled via CDP; not first paint. Five programmatic button clicks per navigation, measured from DOM click to observed text update and next animation frame; not real pointer or input-to-photon latency. Resource decoded bytes include initial document and its requested resources, not all installed package bytes.",environment:{browser:(await send("Browser.getVersion")).product,platform:platform(),osRelease:release(),cpu:cpus()[0]?.model},stacks:{}};
  const median=xs=>{const s=[...xs].sort((a,b)=>a-b);return s[Math.floor(s.length/2)]};
  for(const [id,preview] of Object.entries(previews)){
    const cases={};
    for(const example of ["button","ide"]){
      const runs=[];
      for(let n=0;n<3;n++){
        await open(preview,example);
        await until(()=>evaluate(example==="ide"?"!!document.querySelector('.viewport svg')":"!!window.__labQuery('button')"));
        const timing=await evaluate("(()=>{const nav=performance.getEntriesByType('navigation')[0],res=performance.getEntriesByType('resource');return {observedReadyMs:performance.now(),loadEventEndMs:nav.loadEventEnd,decodedBodyBytes:nav.decodedBodySize+res.reduce((n,e)=>n+e.decodedBodySize,0),resources:res.length+1};})()");
        if(example==="button"){
          timing.clickToObservedFrameMs=await evaluate("(async()=>{const result=[];for(let i=1;i<=5;i++){const t=performance.now();window.__labQuery('button').click();await new Promise((resolve,reject)=>{function frame(){if(document.querySelector('.hint')?.textContent.includes('Activated '+i+' times'))resolve();else if(performance.now()-t>3000)reject(Error('No update'));else requestAnimationFrame(frame)}requestAnimationFrame(frame)});result.push(performance.now()-t)}return result})()");
        }
        runs.push(timing);
      }
      cases[example]={runs,medianReadyMs:median(runs.map(x=>x.observedReadyMs)),medianDecodedBytes:median(runs.map(x=>x.decodedBodyBytes)),medianClickToObservedFrameMs:example==="button"?median(runs.flatMap(x=>x.clickToObservedFrameMs)):null};
    }
    result.stacks[id]=cases;console.log(id,JSON.stringify(Object.fromEntries(Object.entries(cases).map(([k,v])=>[k,{ready:v.medianReadyMs,bytes:v.medianDecodedBytes,click:v.medianClickToObservedFrameMs}]))));
  }
  await writeFile(join(output,"runtime-metrics.json"),JSON.stringify(result,null,2)+"\n");
} catch(error){console.error("Benchmark diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
