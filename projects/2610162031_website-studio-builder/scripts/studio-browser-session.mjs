// A disposable, dependency-free Chromium session for named Studio scenarios.
// No user browser/profile or canonical content is touched.
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
export async function withStudioBrowser(task){
 const root=path.resolve('.'),tmp=await mkdtemp(path.join(tmpdir(),'ta-v3-browser-')),dataRoot=path.join(tmp,'data'),profile=path.join(tmp,'chrome');
 const port=54000+process.pid%1000;
 await mkdir(path.join(dataRoot,'content'),{recursive:true});
 await cp(path.join(root,'content/site.json'),path.join(dataRoot,'content/site.json'));
 await cp(path.join(root,'assets'),path.join(dataRoot,'assets'),{recursive:true});
 const browser=process.env.CHROME||[path.join(process.env.PROGRAMFILES||'C:\\Program Files','Google/Chrome/Application/chrome.exe'),'/usr/bin/chromium','/usr/bin/google-chrome'].find(existsSync);
 if(!browser)throw Error('Chrome/Chromium required');
 const server=spawn(process.execPath,['src/server.mjs'],{cwd:root,env:{...process.env,PORT:String(port),TA_DATA_ROOT:dataRoot},stdio:['ignore','ignore','pipe']});
 let serverErrors='';server.stderr.on('data',part=>serverErrors=(serverErrors+part.toString()).slice(-3000));
 let chrome,ws;
 try{
  let ready=false;for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/api/data`)).ok){ready=true;break}}catch{}await sleep(100)}
  if(!ready)throw Error('Disposable Studio server did not start');
  chrome=spawn(browser,['--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--remote-allow-origins=*','--remote-debugging-port=0','--window-size=1440,900','--user-data-dir='+profile,`http://127.0.0.1:${port}/`],{stdio:'ignore'});
  let debugPort;for(let i=0;i<100;i++){try{debugPort=Number((await readFile(path.join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);break}catch{}await sleep(100)}
  if(!debugPort)throw Error('Chromium debugging did not start');
  const tabs=await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json(),target=tabs.find(t=>t.type==='page');
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((ok,no)=>{ws.addEventListener('open',ok,{once:true});ws.addEventListener('error',no,{once:true})});
  let id=0;const waits=new Map();
  ws.addEventListener('message',event=>{const result=JSON.parse(event.data);if(!waits.has(result.id))return;const pending=waits.get(result.id);waits.delete(result.id);clearTimeout(pending.timer);result.error?pending.no(Error(JSON.stringify(result.error))):pending.ok(result.result)});
  const command=(method,params={})=>new Promise((ok,no)=>{const key=++id,timer=setTimeout(()=>{waits.delete(key);no(Error('Browser command timed out: '+method))},30000);waits.set(key,{ok,no,timer});ws.send(JSON.stringify({id:key,method,params}))});
  const evaluate=async expression=>{const value=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(value.exceptionDetails)throw Error(value.exceptionDetails.exception?.description||value.exceptionDetails.text);return value.result.value};
  const waitFor=async(expression,label)=>{for(let i=0;i<120;i++){if(await evaluate(expression))return;await sleep(100)}throw Error('Timed out: '+label)};
  await command('Page.enable');await command('Runtime.enable');
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await waitFor('Boolean(window.__TA_STUDIO__&&document.querySelector("#saved").textContent.includes("LOADED"))','Studio load');
  const capture=async(name,group='v3-studio')=>{const dir=path.join(root,'release/review',group);await mkdir(dir,{recursive:true});const shot=await command('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(path.join(dir,name+'.png'),Buffer.from(shot.data,'base64'))};
  try{await task({evaluate,waitFor,command,capture,dataRoot,url:`http://127.0.0.1:${port}`})}catch(error){throw Error(error.message+'\n'+serverErrors)}
 }finally{ws?.close();chrome?.kill();server.kill();await sleep(200);await rm(tmp,{recursive:true,force:true}).catch(()=>{})}
}
