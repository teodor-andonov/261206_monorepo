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
  await send("Page.navigate",{url:base});
  await until(()=>evaluate("!!document.querySelector('#test01')?.contentDocument?.querySelector('#stack')"));
  assert.equal(await evaluate("document.querySelector('#test01').contentDocument.querySelector('#stack').options.length"),9);
  await evaluate("document.querySelector('#tab02').click()");
  const lab="document.querySelector('#test02').contentDocument";
  await until(()=>evaluate("!!"+lab+"?.querySelector('#stack')"));
  await until(()=>evaluate("!!"+lab+".querySelector('#previews iframe')?.contentDocument?.querySelector('canvas[aria-label=\"3D model viewport\"]')"));
  assert.equal(await evaluate(lab+".querySelector('#stack').options.length"),5);
  const change=async(selector,value)=>evaluate("(()=>{const n="+lab+".querySelector("+JSON.stringify(selector)+");n.value="+JSON.stringify(value)+";n.dispatchEvent(new Event('change',{bubbles:true}));return true})()");
  await change("#compare","04-shadcn-html");
  await until(()=>evaluate(""+lab+".querySelectorAll('#previews iframe').length===2&&[..."+lab+".querySelectorAll('#previews iframe')].every(f=>f.contentDocument?.querySelector('canvas'))"));
  const first=lab+".querySelectorAll('#previews iframe')[0].contentDocument",second=lab+".querySelectorAll('#previews iframe')[1].contentDocument";
  await evaluate(first+".querySelector('[data-object-id=roof]').click()");
  await until(()=>evaluate(first+".querySelector('textarea').value.includes('\"id\": \"roof\"')&&"+second+".querySelector('textarea').value==='[]'"));
  await evaluate(lab+".querySelector('#inspect').click()");
  await until(()=>evaluate(lab+".querySelector('#details').textContent.includes('Authored:')"));
  await evaluate(lab+".querySelector('[data-mode=source]').click()");
  await until(()=>evaluate("[..."+lab+".querySelectorAll('#details pre')].length===2&&[..."+lab+".querySelectorAll('#details pre')].every(e=>e.textContent.includes('createWorkspaceModel'))"));
  await evaluate(lab+".querySelector('[data-mode=state]').click()");
  await until(()=>evaluate(lab+".querySelector('#details pre').textContent.includes('\"roof\"')"));
  await evaluate("document.documentElement.dataset.theme='dark';window.dispatchEvent(new Event('testlab:themechange'))");
  await until(()=>evaluate("[..."+lab+".querySelectorAll('#previews iframe')].every(f=>f.contentDocument.documentElement.dataset.theme==='dark')"));
  await evaluate("document.querySelector('#tab01').click()");
  await until(()=>evaluate("!document.querySelector('#test01').hidden&&document.querySelector('#test02').hidden"));
  await evaluate("document.querySelector('#tab02').click()");
  await until(()=>evaluate(first+".querySelector('textarea').value.includes('\"id\": \"roof\"')"));
  await evaluate(lab+".querySelector('#reset').click()");
  await until(()=>evaluate("[..."+lab+".querySelectorAll('#previews iframe')].every(f=>f.contentDocument?.querySelector('textarea')?.value==='[]')"));
  assert.deepEqual(errors,[]);console.log("Experiment tabs, five variants, independent comparison, source/state, theme and reset passed.");
} catch(error){console.error("Host diagnostic",await evaluate?.("({url:location.href,html:document.body.innerHTML.slice(0,5000)})").catch(()=>null),errors);throw error;} finally {socket?.close();chrome.kill();await delay(250);await rm(profile,{recursive:true,force:true});}
