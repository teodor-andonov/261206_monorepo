import { withChromium } from './chromium.mjs';
import assert from 'node:assert/strict';

const [browser,base,version,commit]=process.argv.slice(2);
const app=new URL("261128_penbook-01/",base).href;
await withChromium(browser,async({send,evaluate,until})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url:base});
  await until(()=>evaluate('navigator.serviceWorker.controller?.scriptURL===new URL("sw.js",location.href).href'),"gallery worker not controlling gallery");
  await send("Page.navigate",{url:app+"?v="+commit});
  await until(()=>evaluate('document.documentElement.dataset.previewReady==="true"&&document.documentElement.dataset.offlineReady==="true"&&!!document.querySelector(".testlab-floating-controls")'),"assembled editor not ready");
  const info=await evaluate('({version:document.querySelector(".testlab-release-id").dataset.version,commit:document.querySelector(".testlab-release-id").dataset.commit,scope:navigator.serviceWorker.controller.scriptURL,controls:document.querySelectorAll(".testlab-floating-controls").length})');
  assert.deepEqual(info,{version,commit,scope:new URL("sw.js",app).href,controls:1});
  const theme=await evaluate('(()=>{const before=document.documentElement.dataset.theme;document.querySelector(".testlab-nav-dot").click();document.querySelector(".testlab-theme-button").click();return {before,after:document.documentElement.dataset.theme,persisted:localStorage.getItem("testlab-theme"),chrome:getComputedStyle(document.documentElement).getPropertyValue("--chrome").trim()};})()');
  assert.notEqual(theme.before,theme.after);assert.equal(theme.after,theme.persisted);
  assert.equal(theme.chrome,theme.after==="dark"?"#222":"#fff");
  const demo=await evaluate('(async()=>{const {openDemo,getSession}=await import("./src/ui/app.js");if(!await openDemo("05-mixed-composition","html",true))return null;return getSession().engine.document.id;})()');
  assert.equal(demo,"demo-05-mixed-composition");
  const cached=await evaluate('caches.keys()');assert.ok(cached.includes("testlab-penbook-01-app-"+version));assert.ok(cached.some(x=>x.startsWith("testlab-gallery-")));
  await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await send("Page.navigate",{url:app+"?offline-release=1"});
  await until(()=>evaluate('location.search==="?offline-release=1"&&!navigator.onLine&&document.documentElement.dataset.previewReady==="true"&&!!document.querySelector(".testlab-floating-controls")'),"assembled editor offline reload failed");
  assert.equal(await evaluate('document.querySelector(".testlab-release-id").dataset.commit'),commit);
  assert.equal(await evaluate('document.documentElement.dataset.theme'),theme.after);
  assert.equal(await evaluate('(async()=>{const {openDemo,getSession}=await import("./src/ui/app.js");return await openDemo("04-paged-notebook","html",true)&&getSession().nav.pageCount===2;})()'),true);
  console.log("PASS assembled editor under Testlab subpath: release identity, one shared shell, theme persistence, gallery and scoped workers, offline reload and demo open");
});
