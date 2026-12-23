
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const baseline=await source();
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');
 assert(await page.locator('.graph-wires path').count()>5);
 await click('Graph node sharedLine');await page.screenshot({path:join(tmpdir(),'bobi143-graph.png')});assert.equal(await page.locator('#inspect h2').innerText(),'sharedLine');
 await click('Graph output P4');await click('sharedLine input End');await click('Apply wire');await valid();
 await click('Script');assert((await source()).includes('sharedLine=line(P1,P4)'));
 await click('Undo');await valid();assert.equal(await source(),baseline);
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('02 Curves and collections');
 assert(await page.getByRole('button',{name:'Graph output movedCurves[0]',exact:true}).count());
 assert(await page.getByRole('button',{name:'Graph output movedCurves[1]',exact:true}).count());
 await click('Graph output movedCurves[0]');assert.equal(await page.locator('#inspect .output-address').innerText(),'movedCurves[0]');
 await click('Cancel wire');await click('Graph node movedLoft');assert.equal(await page.locator('#inspect h2').innerText(),'movedLoft');
 await page.getByLabel('Graph scope',{exact:true}).selectOption('Views and pages');
 assert(await page.locator('[data-node=depthView] .graph-partial').count(),'computed expression should be marked partial');
 await click('Fit');assert(await page.locator('.graph-node').count()>0);
 await click('Script');assert.equal(await source(),baseline);
 const edited=baseline.replace('sharedLine=line(P1,P2)','sharedLine=line(P3,P2)');await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(edited);await click('Run');await valid();
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('01 Points and lines');assert((await page.getByRole('button',{name:'sharedLine input Start',exact:true}).innerText()).includes('P3'));
 await click('Undo');await valid();await click('Script');assert.equal(await source(),baseline);
 assert.deepEqual(errors,[]);console.log('source-derived graph connections, nested outputs, rewire/undo and opaque expressions passed');
}finally{await browser.close()}
