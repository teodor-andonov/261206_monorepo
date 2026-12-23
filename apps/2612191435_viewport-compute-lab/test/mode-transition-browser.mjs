import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const row=n=>page.locator('[data-name="'+n+'"] .entry');
const selected=()=>page.locator('#entry-list [aria-selected=true]').evaluateAll(es=>es.map(e=>e.closest('[data-name]').dataset.name).sort());
const vp=page.locator('#viewport'),canvas=vp.locator('canvas'),form=page.locator('#command-form');
const pickable=()=>vp.evaluate(e=>JSON.parse(e.dataset.pickableNames).sort());
const camera=()=>vp.evaluate(e=>({position:e.dataset.cameraPosition.split(",").map(x=>Number(Number(x).toFixed(8))),direction:e.dataset.cameraDirection.split(",").map(x=>Number(Number(x).toFixed(8)))}));
const esc=()=>page.keyboard.press('Escape');
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 await row('lower').click();await row('upper').click({modifiers:['Control']});await page.keyboard.press('i');await click('Zoom');await page.waitForTimeout(350);
 const baselineCamera=await camera(),priorSelection=await selected();assert.deepEqual(await pickable(),['lower','upper']);assert(await page.locator('#isolation-bar').isVisible());
 await click('Loft between curves');assert(await form.isVisible());assert(await page.locator('#isolation-bar').isVisible());assert.equal(await page.getByLabel('First curve',{exact:true}).inputValue(),'lower');
 assert.equal(await page.getByLabel('Second curve',{exact:true}).inputValue(),'upper');assert(await row('P1').isDisabled());
 await click('Pick First curve');await click('Use full model');assert(!await row('P1').isDisabled());
 const b=await canvas.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+75,b.y+b.height/2+40,{steps:6});await page.mouse.up();await page.waitForTimeout(200);assert.notDeepEqual(await camera(),baselineCamera);
 await esc();assert(await form.isVisible());assert(await page.locator('#isolation-bar').isVisible());assert(await row('P1').isDisabled());await esc();assert(!await form.isVisible());await page.waitForTimeout(200);assert.deepEqual(await camera(),baselineCamera);assert.deepEqual(await selected(),priorSelection);assert.deepEqual(await pickable(),['lower','upper']);assert.equal(await source(),base);
 await click('Loft between curves');await form.getByRole('button',{name:'Cancel',exact:true}).click();assert(await page.locator('#isolation-bar').isVisible());assert.deepEqual(await selected(),priorSelection);await esc();
 await row('lower').click();await page.keyboard.press('e');assert.equal(await page.locator('#focus-target').innerText(),'Edit: lower');const editCamera=await camera();
 await click('Loft between curves');assert(await page.locator('#focus-bar').isVisible());assert(await row('upper').isDisabled());
 await click('Use full model');assert(!await row('upper').isDisabled());await esc();assert(await form.isVisible());assert(await row('upper').isDisabled());await form.getByRole('button',{name:'Cancel',exact:true}).click();assert(await page.locator('#focus-bar').isVisible());assert.equal(await page.locator('#focus-target').innerText(),'Edit: lower');assert.deepEqual(await camera(),editCamera);
 // Editable existing reference selection can be cancelled without changing its source or mode.
 await row('lower').click();const buttons=page.locator('#inspect button').filter({hasText:/^Pick /});if(await buttons.count()){await buttons.first().click();await esc();assert(await page.locator('#focus-bar').isVisible());assert.equal(await source(),base)}
 await click('Loft between curves');await click('Use full model');await page.getByRole('tab',{name:'Graph',exact:true}).click();await page.getByLabel('Graph scope',{exact:true}).selectOption('02 Curves and collections');await click('Graph output upper');assert.equal(await page.getByLabel('Second curve',{exact:true}).inputValue(),'upper');await page.getByRole('tab',{name:'Script',exact:true}).click();assert(await form.getByText('Apply returns to Normal and shows the new result.').isVisible());await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();
 assert(!await page.locator('#focus-bar').isVisible());assert(!await page.locator('#isolation-bar').isVisible());assert.match(await source(),/export const loft1 = loft\(lower, upper\)/);
 await click('Undo');await valid();assert.equal(await source(),base);console.log('Mode-aware Loft, exact selection + camera restore, explicit scope expansion, reference cancellation, successful Normal transition passed');
}finally{await browser.close()}
