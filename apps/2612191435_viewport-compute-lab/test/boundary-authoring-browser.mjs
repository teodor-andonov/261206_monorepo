import {chooseOutput} from './output-tree-helpers.mjs';import assert from 'node:assert/strict';import {chromium} from 'playwright';import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';import {spawnSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(25000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('boundary-authoring',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const metrics=()=>page.locator('#viewport').evaluate(e=>({...JSON.parse(e.dataset.geometryMetrics),worker:+e.dataset.workerStarts,workerMs:+e.dataset.workerMs}));
try{
 const start=Date.now();await page.goto((process.argv[2]||'http://127.0.0.1:4389/')+'?demo=boundary');await valid();console.log('Cold demo ms',Date.now()-start);
 await row('joined').waitFor();await row('cubeFace0').waitFor();await row('queryResult').waitFor();await page.screenshot({path:join(tmpdir(),'boundary-geometry-overview.png')});
 const before=await source();await row('B').click();await click('Zoom');await click('Move point');await page.waitForTimeout(200);
 const m0=await metrics(),t0=Date.now();let moved=false;
 for(const dx of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+40,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:3000});moved=true}catch{}
  await page.mouse.up();if(moved)break;await row('B').click();await click('Zoom');await click('Move point');await page.waitForTimeout(180)
 }
 assert(moved,'shared point drag should recompute live');await valid();const after=await source(),m1=await metrics();assert.notEqual(after,before);
 console.log('Actual drag + commit',JSON.stringify({wallMs:Date.now()-t0,workerCalls:m1.worker-m0.worker,workerMs:m1.workerMs-m0.workerMs,updates:m1.updates-m0.updates,allocations:m1.allocations-m0.allocations,disposals:m1.disposals-m0.disposals}));
 await click('Undo');await valid();assert.equal(await source(),before);await click('Redo');await valid();assert.equal(await source(),after);
 await click('Save project');await page.getByRole('status').filter({hasText:/Saved|Synced|Folder/}).waitFor({timeout:20000});
 const saved=await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),dir=await root.getDirectoryHandle('boundary-authoring'),out={};for await(const x of dir.values())if(x.kind==='file')out[x.name]=await(await x.getFile()).text();return out});assert.equal(saved['project.ts'],after);
 const temp=mkdtempSync(join(tmpdir(),'boundary-source-'));try{for(const [n,text] of Object.entries(saved))writeFileSync(join(temp,n),text);const run=spawnSync(process.execPath,['run.ts'],{cwd:temp,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(run.status,0,run.stderr);const value=JSON.parse(run.stdout);assert(value.joined.members.length===2);assert(value.cubeFace0.geometry.length===2);assert(value.queryResult.members.some(m=>m.id==='hits'));}finally{rmSync(temp,{recursive:true,force:true})}
 await page.reload();await valid();await click('Open project');await page.getByRole('status').filter({hasText:'Opened project folder'}).waitFor();assert.equal(await source(),after);
 await row('joined').click();await chooseOutput(page,'0');await chooseOutput(page,'edge2');await page.screenshot({path:join(tmpdir(),'boundary-geometry-edge.png')});
 assert.deepEqual(errors,[]);console.log('Demo deep link, drag/Undo/Redo, folder save/reopen and independent Node evaluation verified');
}finally{await browser.close()}

