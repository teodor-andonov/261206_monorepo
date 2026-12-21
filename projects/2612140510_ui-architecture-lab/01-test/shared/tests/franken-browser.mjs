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
  const preview="assets/franken.html";
  const queryScript="window.__labQuery = (selector, root=document) => { const direct=root.querySelector(selector); if(direct)return direct; for(const el of root.querySelectorAll(\"*\")){if(el.shadowRoot){const result=window.__labQuery(selector,el.shadowRoot);if(result)return result;}} return null; };";
  const screenshot=async name=>{const r=await send("Page.captureScreenshot",{format:"png"});await writeFile(join(output,name+".png"),Buffer.from(r.data,"base64"));};
  async function open(example,theme="light",width=800){await send("Emulation.setDeviceMetricsOverride",{width,height:440,deviceScaleFactor:1,mobile:false});await send("Page.navigate",{url:new URL(preview+"?example="+example+"&theme="+theme,base).href});await until(()=>evaluate("document.readyState==='complete'&&!!document.querySelector('#demo')?.firstElementChild"));await evaluate(queryScript);await delay(80);}
  const click=selector=>evaluate("window.__labQuery("+JSON.stringify(selector)+").click()");
  const input=(selector,value)=>evaluate("(()=>{const e=document.querySelector("+JSON.stringify(selector)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  const key=(selector,key,alt=false)=>evaluate("document.querySelector("+JSON.stringify(selector)+").dispatchEvent(new KeyboardEvent('keydown',{key:"+JSON.stringify(key)+",altKey:"+alt+",bubbles:true,cancelable:true}))");
  const text=selector=>evaluate("document.querySelector("+JSON.stringify(selector)+")?.textContent");
  async function actualClick(selector){
    const info=await evaluate("(()=>{const e=window.__labQuery("+JSON.stringify(selector)+");if(!e)return null;const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};})()");
    if(!info)throw Error("Missing "+selector);
    await send("Input.dispatchMouseEvent",{type:"mousePressed",x:info.x,y:info.y,button:"left",clickCount:1});
    await send("Input.dispatchMouseEvent",{type:"mouseReleased",x:info.x,y:info.y,button:"left",clickCount:1});
  }
  await open("button");await until(()=>evaluate("!!window.UIkit"));await click("button");assert.match(await text(".hint"),/Activated 1 times/);await screenshot("button-light-800");
  await open("inputs");await input('input[type="text"]',"Facade");assert.match(await text(".hint"),/Facade/);
  await open("select");await input("select","Core");assert.equal(await text(".hint"),"Selected: Core");
  await open("tabs");await until(()=>evaluate("!!document.querySelector('.uk-tab .uk-active')"));await click(".uk-tab li:nth-child(2) a");await until(async()=>await text(".uk-switcher .uk-active")==="Detail content");
  await open("accordion");await click(".uk-accordion-title");await until(()=>evaluate("document.querySelector('.uk-accordion>li').classList.contains('uk-open')"));
  await open("dialog");await click("[data-uk-toggle]");await until(()=>evaluate("document.querySelector('#rename-modal').classList.contains('uk-open')"));await input('#rename-modal input',"Facade");await click("#save");await until(async()=>await text(".hint")==="Name: Facade");await until(()=>evaluate("!document.querySelector('#rename-modal').classList.contains('uk-open')"));
  await open("tooltip");await send("Page.bringToFront");await evaluate("(()=>{const b=document.querySelector('button');b.blur();b.focus();return true})()");await until(()=>evaluate("!!document.querySelector('.uk-tooltip.uk-active')"));
  await open("context");await actualClick("#target");await until(()=>evaluate("document.querySelector('#actions').classList.contains('uk-open')"));await click('#actions [role="menuitem"]:nth-child(2)');await until(()=>evaluate("!document.querySelector('#actions').classList.contains('uk-open')"));
  await open("search");await until(()=>evaluate("!!customElements.get('uk-select')&&!!window.__labQuery('uk-select button')"));await actualClick("uk-select button");await until(()=>evaluate("!![...document.querySelectorAll('uk-select input')].find(e=>e.type!=='hidden'&&e.checkVisibility())"));
  const searchSelector="uk-select input:not([type=hidden])";await input(searchSelector,"sl");await until(()=>evaluate("[...document.querySelectorAll('uk-select li, uk-select a, uk-select button')].some(e=>e.textContent.trim()==='Slab'&&e.checkVisibility())"));await actualClick('uk-select .uk-custom-select-options a');
  await until(async()=>await text(".hint")==="Selected: Slab");
  await open("palette");await until(()=>evaluate("!!customElements.get('uk-command')&&!!document.querySelector('#commands')"));await click("[data-uk-toggle]");await until(()=>evaluate("document.querySelector('#commands').classList.contains('uk-open')"));await input("#commands input","undo");await until(()=>evaluate("[...document.querySelectorAll('#commands a, #commands button, #commands li')].some(e=>e.textContent.trim()==='Undo'&&e.checkVisibility())"));await actualClick("#commands .uk-cmd-body a");
  await until(async()=>await text(".hint")==="Command: Undo");
  await open("resize");await key('[role="separator"]',"ArrowRight");assert.equal(await evaluate("document.querySelector('[role=separator]').getAttribute('aria-valuenow')"),"50");
  await open("tree");await click("#group");assert.equal(await evaluate("document.querySelector('[role=group]').hidden"),true);
  await open("multi");await evaluate("document.querySelector('button[data-object-id=slab]').dispatchEvent(new MouseEvent('click',{ctrlKey:true,bubbles:true}))");assert.equal(await text(".hint"),"2 selected");
  await open("reorder");await key('button[data-object-id=slab]',"ArrowUp",true);assert.equal(await evaluate("document.querySelector('.child').dataset.objectId"),"slab");
  await open("ide");await click('button[data-object-id=slab]');assert.equal(await evaluate("document.querySelector('input[aria-label=name]').value"),"Slab");await input('input[aria-label="width"]',"165");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await click(".ide-toolbar button");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"130");await click(".ide-toolbar button:nth-child(2)");assert.equal(await evaluate("document.querySelector('rect[aria-label=Slab]').getAttribute('width')"),"165");await screenshot("ide-light-800");
  await click(".ide-tabs li:nth-child(2) a");await until(()=>evaluate("document.querySelector('.viewport svg').getAttribute('aria-label')==='Detail view'"));
  await click(".ide-toolbar button:nth-child(4)");await until(()=>evaluate("document.querySelector('#ide-command')?.classList.contains('uk-open')"));await input("#ide-command input","clear");await until(()=>evaluate("document.querySelector('#ide-command .uk-cmd-body a')?.textContent.trim()==='Clear selection'"));await actualClick("#ide-command .uk-cmd-body a");await until(()=>evaluate("document.querySelector('.ide-status').textContent.includes('0 selected')"));
  await open("ide","dark",390);await screenshot("ide-dark-390");
  assert.deepEqual(errors,[]);console.log("F: component and representative IDE workflows passed (visual parity not established).");
} catch(error){console.error("F diagnostic",await evaluate?.("({url:location.href,html:document.querySelector('#demo')?.outerHTML,active:document.activeElement?.outerHTML})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
