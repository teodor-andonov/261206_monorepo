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
  evaluate = async function(expression){const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await mkdir(output,{recursive:true});
  const preview="assets/sdk.html";
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=(selector,value)=>evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  async function point(selector){return evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()");}
  async function actualClick(selector,modifiers=0){const p=await point(selector);assert.ok(p,selector);await send("Input.dispatchMouseEvent",{type:"mousePressed",button:"left",clickCount:1,modifiers,...p});await send("Input.dispatchMouseEvent",{type:"mouseReleased",button:"left",clickCount:1,modifiers,...p});}
  async function ready(tag){await until(()=>evaluate("!!customElements.get("+JSON.stringify(tag)+")"));await delay(100);}
  await open("button");await click("button");assert.match(await text(".hint"),/Activated 1 times/);await screenshot("button-light-800");
  await open("inputs");await input('input[type="text"]',"Facade");assert.match(await text(".hint"),/Facade/);
  await open("select");await input("select","Core");assert.equal(await text(".hint"),"Selected: Core");
  await open("tabs");await ready("ui-tabs");await key("ui-tabs-tab button","ArrowRight");await until(()=>evaluate("document.querySelector('ui-tabs').value==='Detail'"));
  await open("search");await ready("ui-combobox");await evaluate("document.querySelector('input').focus()");await input("input","sl");await key("input","ArrowDown");await key("input","Enter");await until(async()=>await text(".hint")==="Selected: Slab");
  await open("palette");await ready("ui-command");await evaluate("document.querySelector('input').focus()");await input("input","undo");await key("input","ArrowDown");await key("input","Enter");await until(async()=>await text(".hint")==="Command: Undo");
  await open("tooltip");await ready("ui-tooltip");await send("Page.bringToFront");const hover=await point("ui-tooltip-trigger button");await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:1,y:1});await send("Input.dispatchMouseEvent",{type:"mouseMoved",...hover});await until(()=>evaluate("!document.querySelector('ui-tooltip-content').hidden"));
  await open("context");await ready("ui-menu");await click("button");await until(()=>evaluate("document.querySelector('ui-menu').open"));await click('ui-menu-item[value="Duplicate"]');await until(()=>evaluate("!document.querySelector('ui-menu').open"));
  await open("dialog");await ready("ui-dialog");await click("ui-dialog-trigger button");await until(()=>evaluate("document.querySelector('ui-dialog').open"));await input("input","Facade");await click("ui-dialog-close:last-child button");await until(async()=>await text(".hint")==="Name: Facade");
  await open("accordion");await ready("ui-accordion");await click("ui-accordion-trigger button");await until(()=>evaluate("document.querySelector('ui-accordion').value.includes('Geometry')"));
  await open("resize");await ready("ui-resizable");await key("ui-resizable-handle","ArrowRight");await until(()=>evaluate("Math.round(document.querySelector('ui-resizable').layout[0])===50"));
  await open("tree");await ready("ui-tree");await actualClick("#group > ui-tree-item-label");await until(()=>evaluate("!document.querySelector('ui-tree').expanded.includes('building')"));
  await open("multi");await ready("ui-tree");await actualClick("[data-object-id=slab] ui-tree-item-label",2);await until(async()=>await text(".hint")==="2 selected");
  await open("reorder");await ready("ui-tree");await key('[data-object-id=slab]',"ArrowUp",true);assert.equal(await evaluate("document.querySelector('ui-tree-group > ui-tree-item').dataset.objectId"),"slab");
  await open("ide");await ready("ui-tree");await ready("ui-resizable");await ready("ui-tabs");await actualClick('[data-object-id=slab] ui-tree-item-label');await until(()=>evaluate("document.querySelector('input[aria-label=name]')?.value==='Slab'"));await input('input[aria-label="width"]',"165");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await click(".ide-toolbar button");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"130");await click(".ide-toolbar button:nth-child(2)");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await screenshot("ide-light-800");
  await click("ui-tabs-tab:nth-child(2) button");await until(()=>evaluate("document.querySelector('.viewport svg').getAttribute('aria-label')==='Detail view'"));
  await click(".ide-toolbar button:nth-child(4)");await until(()=>evaluate("document.querySelector('ui-dialog').open"));await input("ui-command input","clear");await key("ui-command input","ArrowDown");await key("ui-command input","Enter");await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('0 selected')"));
  await open("ide","dark",390);await ready("ui-tree");await ready("ui-resizable");await screenshot("ide-dark-390");
  assert.deepEqual(errors,[]);console.log("G: component and representative IDE workflows passed (visual parity not established).");
} catch(error){console.error("G diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
