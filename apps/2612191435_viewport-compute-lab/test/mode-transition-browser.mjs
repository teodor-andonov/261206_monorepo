import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const row=n=>page.locator('[data-name="'+n+'"] .entry'),selected=()=>page.locator('#entry-list [aria-selected=true]').evaluateAll(es=>es.map(e=>e.closest('[data-name]').dataset.name).sort());
const eye=n=>page.getByRole('checkbox',{name:'Show '+n+' in view',exact:true});
const context=()=>page.getByRole('checkbox',{name:'Show unrelated context',exact:true});
const vp=page.locator('#viewport'),canvas=vp.locator('canvas'),form=page.locator('#command-form'),bar=page.locator('#focus-bar');
const workers=()=>vp.evaluate(e=>+e.dataset.workerStarts),pickable=()=>vp.evaluate(e=>JSON.parse(e.dataset.pickableNames).sort());
const camera=()=>vp.evaluate(e=>({position:e.dataset.cameraPosition.split(",").map(x=>Number(Number(x).toFixed(8))),direction:e.dataset.cameraDirection.split(",").map(x=>Number(Number(x).toFixed(8)))}));
const esc=()=>page.keyboard.press('Escape'),anchor=()=>page.locator('#focus-target').innerText();
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 // Selection and context gestures are chronological and never evaluate source.
 await row('lower').click();const initialCamera=await camera(),initialWorkers=await workers();
 await page.keyboard.press('Tab');assert.equal(await anchor(),'Edit: lower');assert.deepEqual(await camera(),initialCamera);
 await context().uncheck();await row('P1').click();assert((await pickable()).includes('P1'));assert.deepEqual(await selected(),['P1']);
 await click('Undo');assert.deepEqual(await selected(),['lower']);assert(!await context().isChecked());assert(!(await pickable()).includes('P1'));
 await click('Undo');assert(await context().isChecked());await click('Redo');assert(!await context().isChecked());
 await click('Redo');assert.deepEqual(await selected(),['P1']);await page.getByRole('button',{name:'Move point',exact:true}).click();await esc();assert.equal(await anchor(),'Edit: lower');assert.deepEqual(await selected(),[]);
 await click('Undo');assert.deepEqual(await selected(),['P1']);assert.equal(await workers(),initialWorkers);assert.equal(await source(),base);
 // An actual source edit is stored between session actions.
 const x=page.locator('#inspect').getByLabel('X',{exact:true});const oldX=Number(await x.inputValue());await x.fill(String(oldX+1));await x.press('Tab');await valid();
 const changed=await source();assert.notEqual(changed,base);const changedWorkers=await workers();assert.equal(changedWorkers,initialWorkers+1);
 await row('P2').click();await context().check();await click('Undo');assert(!await context().isChecked());await click('Undo');assert.deepEqual(await selected(),['P1']);assert.equal(await workers(),changedWorkers);
 await click('Undo');await valid();assert.equal(await source(),base);assert.equal(await workers(),changedWorkers+1);assert.equal(await anchor(),'Edit: lower');
 await click('Redo');await valid();assert.equal(await source(),changed);assert.deepEqual(await selected(),['P1']);const restored=await workers();await click('Redo');assert.deepEqual(await selected(),['P2']);await click('Redo');assert(await context().isChecked());assert.equal(await workers(),restored);
 await click('Undo');await click('Undo');await click('Undo');await valid();assert.equal(await source(),base);
 // H and the visibility checkbox act on the current multi-selection, not the temporary roles.
 await row('P1').click();await row('P2').click({modifiers:['Control']});await page.keyboard.press('h');await valid();assert(!await eye('P1').isChecked());assert(!await eye('P2').isChecked());assert(!(await pickable()).includes('P1'));
 const hiddenSource=await source();assert.notEqual(hiddenSource,base);await row('P1').click();assert((await pickable()).includes('P1'));assert(!await eye('P1').isChecked());await esc();assert(!(await pickable()).includes('P1'));assert.equal(await source(),hiddenSource);
 await click('Undo');await click('Undo');await click('Undo');await valid();assert.equal(await source(),base);assert(await eye('P1').isChecked());assert(await eye('P2').isChecked());
 await click('Exit Edit (Tab)');assert(!await bar.isVisible());await click('Undo');assert(await bar.isVisible());assert.equal(await anchor(),'Edit: lower');await click('Redo');assert(!await bar.isVisible());
 // Drafts use a scoped model, permit temporary expansion, and restore the entire pre-command interaction on cancellation.
 await row('lower').click();await click('Edit');await context().uncheck().catch(()=>{});await click('Zoom');await page.waitForTimeout(300);
 const baselineCamera=await camera(),priorSelection=await selected(),beforeDraft=await source();
 await click('Loft between curves');assert(await form.isVisible());assert(await bar.isVisible());assert.equal(await page.getByLabel('First curve',{exact:true}).inputValue(),'lower');
 assert(await row('upper').isDisabled());await click('Use full model');assert(!await row('upper').isDisabled());
 const b=await canvas.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+75,b.y+b.height/2+40,{steps:6});await page.mouse.up();await page.waitForTimeout(200);assert.notDeepEqual(await camera(),baselineCamera);
 await esc();assert(await form.isVisible());assert(await bar.isVisible());await esc();assert(!await form.isVisible());assert(await bar.isVisible());await page.waitForTimeout(100);assert.deepEqual(await camera(),baselineCamera);assert.deepEqual(await selected(),priorSelection);assert.equal(await source(),beforeDraft);
 await click('Loft between curves');await click('Use full model');await page.getByRole('tab',{name:'Graph',exact:true}).click();await page.getByLabel('Graph scope',{exact:true}).selectOption('02 Curves and collections');await click('Graph output upper');assert.equal(await page.getByLabel('Second curve',{exact:true}).inputValue(),'upper');await page.getByRole('tab',{name:'Script',exact:true}).click();assert(await form.getByText('Apply creates the result without leaving Edit.').isVisible());await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();
 assert(await bar.isVisible());assert.equal(await anchor(),'Edit: lower');assert.match(await source(),/export const loft1 = loft\(lower, upper\)/);
 await click('Undo');await valid();assert.equal(await source(),base);assert.equal(await anchor(),'Edit: lower');assert.deepEqual(await selected(),['lower']);
 await click('Exit Edit (Tab)');console.log('Tab/anchor, session-only chronological Undo/Redo, source evaluation, H multi-hide/reveal, cancellation camera and scoped command Apply passed');
}finally{await browser.close()}
