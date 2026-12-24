import {chooseOutput} from './output-tree-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const option=n=>page.getByRole('option',{name:n,exact:true});
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const metrics=()=>page.locator('#viewport').evaluate(e=>JSON.parse(e.dataset.focusMarks));
const role=(name)=>page.locator('[data-name="'+name+'"]').getAttribute('data-focus-role');
const child=async name=>{await chooseOutput(page,name)};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const baseline=await source();const normal=await metrics();
 const pickable=()=>page.locator('#viewport').evaluate(e=>JSON.parse(e.dataset.pickableNames));
 // Keep camera fixed on unrelated P1 while entering Edit on the assembly.
 assert.deepEqual(Object.keys(normal),['normal']);
 await option('P1 point').click();await click('Zoom');await page.waitForTimeout(150);
 const cv=page.locator('#viewport canvas'),b=await cv.boundingBox();
 await option('assembly collection').click();await page.keyboard.press('Tab');
 assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');
 assert(!((await pickable()).includes('P1')));
 assert.equal(await role('guideSurface'),'derived');assert.equal(await role('lowRail'),'derived');assert.equal(await role('facadeAttractor'),'handles');assert.equal(await role('facadeDepth'),'derived');
 assert.equal(await role('copiedModule'),'downstream');assert.equal(await role('P1'),'context');assert(!await option('P1 point').isDisabled());
 await cv.click({position:{x:b.width/2,y:b.height/2}});assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),0);
 await option('P1 point').click();assert((await pickable()).includes('P1'));assert(await page.getByRole('button',{name:'Move point',exact:true}).count());
 await page.keyboard.press('Escape');assert(await page.locator('#focus-bar').isVisible());assert(!(await pickable()).includes('P1'));
 const toggle=name=>page.getByRole('checkbox',{name,exact:true});
 await toggle('Show unrelated context').uncheck();assert(!(await metrics()).context);
 await option('P1 point').click();assert((await pickable()).includes('P1'));await page.keyboard.press('Escape');assert(!(await metrics()).context);
 await toggle('Show unrelated context').check();await toggle('Interact with unrelated context').check();assert((await pickable()).includes('P1'));await toggle('Interact with unrelated context').uncheck();assert(!(await pickable()).includes('P1'));
 await toggle('Show downstream').uncheck();assert(!(await metrics()).downstream);await toggle('Show downstream').check();
 await toggle('Show editable upstream').uncheck();assert(!(await metrics()).handles);await toggle('Show editable upstream').check();
 await toggle('Show other upstream').uncheck();assert(!(await metrics()).derived);await toggle('Show other upstream').check();
 assert.equal(await source(),baseline);
 await click('Exit Edit (Tab)');assert(!await page.locator('#focus-bar').isVisible());assert.equal(await role('guideSurface'),null);
 const search=page.getByLabel('Find data',{exact:true});await search.focus();await search.press('e');await search.press('i');assert.equal(await search.inputValue(),'ei');await search.press('Tab');assert(!await page.locator('#focus-bar').isVisible());await search.fill('');
 await option('assembly collection').click();await click('Zoom');await click('Edit');
 assert.equal(await role('assembly'),'target');
 const focused=await metrics();assert(focused.target>0&&focused.context>0&&focused.handles>0&&focused.derived>0&&focused.downstream>0);
 assert.equal(await source(),baseline);
 await page.screenshot({path:join(tmpdir(),'bobi143-focus.png')});
 await option('guideSurface surface').click();assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');assert.equal(await page.getByRole('button',{name:'Move point',exact:true}).count(),0);
 await option('facadeAttractor point').click();assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');
 await click('Zoom');await click('Move point');await page.waitForTimeout(250);
 const original=await source();let live=false;
 const gpuMetrics=()=>page.locator('#viewport').evaluate(e=>({...JSON.parse(e.dataset.geometryMetrics),workerMs:+e.dataset.workerMs,worker:+e.dataset.workerStarts}));const dragBefore=await gpuMetrics();
 for(const offset of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+offset,cy);await page.mouse.down();await page.mouse.move(cx+offset+45,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2500});live=true;const m=await metrics();assert(m.target>0);assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');await page.screenshot({path:join(tmpdir(),'bobi143-focus-edit.png')})}catch(e){if(live)throw e}
  await page.mouse.up();if(live)break;
  await option('facadeAttractor point').click();await click('Zoom');await click('Move point');await page.waitForTimeout(150)
 }
 assert(live,'expected real handle drag preview');
 const dragAfter=await gpuMetrics();assert(dragAfter.worker>dragBefore.worker);assert(dragAfter.updates>dragBefore.updates);assert.equal(dragAfter.allocations-dragAfter.disposals,dragAfter.live);console.log('Live drag reconciliation',JSON.stringify({updates:dragAfter.updates-dragBefore.updates,drawMs:dragAfter.drawMs-dragBefore.drawMs,workerMs:dragAfter.workerMs-dragBefore.workerMs,worker:dragAfter.worker-dragBefore.worker,allocations:dragAfter.allocations-dragBefore.allocations,disposals:dragAfter.disposals-dragBefore.disposals}));
 await valid();assert.notEqual(await source(),original);assert.equal(await page.locator('#focus-target').innerText(),'Edit: assembly');await click('Undo');await valid();assert.equal(await source(),baseline);
 await click('Exit Edit (Tab)');await option('lowRail curve').click();await click('Edit');assert.equal(await page.locator('#focus-target').innerText(),'Edit: lowRail');assert.equal(await role('guideSurface'),'downstream');
 await page.keyboard.press('Escape');assert(await page.locator('#focus-bar').isVisible());await click('Exit Edit (Tab)');assert(!await page.locator('#focus-bar').isVisible());assert.equal(Object.values(await metrics()).reduce((a,b)=>a+b,0),Object.values(normal).reduce((a,b)=>a+b,0));assert.equal(await source(),baseline);
 // The selected individual still has an exact address; the focus plan is call-level, not falsely member-specific.
 await option('assembly collection').click();await child('F/b6/b7/d0/d1');await child('panel');await click('Edit');
 assert((await page.locator('#focus-target').innerText()).includes('F/b6/b7/d0/d1'));assert((await page.locator('#focus-note').innerText()).includes('Call-level dependencies'));
 assert((await metrics()).target<focused.target);await click('Exit Edit (Tab)');assert.equal(await source(),baseline);
 // Partial arbitrary TS remains inspectable, not exact; a hidden 6,000-point output reveals one picked item, not 6,000 rows.
 const code=baseline+'\nexport const many=Array.from({length:6000},(_,i)=>point(i%100,0,Math.floor(i/100)));\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(code);await click('Run');await valid();await option('many array').click();await page.getByLabel('Filter children',{exact:true}).fill('5999');await chooseOutput(page,'5999');
 await click('Edit');assert.equal(await page.locator('#focus-bar').getAttribute('data-partial'),'true');assert.equal((await metrics()).target,1);assert.equal(await page.locator('#entry-list .portable-member').count(),0);await click('Exit Edit (Tab)');assert.equal(await source(),code);
 assert.deepEqual(errors,[]);console.log('Edit colors, context toggles and explicit reveal, Tab/Escape, typing safety, physical live edit, Undo, nested selection and partial 6000-point output passed',focused)
}finally{await browser.close()}
