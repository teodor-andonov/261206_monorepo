import { withChromium } from './chromium.mjs';
import { cpus, totalmem, platform, release } from 'node:os';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const [browser,url,target="/tmp/penbook-evaluation.json"]=process.argv.slice(2);
const result=await withChromium(browser,async({send,evaluate,until})=>{
  await send("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await send("Page.navigate",{url});
  await until(()=>evaluate('document.documentElement.dataset.previewReady==="true"&&document.documentElement.dataset.offlineReady==="true"'),"editor launch");
  const result=await evaluate('import("./tests/evaluation-browser.js").then(m=>m.evaluatePrototype())');
  // Test the immutable shipped demo assets are cached and actually open while offline.
  await send("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  const offline=await evaluate('(async()=>{const {openDemo,getSession}=await import("./src/ui/app.js");if(!await openDemo("03-architectural-sheet","html",true))return false;return !navigator.onLine&&getSession().engine.document.id==="demo-03-architectural-sheet";})()');
  assert.equal(offline,true,"offline shipped demo open");
  return {...result,browser:await send("Browser.getVersion"),offlineDemo:true};
});
result.runner={cpu:cpus()[0]?.model,logicalCPUs:cpus().length,totalMemoryBytes:totalmem(),platform:platform(),kernel:release()};
await writeFile(target,JSON.stringify(result,null,2)+"\n");
console.log("PASS five shipped HTML demos: edit, native save, reopen, save-back; three JSON equivalents; offline demo");
console.log("PENBOOK_EVALUATION "+JSON.stringify(result));
