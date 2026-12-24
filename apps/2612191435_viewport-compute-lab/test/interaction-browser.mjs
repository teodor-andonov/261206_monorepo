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
 // Independent context visibility and explicit Explorer selection.
 await sel('P1');await page.keyboard.press('Tab');for(const n of ['Show editable upstream','Show other upstream','Show downstream','Show unrelated context']){const c=page.getByRole('checkbox',{name:n,exact:true});if(await c.isChecked())await c.uncheck()}
 assert.deepEqual(await pickable(),['P1']);assert(!await row('assembly').isDisabled());assert(!await eye('P1').isDisabled());await click('Zoom');await shot('after-target-only');
 await sel('P2');assert((await pickable()).includes('P2'));await page.keyboard.press('Escape');assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),0);assert.deepEqual(await pickable(),['P1']);assert.equal(await page.locator('#focus-target').innerText(),'Edit: P1');
 await click('Exit Edit (Tab)');assert.equal(await source(),base);
 // Edit anchor and selection are distinct. Temporary upstream geometry is actually shown; original visibility is still represented by the checkbox.
 await sel('assembly');await click('Zoom');await click('Edit');for(const n of ['Show editable upstream','Show other upstream','Show downstream','Show unrelated context']){const c=page.getByRole('checkbox',{name:n,exact:true});if(!await c.isChecked())await c.check()}
 assert(!await eye('guideSurface').isDisabled());assert(!await row('copiedModule').isDisabled());await shot('after-edit');
 await sel('facadeAttractor');assert.equal(await row('assembly').getAttribute('aria-selected'),'false');assert.equal(await row('facadeAttractor').getAttribute('aria-selected'),'true');assert(await row('assembly').getByLabel('Edit target').count()===1);await click('Zoom');await click('Move point');await shot('after-gumball');await page.keyboard.press('Escape');assert(await page.locator('#focus-bar').isVisible());await click('Exit Edit (Tab)');
 // Nested anchor persists when inspecting another returned member.
 await sel('assembly');await (await child('F/b6/b7/d0/d1')).click();await (await child('panel')).click();await click('Edit');const target=await page.locator('#focus-target').innerText();await click('Inspect assembly');await (await child('F/b5/b6/d0/d1')).click();assert.equal(await page.locator('#focus-target').innerText(),target);await click('Exit Edit (Tab)');assert.equal(await source(),base);
 await page.evaluate(()=>{localStorage.setItem('testlab-theme','dark');window.dispatchEvent(new Event('testlab:themechange'))});await sel('assembly');await click('Zoom');await click('Edit');await shot('after-edit-dark');await click('Exit Edit (Tab)');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await click('Source');await page.waitForTimeout(150);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await shot('after-mobile');
 assert.deepEqual(errors,[]);console.log('Interaction parity, hidden preview and shared-source selection, fixed scope, mode visibility, XYZ visual states, dark/mobile passed');
}finally{await browser.close()}
