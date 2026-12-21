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
  const previews={A:"assets/native.html",C:"assets/components.html",D:"assets/basecoat.html",E:"assets/shadcn-html.html",F:"assets/franken.html",G:"assets/sdk.html",H:"assets/react.html",I:"assets/react-base.html",J:"assets/react-sdk.html"};
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(preview,example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=async(selector,value)=>{await evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.focus();const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,"+JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(40);};
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  const results={};
  for(const [id,preview] of Object.entries(previews)){
    await open(preview,"ide");await until(()=>evaluate("!!document.querySelector('.viewport svg')"));
    await until(()=>evaluate("!![...document.querySelectorAll('.ide-toolbar button')].find(b=>b.textContent==='Select all')"));
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.ide-toolbar button')).borderRadius"),"9px",id+" appearance");
    assert.ok(await evaluate("document.querySelector('.ide-toolbar').getBoundingClientRect().top>document.querySelector('.ide-status').getBoundingClientRect().top"),id+" layout");
    await evaluate("[...document.querySelectorAll('.ide-toolbar button')].find(b=>b.textContent==='Select all').click()");
    await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('3 selected')&&['Wall','Slab','Core'].every(n=>document.querySelector('.ide-status').textContent.includes(n))"));
    await evaluate("[...document.querySelectorAll('.ide-toolbar button')].find(b=>b.textContent==='Clear').click()");
    await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('1 selected')&&document.querySelector('.ide-status').textContent.includes('Wall')&&document.querySelector('input[aria-label=material]')?.value==='Concrete'"));
    await input('input[aria-label="material"]',"Timber");await key('input[aria-label="material"]',"Enter");
    await until(()=>evaluate("document.querySelector('input[aria-label=material]')?.value==='Timber'"));
    await evaluate("[...document.querySelectorAll('.ide-toolbar button')].find(b=>b.textContent==='Undo').click()");
    await until(()=>evaluate("document.querySelector('input[aria-label=material]')?.value==='Concrete'"));
    await evaluate("document.activeElement?.blur();document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',ctrlKey:true,bubbles:true,cancelable:true}))");
    const fieldExpression="([...document.querySelectorAll('input')].find(e=>(e.getAttribute('aria-label')||e.placeholder||'').toLowerCase().includes('search command')&&e.checkVisibility()))";
    await until(()=>evaluate("!!"+fieldExpression));
    await evaluate("(()=>{const e="+fieldExpression+";e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'Select all');e.dispatchEvent(new Event('input',{bubbles:true}));return true})()");
    await delay(120);
    const optionExpression="([...document.querySelectorAll('[role=option],.command-item,.uk-cmd-body a,dialog .stack button')].find(e=>e.textContent.trim()==='Select all'&&e.checkVisibility()))";
    await until(()=>evaluate("!!"+optionExpression));
    await evaluate(optionExpression+".click()");
    await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('3 selected')"));
    results[id]={combinedBrowserVerification:"passed",checks:["appearance","toolbar control","material edit and undo","status names","shortcut","clear selection rule","reused command","layout"]};console.log(id+" combined iteration checks passed");
    await screenshot("iteration-"+id);
  }
  await writeFile(join(output,"iteration-browser.json"),JSON.stringify(results,null,2)+"\n");
} catch(error){console.error("Iteration diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
