import { spawn } from "node:child_process";
import { mkdtemp, readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const [browser, base, output = "archbook-screenshots", variant = "01-vanillajs"] = process.argv.slice(2);
if (!browser || !base) throw Error("Pass Chromium executable and served prototype URL");
const profile = await mkdtemp(join(tmpdir(), "ui-lab-chrome-"));
const chrome = spawn(browser, ["--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--disable-background-networking","--use-angle=swiftshader","--enable-unsafe-swiftshader", "--no-first-run", "--remote-debugging-port=0", "--user-data-dir="+profile, "about:blank"], {stdio:"ignore"});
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
  await send("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  const preview="02-test/"+variant+"/index.html";
  await send("Page.navigate",{url:new URL(preview,base).href});
  await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('[aria-label=\"3D model viewport\"]')"),25000);
  await until(()=>evaluate("document.querySelector('[aria-label=\"3D model viewport\"]').width>40"));
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,variant+"-"+name+".png"),Buffer.from(r.data,"base64"))};
  async function click(selector,modifiers=0){
    const rect=await evaluate("(()=>{const n=document.querySelector("+JSON.stringify(selector)+");if(!n)return null;const r=n.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}})()");
    assert.ok(rect&&rect.w>0&&rect.h>0,"Visible "+selector);
    const point={x:rect.x,y:rect.y};await send("Input.dispatchMouseEvent",{type:"mouseMoved",...point});
    await send("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,modifiers,...point});await send("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,modifiers,...point});await delay(70);
  }
  const clickText=async(label,within="body")=>{const selector=await evaluate("(()=>{document.querySelectorAll('[data-test-click=yes]').forEach(n=>n.removeAttribute('data-test-click'));const n=[...document.querySelector("+JSON.stringify(within)+").querySelectorAll('button,[role=tab],[role=option],ui-command-item,[cmdk-item]')].find(n=>n.textContent.trim()==="+JSON.stringify(label)+"&&n.checkVisibility());if(!n)return null;n.dataset.testClick='yes';return '[data-test-click=yes]'})()");assert.ok(selector,"Visible text: "+label);await click(selector);await evaluate("document.querySelector('[data-test-click=yes]')?.removeAttribute('data-test-click')");};
  async function input(selector,value){await evaluate("(()=>{const n=document.querySelector("+JSON.stringify(selector)+");n.focus();const proto=n instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:n instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(n,"+JSON.stringify(value)+");n.dispatchEvent(new Event('input',{bubbles:true}));n.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(70);}
  function leaf(id){const base='[data-object-id="'+id+'"]';return variant==="03-ui-sdk"?base+" ui-tree-item-label":variant==="04-shadcn-html"?base+" button":base}
  const inspector='textarea[aria-label="Object JSON"]',search='input[aria-label="Search Explorer"]';
  const selected=(id)=>evaluate("(()=>{const e=document.querySelector("+JSON.stringify(inspector)+");try{return JSON.parse(e.value).id==="+JSON.stringify(id)+"}catch{return false}})()");
  await screenshot("initial-light");
  await click(leaf("roof"));await until(()=>selected("roof"));await click(leaf("base"),2);
  await until(()=>evaluate("(()=>{try{const a=JSON.parse(document.querySelector('textarea').value);return Array.isArray(a)&&a.some(o=>o.id==='roof')&&a.some(o=>o.id==='base')}catch{return false}})()"));
  await click(leaf("roof"));await until(()=>selected("roof"));
  await input(search,"column");await until(()=>evaluate("document.querySelectorAll('[data-panel=project] [data-object-id]').length===4"));await input(search,"");await until(()=>evaluate("document.querySelectorAll('[data-panel=project] [data-object-id]').length===7"));
  const material=JSON.parse(await evaluate("document.querySelector('textarea').value"));material.name="Timber canopy";material.material="Timber";material.size[2]=.7;
  await input(inspector,JSON.stringify(material,null,2));await clickText("Save",'[data-panel=inspector]');await until(()=>evaluate("document.querySelector('[data-panel=project] [data-object-id=roof]').textContent.includes('Timber canopy')"));
  await clickText("Undo","header");await until(()=>evaluate("document.querySelector('[data-panel=project] [data-object-id=roof]').textContent.includes('Canopy')&&!document.querySelector('[data-panel=project] [data-object-id=roof]').textContent.includes('Timber')"));
  await clickText("Redo","header");await until(()=>evaluate("document.querySelector('[data-panel=project] [data-object-id=roof]').textContent.includes('Timber canopy')"));
  await screenshot("selected-edited");
  async function command(name){
    await click('button[aria-label="Commands"]');
    const search=await until(()=>evaluate("(()=>{document.querySelectorAll('[data-test-search=yes]').forEach(n=>n.removeAttribute('data-test-search'));const e=[...document.querySelectorAll('input[aria-label=\"Search commands\"]')].find(n=>n.checkVisibility());if(!e)return null;e.dataset.testSearch='yes';return 'input[data-test-search=yes]'})()"));
    await input(search,name);await clickText(name);await delay(120);
  }
  await command("Open Canvas");await until(()=>evaluate("!!document.querySelector('[data-panel=canvas] svg')"));
  await screenshot("canvas");
  await clickText("Model Editor");await until(()=>evaluate("!!document.querySelector('[aria-label=\"3D model viewport\"]')"));
  // Resize using the primitive's own keyboard behavior.
  const width=await evaluate("document.querySelector('[data-stack=s1]').getBoundingClientRect().width");
  await evaluate("document.querySelector('[role=separator]').focus()");
  await send("Input.dispatchKeyEvent",{type:"keyDown",key:"ArrowRight",code:"ArrowRight"});await send("Input.dispatchKeyEvent",{type:"keyUp",key:"ArrowRight",code:"ArrowRight"});
  await until(()=>evaluate("Math.abs(document.querySelector('[data-stack=s1]').getBoundingClientRect().width-"+width+")>2"));
  await command("Open Console");await until(()=>evaluate("!!document.querySelector('[data-panel=console]')"));const previousConsoleStack=await evaluate("document.querySelector('[data-panel=console]').closest('[data-stack]').dataset.stack");
  // Native drag-and-drop contract used by each stack's dock adapter. Dispatch
  // actual DragEvents, with a DataTransfer and the target's bottom drop zone.
  await evaluate("(()=>{const tab=[...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.trim()==='Console');const target=document.querySelector('[data-stack=s3]');const r=target.getBoundingClientRect(),dt=new DataTransfer();tab.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));target.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.bottom-3,dataTransfer:dt}));target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,clientX:r.left+r.width/2,clientY:r.bottom-3,dataTransfer:dt}));return true})()");
  await until(()=>evaluate("document.querySelector('[data-panel=console]')?.closest('[data-stack]')?.dataset.stack!=="+JSON.stringify(previousConsoleStack)));
  await click('button[aria-label="Close Console"]');await until(()=>evaluate("!document.querySelector('[data-panel=console]')"));
  await command("Reset workspace");await until(()=>evaluate("document.querySelectorAll('[data-stack]').length===3"));
  await send("Page.navigate",{url:new URL(preview+"?theme=dark",base).href});await until(()=>evaluate("!!document.querySelector('[aria-label=\"3D model viewport\"]')&&document.documentElement.dataset.theme==='dark'"));await screenshot("initial-dark");
  // Distinguish actual loaded resources from authored UI bytes.
  const metrics=await evaluate("(()=>{const nav=performance.getEntriesByType('navigation')[0],r=performance.getEntriesByType('resource');return {decodedBytes:nav.decodedBodySize+r.reduce((s,e)=>s+e.decodedBodySize,0),resources:r.length+1,viewportCanvas:!!document.querySelector('canvas')};})()");
  assert.deepEqual(errors,[]);await writeFile(join(output,variant+"-result.json"),JSON.stringify({variant,checks:"Passed",metrics},null,2));
  console.log(variant+": selection, filter, editing, undo/redo, commands, canvas, resize, dock and theme passed.");
} catch(error){console.error(variant+" diagnostic",await evaluate?.("({url:location.href,html:document.body.innerHTML.slice(0,16000),active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
