import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';import {chooseOutput} from './output-tree-helpers.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(25000);page.on('dialog',d=>d.accept());
const row=n=>page.locator('[data-name="'+n+'"] .entry'),button=n=>page.getByRole('button',{name:n,exact:true}),click=n=>button(n).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor(),form=page.locator('#command-form');
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const preview=()=>page.getByRole('status').filter({hasText:'Preview only'}).waitFor();
try{
 await page.goto((process.argv[2]||'http://127.0.0.1:4389/')+'?demo=boundary');await valid();
 // Header contains only common controls. All other operations use catalogue.
 assert.equal(await page.locator('header button#reference-rhino').count(),0);
 for(const cmd of ['action:new','action:open','action:publish','action:referenceRhino','action:delete'])await page.locator('[data-command="'+cmd+'"]').waitFor();
 // Author a new curve after an existing Patch, then extend the existing call.
 await row('gridA').click();await row('gridC').click({modifiers:['Control']});await click('Line through points');await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();await row('line1').waitFor();
 const before=await source();await row('gridPatches').click();await page.getByLabel('Add Boundary curves',{exact:true}).selectOption('gridCrossCurve');await preview();assert(await form.getByText('4 patches found',{exact:true}).count());await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();const curved=await source();assert.match(curved,/gridPatches=discoverPatches\(\[gridDivide, gridOutline, gridCrossCurve\]/);await click('Undo');await valid();assert.equal(await source(),before);await row('gridPatches').click();await page.getByLabel('Add Boundary curves',{exact:true}).selectOption('line1');
 await preview();assert.equal(await form.locator('h2').innerText(),'Edit Patch');assert(await form.getByText('4 patches found',{exact:true}).count());
 await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();
 const after=await source();assert.match(after,/gridPatches=discoverPatches\(\[gridDivide, gridOutline, line1\]/);assert(after.indexOf('export const line1')<after.indexOf('export const gridPatches'));
 await click('Undo');await valid();assert.equal(await source(),before);
 // Viewport pick route uses one list draft and cancellation preserves source.
 await row('gridPatches').click();await click('Pick Boundary curves');await row('line1').click();await click('Done picking');await preview();await form.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await source(),before);
 // Delete existing source call, not generated members; undo is a source snapshot.
 await row('gridPatches').click();await chooseOutput(page,'0');await click('Delete');await page.getByRole('status').filter({hasText:'Generated results cannot be deleted'}).waitFor();
 await row('gridA').click();await click('Delete');await page.getByRole('status').filter({hasText:'Still used by'}).waitFor();
 await row('line1').click();await page.keyboard.press('Delete');await valid();assert.equal(await row('line1').count(),0);await click('Undo');await valid();assert.equal(await source(),before);
 console.log('Late curve Patch editing, preview/cancel, protected deletion, keyboard Undo and compact catalogue passed');
}finally{await browser.close()}
