import {sourceHistory} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole(n==='Graph'?'tab':'button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const baseline=await source();
 const camera=await page.locator('#viewport').getAttribute('data-camera-position');
 await page.locator('[data-name="assembly"] .entry').click();await chooseOutput(page,'F/b6/b7/d0/d1');await chooseOutput(page,'panel');
 const exact=await page.locator('.output-address').innerText();
 await click('Graph');assert.equal(await page.locator('[data-node="assembly"]').getAttribute('data-selected-ref'),exact);
 assert.equal(await page.locator('[data-node="assembly"] .graph-output').count(),1);
 const count=await page.locator('.graph-node').count();await click('Related');assert(await page.locator('.graph-node').count()<count);
 assert(await page.locator('[data-node=modules]').count());await click('Related');assert.equal(await page.locator('.graph-node').count(),count);
 const after=(await page.locator('#viewport').getAttribute('data-camera-position')).split(',').map(Number);
 assert(camera.split(',').every((v,i)=>Math.abs(Number(v)-after[i])<1e-8));
 await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');
 assert(await page.locator('.graph-wires path').count()>5);
 await click('Graph node sharedLine');await page.screenshot({path:join(tmpdir(),'bobi143-graph.png')});assert.equal(await page.locator('#inspect h2').innerText(),'sharedLine');
 assert.equal(await page.locator('.graph-node:not(.selected) .graph-port').count(),0);
 await click('Graph node P4');await click('Graph output P4');
 assert(await page.locator('[data-node=sharedLine] .wireable').count());
 await click('sharedLine input End');await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();
 assert.equal(await source(),baseline);await click('Apply');await valid();
 await click('Script');assert((await source()).includes('sharedLine=line(P1,P4)'));
 await sourceHistory(page);assert.equal(await source(),baseline);
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('02 Curves and collections');
 assert.equal(await page.locator('[data-node=movedCurves] .graph-output').count(),0);
 await click('Graph node movedCurves');await chooseOutput(page,'0');await click('Graph output movedCurves[0]');assert.equal(await page.locator('#inspect .output-address').innerText(),'movedCurves[0]');
 await click('Cancel wire');await chooseOutputFromRoot();
 async function chooseOutputFromRoot(){
  await click('Graph node movedCurves');await chooseOutput(page,'1');await click('Graph output movedCurves[1]');
  await click('movedLoft input First curve');
  await page.locator('#command-form').waitFor();await page.locator('#command-form').getByText('Cancel',{exact:true}).click();
  assert.equal(await source(),baseline)
 }
 await click('Graph node movedLoft');assert.equal(await page.locator('#inspect h2').innerText(),'movedLoft');
 await page.getByLabel('Graph scope',{exact:true}).selectOption('Views and pages');
 assert(await page.locator('[data-node=depthView] .graph-partial').count(),'computed expression should be marked partial');
 await click('Fit');assert(await page.locator('.graph-node').count()>0);
 const host=page.locator('#graph-scroll'),box=await host.boundingBox();const transform=await page.locator('.graph-canvas').evaluate(e=>e.style.transform);await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.wheel(0,-350);await page.waitForTimeout(150);assert.notEqual(await page.locator('.graph-canvas').evaluate(e=>e.style.transform),transform);
 await page.mouse.down({button:'middle'});await page.mouse.move(box.x+box.width*.2,box.y+box.height*.2,{steps:6});await page.mouse.up({button:'middle'});assert(await host.evaluate(e=>e.scrollTop||e.scrollLeft));
 await click('Script');assert.equal(await source(),baseline);
 const edited=baseline.replace('sharedLine=line(P1,P2)','sharedLine=line(P3,P2)');await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(edited);await click('Run');await valid();
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');await click('Graph node sharedLine');assert((await page.getByRole('button',{name:'sharedLine input Start',exact:true}).innerText()).includes('P3'));
 await sourceHistory(page);await click('Script');assert.equal(await source(),baseline);
 assert.deepEqual(errors,[]);console.log('source-derived graph connections, nested outputs, rewire/undo and opaque expressions passed');
}finally{await browser.close()}
