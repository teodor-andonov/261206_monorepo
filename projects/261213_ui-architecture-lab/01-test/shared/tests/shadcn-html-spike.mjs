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
let socket;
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
  async function evaluate(expression){const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await mkdir(output,{recursive:true});
  const preview="assets/shadcn-html.html";
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=(selector,value)=>evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  await open("button");await click("button");assert.match(await text(".hint"),/Activated 1 times/);await screenshot("button-light-800");
  await open("inputs");await input('input[type="text"]',"Facade");assert.match(await text(".hint"),/Facade/);
  await open("select");await input("select","Core");assert.equal(await text(".hint"),"Selected: Core");
  await open("tabs");await key('[role="tab"]',"ArrowRight");assert.equal(await text('[role="tabpanel"]:not([hidden])'),"Detail content");
  await open("tooltip");await until(()=>evaluate("document.querySelector('[data-tooltip-trigger]').hasAttribute('data-init')"));
  await send("Page.bringToFront");await evaluate("(()=>{const b=document.querySelector('button');b.blur();b.focus();return true})()");
  try{await until(()=>evaluate("document.querySelector('[role=tooltip]').matches(':popover-open')"));}catch(error){console.error("Tooltip diagnostic",await evaluate("({html:document.querySelector('#demo').outerHTML,active:document.activeElement?.outerHTML,hasFocus:document.hasFocus(),popover:document.querySelector('[role=tooltip]').popover})"),errors);throw error;}
  await open("dialog");await click("button");await input("input","Facade");await click('button[type="submit"]');await until(async()=>await text(".hint")==="Name: Facade");
  await open("accordion");await click("summary");assert.equal(await evaluate("document.querySelector("+"'details'"+").open"),true);
  await open("search");await click(".combobox-trigger");await until(()=>evaluate("document.querySelector('.combobox-content').matches(':popover-open')"));await input(".combobox-search-input","sl");await key(".combobox-search-input","Enter");await until(async()=>await text(".hint")==="Selected: Slab");
  await open("palette");await click("[data-command-trigger]");await input(".command-input","undo");await key(".command-input","Enter");await until(async()=>await text(".hint")==="Command: Undo");
  await open("context");await click("[data-context-menu]");await until(()=>evaluate("document.querySelector('.context-menu').matches(':popover-open')"));await key('[role="menuitem"]',"ArrowDown");await evaluate("document.activeElement.click()");await until(()=>evaluate("!document.querySelector('.context-menu').matches(':popover-open')"));
  await open("resize");await key('[role="separator"]',"ArrowRight");assert.equal(await evaluate("document.querySelector('.split>div').style.width"),"50%");
  await open("tree");await click("#group");assert.equal(await evaluate("document.querySelector('.tree-branch').open"),false);
  await open("multi");await evaluate("document.querySelector('[data-object-id=slab] button').dispatchEvent(new MouseEvent('click',{ctrlKey:true,bubbles:true}))");assert.equal(await text(".hint"),"2 selected");
  await open("reorder");await evaluate("document.querySelector('[data-object-id=slab]').focus()");await key('[data-object-id=slab]',"ArrowUp",true);assert.equal(await evaluate("document.querySelector('.sortable-item').dataset.objectId"),"slab");
  await open("ide");await click('[data-object-id=slab] button');assert.equal(await evaluate("document.querySelector('input[aria-label=name]').value"),"Slab");await input('input[aria-label="width"]',"165");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await click(".ide-toolbar button");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"130");await click(".ide-toolbar button:nth-child(2)");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await screenshot("ide-light-800");
  await click(".ide-tabs button:nth-child(2)");await until(()=>evaluate("document.querySelector('.viewport svg').getAttribute('aria-label')==='Detail view'"));
  await click(".ide-toolbar button:nth-child(4)");await input(".command-input","clear");await key(".command-input","Enter");await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('0 selected')"));
  await open("ide","dark",390);await screenshot("ide-dark-390");
  await send("Emulation.setDeviceMetricsOverride",{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url:base});await until(()=>evaluate("!!document.querySelector('iframe')?.contentDocument?.querySelector('.demo button')"));
  await evaluate("(()=>{const s=document.querySelector('#compare');s.value='E';s.dispatchEvent(new Event('change'));return true})()");
  await until(()=>evaluate("document.querySelectorAll('.preview iframe').length===2&&[...document.querySelectorAll('.preview iframe')].every(f=>f.contentDocument?.querySelector('.demo button'))"));
  await evaluate("document.querySelectorAll('.preview iframe')[1].contentDocument.querySelector('button').click()");
  await evaluate("[...document.querySelectorAll('#inspection-tabs button')].find(b=>b.textContent==='State').click()");
  await until(()=>evaluate("document.querySelector('#inspection-content').textContent.includes('\"count\": 1')&&document.querySelector('#inspection-content').textContent.includes('\"count\": 0')"));
  await evaluate("document.querySelector('#reset').click()");
  await until(()=>evaluate("document.querySelectorAll('#inspection-content pre').length===2&&[...document.querySelectorAll('#inspection-content pre')].every(x=>x.textContent.includes('\"count\": 0'))"));
  await open("button","dark",390);await click("button");assert.match(await text(".hint"),/Activated 1 times/);await screenshot("button-dark-390");
  assert.deepEqual(errors,[]);console.log("E: all component cases and representative IDE workflows passed (presentation deviations remain).");
} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
