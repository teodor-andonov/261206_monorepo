import { withChromium } from './chromium.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const [browser,base,target="demos",mode]=process.argv.slice(2);
const files=await withChromium(browser,async({send,evaluate,until})=>{
  await send("Page.navigate",{url:new URL("tests/demo-builder.html",base).href});
  await until(()=>evaluate('document.readyState==="complete"&&location.pathname.endsWith("/tests/demo-builder.html")'),"generator navigation");
  return evaluate('import("./demo-builder.js").then(m=>m.generateDemos())');
});
await mkdir(target,{recursive:true});
for(const file of files){
  await writeFile(join(target,file.name),file.text,"utf8");
  console.log(file.name+": "+Buffer.byteLength(file.text)+" bytes");
  if(mode==="--emit"){
    // Transfer generated files through bounded log records for API-only development.
    for(let i=0;i<file.text.length;i+=900)console.log("PENBOOK_DEMO "+JSON.stringify({name:file.name,offset:i,chunk:file.text.slice(i,i+900)}));
    console.log("PENBOOK_END "+JSON.stringify({name:file.name,length:file.text.length}));
  }
}
