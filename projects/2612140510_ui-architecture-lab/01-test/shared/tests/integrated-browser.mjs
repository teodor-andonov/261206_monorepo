import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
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
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await mkdir(output,{recursive:true});
  const preview="assets/react.html";
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=async(selector,value)=>{await evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.focus();const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,"+JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(40);};
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url:base});await until(()=>evaluate("document.querySelector('#stack')?.options.length===9"));await evaluate(queryScript);
  const change=async(selector,value)=>evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  const inspect=async name=>evaluate("[...document.querySelectorAll('#inspection-tabs button')].find(b=>b.textContent==="+JSON.stringify(name)+").click()");
  const counts="([...document.querySelectorAll('#previews iframe')].map(f=>f.contentDocument?.querySelector('.hint')?.textContent))";
  const findButton="(f=>{const d=f.contentDocument;return d?.querySelector('#demo button')||d?.querySelector('lab-action')?.shadowRoot?.querySelector('button')})";
  await until(()=>evaluate("!!document.querySelector('#previews iframe')?.contentDocument?.querySelector('.hint')"));
  await click('[data-mode=component]');
  for(const id of ["C","D","E","F","G","H","I","J"]){
    await change("#compare",id);await until(()=>evaluate(counts+".length===2&&"+counts+".every(t=>t==='Activated 0 times')"));
    await evaluate(findButton+"(document.querySelectorAll('#previews iframe')[1]).click()");
    await until(()=>evaluate(counts+"[1]==='Activated 1 times'&&"+counts+"[0]==='Activated 0 times'"));
    await inspect("State");await until(()=>evaluate("document.querySelectorAll('#inspection-content pre').length===2&&document.querySelectorAll('#inspection-content pre')[1].textContent.includes('\"count\": 1')"));
    await inspect("Source");await until(()=>evaluate("[...document.querySelectorAll('#inspection-content pre')].length===2&&[...document.querySelectorAll('#inspection-content pre')].every(p=>p.textContent.length>60)"));
    await inspect("DOM");await until(()=>evaluate("document.querySelectorAll('#inspection-content pre').length>=2"));
    await inspect("Events");await until(()=>evaluate("document.querySelectorAll('#inspection-content pre')[1]?.textContent.includes('click')"));
    await evaluate("document.documentElement.dataset.theme='dark';window.dispatchEvent(new Event('testlab:themechange'))");
    await until(()=>evaluate("[...document.querySelectorAll('#previews iframe')].every(f=>f.contentDocument.documentElement.dataset.theme==='dark')"));
    await click("#reset");await until(()=>evaluate(counts+".every(t=>t==='Activated 0 times')"));
    await evaluate("document.documentElement.dataset.theme='light';window.dispatchEvent(new Event('testlab:themechange'))");
    console.log("Independent host state, source, DOM, events, theme and reset: A / "+id+" passed");
  }
  await inspect("Metrics");await until(()=>evaluate("document.querySelector('.comparison-metrics table')?.querySelectorAll('tbody tr').length===9"));
  await screenshot("integrated-metrics");
  await inspect("Edit");assert.equal(await evaluate("document.querySelector('#inspection-content iframe').getAttribute('sandbox')"),"allow-scripts");
  await click('[data-mode=learn]');await until(()=>evaluate("document.querySelectorAll('#lesson .topics button').length===10"));
  await inspect("Explanation");await until(()=>evaluate("document.querySelectorAll('.explain-stack').length===2"));
  await screenshot("integrated-guide");
  assert.deepEqual(errors,[]);console.log("Integrated lab guide, metrics and isolated comparison checks passed.");
} catch(error){console.error("Integrated diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
