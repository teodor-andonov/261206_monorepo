import {outputChild} from './output-tree-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const row=n=>page.locator('[data-name="'+n+'"] .entry');
const sel=n=>row(n).click();
const eye=n=>page.getByLabel('Show '+n+' in view',{exact:true});
const child=n=>outputChild(page,n);
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:join(tmpdir(),'bobi184-'+n+'.png')})};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const pickable=()=>page.locator('#viewport').evaluate(e=>JSON.parse(e.dataset.pickableNames));
const cvs=page.locator('#viewport canvas');
try {
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 // The list header/search never disappears after viewport or Explorer selection.
 await sel('assembly');await click('Zoom');assert(await page.getByRole('heading',{name:'Explorer',exact:true}).isVisible());await shot('after-normal');
 await sel('P1');await click('Zoom');await page.waitForTimeout(150);
 const details=await page.locator('#inspect').innerText(),b=await cvs.boundingBox();
 await cvs.click({position:{x:b.width/2,y:b.height/2}});assert(await row('P1').getAttribute('aria-selected')==='true');assert.equal(await page.locator('#inspect').innerText(),details);
 // Explicit Explorer selection previews hidden geometry without changing saved visibility.
 await sel('lowRail');assert(!await eye('lowRail').isChecked());assert((await page.locator('#selection-visibility').innerText()).includes('Temporary preview'));assert((await pickable()).includes('lowRail'));assert.equal(await source(),base);await page.keyboard.press('Escape');assert(!(await pickable()).includes('lowRail'));
 // Shared geometry aliases remain addressable and do not change saved view.
 await sel('modules');assert((await page.locator('#selection-visibility').innerText()).includes('Temporary preview'));await click('Zoom');assert((await page.locator('#viewport .labels .strong').count())>0);await shot('after-shared');
 await sel('assembly');await page.keyboard.press('Tab');assert((await pickable()).includes('modules'));assert((await pickable()).includes('P2'));
 await page.keyboard.press('Escape');assert.equal(await source(),base);assert.deepEqual(errors,[])
}finally{await browser.close()}
