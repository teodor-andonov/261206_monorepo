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
  const sdk=variant==="J",preview=sdk?"assets/react-sdk.html":"assets/react-base.html";
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=async(selector,value)=>{await evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.focus();const proto=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(e,"+JSON.stringify(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");await delay(40);};
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  async function point(selector){return evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()");}
  async function pointer(selector,button="left",modifiers=0){const p=await point(selector);assert.ok(p,selector);await send("Input.dispatchMouseEvent",{type:"mousePressed",button,modifiers,clickCount:1,...p});await send("Input.dispatchMouseEvent",{type:"mouseReleased",button,modifiers,clickCount:1,...p});}
  async function physicalKey(selector,k){await evaluate("document.querySelector("+JSON.stringify(selector)+").focus()");await send("Input.dispatchKeyEvent",{type:"keyDown",key:k,code:k});await send("Input.dispatchKeyEvent",{type:"keyUp",key:k,code:k});}
  await open("button");await click("button");await until(async()=>await text(".hint")==="Activated 1 times");await screenshot("button-light-800");
  await open("inputs");await input('input[type="text"]',"Facade");await until(async()=>(await text(".hint")).includes("Facade"));
  await open("select");await input("select","Core");await until(async()=>await text(".hint")==="Selected: Core");
  await open("search");await pointer("input");await input("input","sl");await until(()=>evaluate("[...document.querySelectorAll('[role=option]')].some(e=>e.textContent.trim()==='Slab')"));await physicalKey("input","ArrowDown");await physicalKey("input","Enter");await until(async()=>await text(".hint")==="Selected: Slab");
  await open("palette");await input("input","undo");await physicalKey("input","ArrowDown");await physicalKey("input","Enter");await until(async()=>await text(".hint")==="Command: Undo");
  await open("tabs");await physicalKey('[role="tab"]',"ArrowRight");await until(()=>evaluate("[...document.querySelectorAll('[role=tabpanel]')].some(e=>!e.hidden&&e.textContent==='Detail content')"));
  await open("tooltip");const hover=await point("button");await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:1,y:1});await send("Input.dispatchMouseEvent",{type:"mouseMoved",...hover});await until(()=>evaluate("!!document.querySelector('[role=tooltip]')"));
  await open("context");await pointer(".cn-context-menu-trigger button","right");await until(()=>evaluate("!!document.querySelector('[role=menu]')"));await pointer('[role="menuitem"]:nth-child(2)');await until(()=>evaluate("!document.querySelector('[role=menu]')||document.querySelector('[role=menu]').hidden"));
  await open("dialog");await pointer(".demo button");await until(()=>evaluate("!!document.querySelector('[role=dialog] input')"));await input('[role=dialog] input',"Facade");await evaluate("[...document.querySelectorAll('[role=dialog] button')].find(b=>b.textContent==='Save').click()");await until(async()=>await text(".hint")==="Name: Facade");
  await open("accordion");await pointer(".cn-accordion-trigger");await until(()=>evaluate("document.querySelector('.cn-accordion-trigger').getAttribute('aria-expanded')==='true'"));
  await open("resize");const initial=await evaluate("Number(document.querySelector('[role=separator]').getAttribute('aria-valuenow'))");await physicalKey('[role="separator"]',"ArrowRight");await until(()=>evaluate("Number(document.querySelector('[role=separator]').getAttribute('aria-valuenow'))>"+initial));
  await open("tree");await pointer(sdk?"#group [data-slot=tree-label]":"#group");await until(()=>evaluate("document.querySelector('#group').getAttribute('aria-expanded')==='false'"));
  await open("multi");await pointer(sdk?'[data-object-id=slab] [data-slot=tree-label]':'[data-object-id=slab]',"left",2);await until(async()=>await text(".hint")==="2 selected");
  await open("reorder");await key('[data-object-id=slab]',"ArrowUp",true);await until(()=>evaluate("document.querySelector('[data-object-id]').dataset.objectId==='slab'"));
  await open("ide");await pointer(sdk?'[data-object-id=slab] [data-slot=tree-label]':'[data-object-id=slab]');await until(()=>evaluate("document.querySelector('input[aria-label=name]')?.value==='Slab'"));await input('input[aria-label="width"]',"165");await key('input[aria-label="width"]',"Enter");await until(()=>evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')==='165'"));await click(".ide-toolbar button");await until(()=>evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')==='130'"));await click(".ide-toolbar button:nth-child(2)");await until(()=>evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')==='165'"));await screenshot("ide-light-800");
  await click(".ide-tabs button:nth-child(2)");await until(()=>evaluate("document.querySelector('.viewport svg').getAttribute('aria-label')==='Detail view'"));
  await pointer(".ide-toolbar button:nth-child(4)");await until(()=>evaluate("!!document.querySelector('[role=dialog] input')"));await input("[role=dialog] input","clear");await physicalKey("[role=dialog] input","ArrowDown");await physicalKey("[role=dialog] input","Enter");await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('0 selected')"));
  await open("ide","dark",390);await screenshot("ide-dark-390");
  assert.deepEqual(errors,[]);console.log(variant+": shadcn component and representative IDE workflows passed.");
} catch(error){console.error(variant+" diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
