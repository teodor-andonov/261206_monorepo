import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(30000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const select=n=>page.getByRole('option',{name:n,exact:true}).click();
const metrics=()=>page.locator('#viewport').evaluate(e=>({...JSON.parse(e.dataset.geometryMetrics),worker:+e.dataset.workerStarts,workerMs:+e.dataset.workerMs,projection:JSON.parse(e.dataset.projectionMetrics)}));
const delta=(a,b)=>({allocations:b.allocations-a.allocations,disposals:b.disposals-a.disposals,updates:b.updates-a.updates,draws:b.draws-a.draws,drawMs:+(b.drawMs-a.drawMs).toFixed(2),worker:b.worker-a.worker,workerMs:+(b.workerMs-a.workerMs).toFixed(2),projectionMisses:b.projection.misses-a.projection.misses,projectionHits:b.projection.hits-a.projection.hits,projectionMs:+(b.projection.computeMs-a.projection.computeMs).toFixed(2)});
async function measured(name,act,zero=true){const a=await metrics(),t=Date.now();await act();const b=await metrics(),d=delta(a,b);console.log(name,JSON.stringify({...d,wallMs:Date.now()-t,live:b.live}));if(zero){assert.equal(d.allocations,0,name);assert.equal(d.disposals,0,name);assert.equal(d.worker,0,name)}return d}
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await measured('normal selection',()=>select('P1 point'));await measured('normal filter and panel',async()=>{await page.locator('#explorer-filter').fill('P1');await page.locator('#explorer-filter').fill('');await click('Source');await click('Source')});
 const canvas=page.locator('#viewport canvas');await page.waitForTimeout(200);const still=await canvas.screenshot();await page.waitForTimeout(250);assert.deepEqual(await canvas.screenshot(),still,'idle viewport pixels remain stable');
 const download=page.waitForEvent('download');await click('Download file');const baseline=readFileSync(await(await download).path(),'utf8');
 const large=baseline.replace(/export const display=\[[^;]+\];/,'export const display=["big","P1"];')+'\nexport const big=Array.from({length:6000},(_,i)=>{const x=i%100*0.24+P1.p[0],z=Math.floor(i/100)*0.24;return {kind:"panel",properties:{i},geometry:[{type:"quad",points:[[x,0,z],[x+.2,0,z],[x+.2,0,z+.2],[x,0,z+.2]],color:0x99aabb}]}});\n';
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(large);const a=await metrics();await click('Run');await valid();const b=await metrics();console.log('cold 6000 geometry',JSON.stringify({...delta(a,b),live:b.live}));assert(b.live>=12000);
 await measured('6000 select whole call',()=>select('big array'));await measured('6000 select exact member',async()=>{await page.getByLabel('Filter children',{exact:true}).fill('1234');await chooseOutput(page,'1234')});
 await page.getByRole('tab',{name:'Graph',exact:true}).click();
 assert.equal(await page.locator('[data-node=big] .graph-output').count(),1);
 assert.equal(await page.locator('[data-node=big]').getAttribute('data-selected-ref'),'big[1234]');
 await page.getByRole('tab',{name:'List',exact:true}).click();
 await measured('6000 alternate selection',()=>select('P1 point'));await measured('6000 filter and panel',async()=>{await page.locator('#explorer-filter').fill('big');await page.locator('#explorer-filter').fill('');await click('Source');await click('Source')});
 const x=page.getByLabel('X',{exact:true});const value=await x.inputValue();
 const changed=await measured('6000 shared input geometry change',async()=>{await x.fill(String(Number(value)+1));await x.press('Tab');await valid()},false);
 assert(changed.updates>=12000);assert.equal(changed.allocations,0);assert.equal(changed.worker,1);
 const undo=await measured('6000 undo',async()=>{await click('Undo');await valid()},false);assert(undo.updates>=12000);assert.equal(undo.allocations,0);
 const live=await metrics();assert.equal(live.allocations-live.disposals,live.live);
 // The original uncached projection benchmark: real 6000 quads, same evaluated revision.
 const timings=await page.evaluate(async()=>{const {viewMarks}=await import('/src/portable-page.ts');const members=Array.from({length:6000},(_,i)=>({id:'panel'+i,access:i,kind:'panel',properties:{},geometry:[{type:'quad',points:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]}]}));const e={values:{facade:{kind:'collection',members}},commands:[],display:['facade'],groups:{}};const measure=objects=>Array.from({length:6},()=>{const start=performance.now(),out=viewMarks(e,{objects,camera:'axon',colors:{},temporary:true});return [+(performance.now()-start).toFixed(2),out.length]});return {visible:measure(['facade']),empty:measure([])}});
 console.log('projection microbenchmark',JSON.stringify(timings));assert.equal(timings.visible[0][1],6000);assert.deepEqual(errors,[]);console.log('Geometry reuse and 6000-member interaction checks passed');
}finally{await browser.close()}
