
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
const child=n=>page.locator('.child-options').getByRole('button',{name:n,exact:true});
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
 // Hidden named data remains hidden until explicitly previewed, without changing saved visibility.
 await sel('lowRail');assert(!await eye('lowRail').isChecked());assert((await page.locator('#selection-visibility').innerText()).includes('Hidden in saved view'));await page.keyboard.press('f');assert((await pickable()).includes('lowRail'));assert(!await eye('lowRail').isChecked());assert((await page.locator('#selection-visibility').innerText()).includes('Temporary preview'));assert.equal(await source(),base);await page.keyboard.press('Escape');assert(!(await pickable()).includes('lowRail'));
 // Select an output whose primitive data is shared through assembly, don't duplicate visible geometry.
 await sel('modules');assert((await page.locator('#selection-visibility').innerText()).includes('Shown through another call'));await click('Zoom');assert((await page.locator('#viewport .labels .strong').count())>0);await shot('after-shared');
 // Fixed isolated set: only those results are selectable from any presentation; visibility is temporary.
 await sel('P1');await row('P2').click({modifiers:['Control']});await page.keyboard.press('i');
 assert(await row('assembly').isDisabled());assert(await eye('P1').isDisabled());assert(await eye('P1').isChecked());assert.deepEqual((await pickable()).sort(),['P1','P2']);await click('Zoom');await shot('after-isolate');
 await cvs.click({position:{x:14,y:(await cvs.boundingBox()).height-25}});assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),0);assert.deepEqual((await pickable()).sort(),['P1','P2']);
 await page.getByRole('tab',{name:'Graph',exact:true}).click();const graphAssembly=page.getByRole('button',{name:'Graph node assembly',exact:true});assert(!await graphAssembly.count()||await graphAssembly.isDisabled());await page.getByRole('tab',{name:'Script',exact:true}).click();await page.keyboard.press('Escape');assert(!await row('assembly').isDisabled());assert.equal(await source(),base);
 // Edit anchor and selection are distinct. Temporary upstream geometry is actually shown and selectable.
 await sel('assembly');await click('Zoom');await page.keyboard.press('e');assert(await eye('guideSurface').isDisabled());assert(await eye('guideSurface').isChecked());assert(await row('copiedModule').isDisabled());assert(await row('pickedModule').isDisabled());await shot('after-edit');
 await sel('facadeAttractor');assert.equal(await row('assembly').getAttribute('aria-selected'),'false');assert.equal(await row('facadeAttractor').getAttribute('aria-selected'),'true');assert(await row('assembly').getByLabel('Edit target').count()===1);await click('Zoom');await click('Move point');await shot('after-gumball');await page.keyboard.press('Escape');assert(!await page.locator('#focus-bar').isVisible());
 // Nested scope must not silently widen when inspecting parent call or sibling.
 await sel('assembly');await click('Choose child');await child('F/b6/b7/d0/d1').click();await click('Choose child');await child('panel').click();await page.keyboard.press('i');await click('Inputs: assembly = assemble()');await click('Choose child');assert(await child('F/b5/b6/d0/d1').isDisabled());assert(!await child('F/b6/b7/d0/d1').isDisabled());await page.keyboard.press('Escape');assert.equal(await source(),base);
 await page.evaluate(()=>{localStorage.setItem('testlab-theme','dark');window.dispatchEvent(new Event('testlab:themechange'))});await sel('assembly');await click('Zoom');await page.keyboard.press('e');await shot('after-edit-dark');await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});await page.waitForTimeout(250);await click('Source');await page.waitForTimeout(150);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));await shot('after-mobile');
 assert.deepEqual(errors,[]);console.log('Interaction parity, hidden preview and shared-source selection, fixed scope, mode visibility, XYZ visual states, dark/mobile passed');
}finally{await browser.close()}
