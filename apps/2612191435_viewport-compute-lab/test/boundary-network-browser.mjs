import {chooseOutput} from './output-tree-helpers.mjs';import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4389/');await valid();await click('Boundary geometry demo');
 await row('joined').click();await chooseOutput(page,'0');await chooseOutput(page,'edge2');
 const field=page.getByLabel('Selected edge continuity',{exact:true});assert.equal(await field.inputValue(),'smooth');
 await field.selectOption('crease');await valid();assert.equal(await field.inputValue(),'crease');
 assert.match(await page.locator('.cm-content').textContent(),/mode":"crease"/);
 await click('Undo');await valid();assert.equal(await field.inputValue(),'smooth');
 console.log('Exact network edge selection edits authored patch rule and Undo restores smooth');
}finally{await browser.close()}
