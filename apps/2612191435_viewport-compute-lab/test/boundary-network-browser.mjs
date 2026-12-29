import {chooseOutput} from './output-tree-helpers.mjs';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
try{
 await page.goto((process.argv[2]||'http://127.0.0.1:4389/')+'?demo=boundary');await valid();
 await row('cube').click();await chooseOutput(page,'0');await chooseOutput(page,'edge2');
 assert.equal(await page.getByLabel('Selected edge continuity',{exact:true}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Join boundary patches',exact:true}).count(),0);
 await row('gridOutline').click();await row('gridDivide').click({modifiers:['Control']});await click('Patch');
 await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();await page.locator('#command-form').getByRole('button',{name:'Apply',exact:true}).click();await valid();
 await row('discoverPatches1').click();await chooseOutput(page,'1');
 assert.match(await page.locator('.cm-content').textContent(),/discoverPatches\(\[gridOutline, gridDivide\]/);
 await click('Undo');await valid();assert.equal(await row('discoverPatches1').count(),0);
 console.log('Unordered planar network yields two selectable regions; no edge continuity UI');
}finally{await browser.close()}
