import {sourceHistory} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole(['Script','Graph'].includes(n)?'tab':'button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const baseline=await source();
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');
 assert(await page.locator('.graph-wires path').count()>5);
 await click('Graph node sharedLine');await page.screenshot({path:join(tmpdir(),'bobi143-graph.png')});assert.equal(await page.locator('#inspect h2').innerText(),'sharedLine');
 await click('Graph output P4');await click('sharedLine input End');await click('Apply wire');await valid();
 await click('Script');assert((await source()).includes('sharedLine=line(P1,P4)'));
 await sourceHistory(page);assert.equal(await source(),baseline);
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('02 Curves and collections');
 assert.equal(await page.locator('[data-node=movedCurves] .graph-output').count(),1);
 await click('Graph node movedCurves');await chooseOutput(page,'0');await click('Use as graph output');assert.equal(await page.locator('#inspect .output-address').innerText(),'movedCurves[0]');
 await click('Cancel wire');await click('Graph node movedLoft');assert.equal(await page.locator('#inspect h2').innerText(),'movedLoft');
 await page.getByLabel('Graph scope',{exact:true}).selectOption('Views and pages');
 assert(await page.locator('[data-node=depthView] .graph-partial').count(),'computed expression should be marked partial');
 await click('Fit');assert(await page.locator('.graph-node').count()>0);
 const host=page.locator('#graph-scroll'),box=await host.boundingBox();const transform=await page.locator('.graph-canvas').evaluate(e=>e.style.transform);await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.wheel(0,-350);await page.waitForTimeout(150);assert.notEqual(await page.locator('.graph-canvas').evaluate(e=>e.style.transform),transform);
 await page.mouse.down({button:'middle'});await page.mouse.move(box.x+box.width*.2,box.y+box.height*.2,{steps:6});await page.mouse.up({button:'middle'});assert(await host.evaluate(e=>e.scrollTop||e.scrollLeft));
 await click('Script');assert.equal(await source(),baseline);
 const edited=baseline.replace('sharedLine=line(P1,P2)','sharedLine=line(P3,P2)');await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(edited);await click('Run');await valid();
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');assert((await page.getByRole('button',{name:'sharedLine input Start',exact:true}).innerText()).includes('P3'));
 await sourceHistory(page);await click('Script');assert.equal(await source(),baseline);
 assert.deepEqual(errors,[]);console.log('source-derived graph connections, nested outputs, rewire/undo and opaque expressions passed');
}finally{await browser.close()}
