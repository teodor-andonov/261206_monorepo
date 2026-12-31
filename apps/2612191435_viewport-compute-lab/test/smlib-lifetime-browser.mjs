import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {cpus,totalmem,platform,release} from 'node:os';
import {chooseOutput} from './output-tree-helpers.mjs';
const prefix='/nested/archbook/',root=resolve('build');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json'};
const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;if(!route.startsWith(prefix))throw Error('wrong route');const path=resolve(root,decodeURIComponent(route.slice(prefix.length)||'index.html'));if(!path.startsWith(root+String.fromCharCode(92))&&!path.startsWith(root+'/'))throw Error('outside root');res.setHeader('content-type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const url='http://127.0.0.1:'+server.address().port+prefix;
const metrics={hardware:{cpu:cpus()[0].model,logicalCpus:cpus().length,memoryGiB:Math.round(totalmem()/2**30),os:platform()+' '+release(),browser:browser.version(),renderer:'SwiftShader'},kernel:'0.6.2'};
function stats(values){const sorted=[...values].sort((a,b)=>a-b),q=p=>+sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)].toFixed(2);return {samples:values.length,p50:q(.5),p95:q(.95),max:q(1)}}
const nativeSource="import {nativeLine,nativeGridStudy} from './smlib-qualification.ts';\nexport const rail=nativeLine(6);\nexport const grid=nativeGridStudy(6,12,2);\nexport const display=['grid','rail'];\nexport const commands=[{name:'nativeGridStudy',label:'Native grid study',category:'Qualification',ports:[{kind:'number',label:'Width',default:6},{kind:'number',label:'Columns',default:12},{kind:'number',label:'Rows',default:2}]}];";
const plainSource=(count,native=false)=>(native?"import {nativeLine,nativeGridStudy} from './smlib-qualification.ts';\nexport const rail=nativeLine(6);\n":"")+"export const grid=Array.from({length:"+count+"},(_,i)=>{const x=i%100*.24,z=Math.floor(i/100)*.24;return {kind:'panel',properties:{i},geometry:[{type:'quad',points:[[x,0,z],[x+.2,0,z],[x+.2,0,z+.2],[x,0,z+.2]],showEdges:true}]}});\nexport const display=['grid'];"+(native?"\nexport const commands=[{name:'nativeGridStudy',label:'Native grid study',category:'Qualification',ports:[{kind:'number',label:'Width',default:6},{kind:'number',label:'Columns',default:12},{kind:'number',label:'Rows',default:2}]}];":"");
async function setup(native){
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(60000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const Old=Worker,post=Old.prototype.postMessage;
  window.Worker=new Proxy(Old,{construct(t,args){const w=Reflect.construct(t,args);window.workerURL=String(args[0]);return w}});
  Old.prototype.postMessage=function(input,...args){if(input?.['project.ts']||input?.files?.['project.ts'])window.fixtureFiles=input.files??input;return post.call(this,input,...args)};
 });
 const start=performance.now();await page.goto(url+(native?'?demo=smlib':''));await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();const cold=performance.now()-start;
 return {page,errors,cold};
}
async function source(page,text){
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);
 const start=performance.now();await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();return performance.now()-start;
}
async function selection(page,count){
 const values=[],vp=page.locator('#viewport');const starts=await vp.getAttribute('data-worker-starts');
 for(let i=0;i<5;i++){let t=performance.now();await page.locator('[data-name=grid] .entry').click();await page.locator('#inspect').waitFor();values.push(performance.now()-t);await page.keyboard.press('Escape')}
 assert.equal(await vp.getAttribute('data-worker-starts'),starts,'selection must not evaluate');
 await page.locator('[data-name=grid] .entry').click();if(count===6000){await page.getByLabel('Filter children',{exact:true}).fill('1234');await chooseOutput(page,'1234');assert.equal(await vp.getAttribute('data-worker-starts'),starts)}
 return stats(values);
}
try{
 const {page,errors,cold}=await setup(true);metrics.nativeDemoColdWallMs=+cold.toFixed(2);
 // Reuse the actual bundled worker and source files. A hundred cycles each
 // evaluate a proposed edit, discard or accept, then restore the undo snapshot.
 const lifetime=await page.evaluate(async({src,stress})=>{
  const files={...window.fixtureFiles,'project.ts':src};const workerURL=window.workerURL;
  const worker=new Worker(workerURL,{type:'module'});
  function request(w,source,preview=false){return new Promise((resolve,reject)=>{const t=performance.now(),timeout=setTimeout(()=>reject(Error('worker timeout')),15000);w.onmessage=e=>{clearTimeout(timeout);resolve({...e.data,wallMs:performance.now()-t})};w.onerror=e=>{clearTimeout(timeout);reject(Error(e.message))};const payload={...files,'project.ts':source};w.postMessage(preview?{preview:true,files:payload}:payload)})}
  const first=await request(worker,src);if(first.error)throw Error(first.error);
  const cold={wallMs:first.wallMs,...first.qualificationMetrics};const samples=[],faults=[],memory=[];
  // Warm three evaluations to settle caches before sampling.
  for(let i=0;i<3;i++)await request(worker,src,true);
  let accepted=src;
  for(let i=0;i<100;i++){
   const edit=src.replace('nativeGridStudy(6,12,2)','nativeGridStudy('+(6+(i%5)/10)+',12,2)');
   const faulty=i%10===0;
   const candidate=await request(worker,faulty?edit+"\nimport * as cad from '@classcad/smlibwasm';\ncad.Box(10,10,10);throw Error('qualification injected failure');":edit,true);
   if(faulty){if(!candidate.error||!candidate.error.includes('injected failure'))throw Error('fault was not reported');faults.push(candidate.qualificationMetrics.memory)}
   else{
    if(candidate.error)throw Error(candidate.error);
    if(candidate.result.values.grid.members.length!==24)throw Error('missing native cells');
    const m=candidate.qualificationMetrics,props=candidate.result.values.grid.properties;
    samples.push({wallMs:candidate.wallMs,eval:m.evaluationMs,load:m.loadMs,transferOverhead:Math.max(0,candidate.wallMs-m.workerMs),construction:props.constructionMs,tessellation:props.tessellationMs});
    memory.push(m.memory);
    if(i%2===0)accepted=edit; // odd cycles cancel; no accepted source change.
   }
   const undo=await request(worker,src,false);if(undo.error)throw Error(undo.error);
   if(Math.abs(undo.result.values.grid.properties.area-24)>1e-8)throw Error('undo snapshot changed');
   memory.push(undo.qualificationMetrics.memory);accepted=src;
  }
  // The worker boundary must refuse an exported native shape even on a valid kernel result.
  const largeSamples=[];
  for(let i=0;i<5;i++){const response=await request(worker,stress,true);if(response.error)throw Error(response.error);if(response.result.values.grid.members.length!==6000)throw Error('missing stress cells');const m=response.qualificationMetrics;largeSamples.push({wallMs:response.wallMs,eval:m.evaluationMs,transferOverhead:Math.max(0,response.wallMs-m.workerMs),memory:m.memory})}
  const leaked=await request(worker,src+"\nimport * as cad from '@classcad/smlibwasm';\nexport const bad={kind:'leak',shape:cad.Box(10,10,10)};",true);
  if(!leaked.error||!leaked.error.includes('Native objects must stay'))throw Error('native handle leaked');
  // Terminate with a candidate in flight, restart from the accepted snapshot.
  worker.postMessage({preview:true,files:{...files,'project.ts':src}});worker.terminate();
  const replacement=new Worker(workerURL,{type:'module'}),restarted=await request(replacement,accepted);
  replacement.terminate();if(restarted.error)throw Error(restarted.error);
  return {cold,samples,largeSamples,faults,memory,leak:leaked.qualificationMetrics.memory,restart:restarted.qualificationMetrics.memory,finalArea:restarted.result.values.grid.properties.area};
 },{src:nativeSource,stress:plainSource(6000,true)});
 assert.ok(Math.abs(lifetime.finalArea-24)<1e-8);assert.equal(lifetime.faults.length,10);
 const samples=lifetime.samples;metrics.warm24=Object.fromEntries(['wallMs','eval','load','transferOverhead','construction','tessellation'].map(k=>[k,stats(samples.map(s=>s[k]))]));
 metrics.warm6000Display=Object.fromEntries(['wallMs','eval','transferOverhead'].map(k=>[k,stats(lifetime.largeSamples.map(s=>s[k]))]));assert.ok(lifetime.largeSamples.every(s=>s.memory.handles===0));
 metrics.coldWorker=lifetime.cold;metrics.lifetime={cycles:100,successCandidates:samples.length,faults:lifetime.faults.length,maxHandles:Math.max(...[...lifetime.memory,...lifetime.faults,lifetime.leak,lifetime.restart].map(m=>m.handles)),usedMin:Math.min(...lifetime.memory.map(m=>m.used)),usedMax:Math.max(...lifetime.memory.map(m=>m.used)),heapMax:Math.max(...lifetime.memory.map(m=>m.heap)),crashes:Math.max(...lifetime.memory.map(m=>m.crashes)),restartArea:lifetime.finalArea};
 assert.equal(metrics.lifetime.maxHandles,0);assert.equal(metrics.lifetime.crashes,0);console.log("Worker lifetime passed",JSON.stringify(metrics));
 // Exercise actual editor, not only the worker. Selection has no compute.
 metrics.native24RunWallMs=+(await source(page,nativeSource)).toFixed(2);
 metrics.native24Selection=await selection(page,24);
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const field=page.getByLabel('Width',{exact:true});await field.fill('7');await field.press('Tab');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await click('Undo');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await click('Redo');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 const previewStats=async()=>{const samples=[];for(let i=0;i<5;i++){const start=performance.now();await click('Native grid study');await page.locator('#pickbar').filter({hasText:'Preview ready'}).waitFor();samples.push(performance.now()-start);await page.locator('#command-form').getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('#pickbar').waitFor({state:'hidden'})}return stats(samples)};
 metrics.native24FirstPreview=await previewStats();
 metrics.nativeHost6000RunWallMs=+(await source(page,plainSource(6000,true))).toFixed(2);metrics.nativeHost6000Selection=await selection(page,6000);metrics.nativeHost6000FirstPreview=await previewStats();
 assert.deepEqual(errors,[]);await page.close();
 const baseline=await setup(false);metrics.legacyDemoColdWallMs=+baseline.cold.toFixed(2);
 metrics.legacy24RunWallMs=+(await source(baseline.page,plainSource(24))).toFixed(2);metrics.legacy24Selection=await selection(baseline.page,24);
 metrics.legacy6000RunWallMs=+(await source(baseline.page,plainSource(6000))).toFixed(2);metrics.legacy6000Selection=await selection(baseline.page,6000);
 assert.deepEqual(baseline.errors,[]);await baseline.page.close();
 console.log(JSON.stringify(metrics,null,2));
}finally{await browser.close();await new Promise(r=>server.close(r))}
