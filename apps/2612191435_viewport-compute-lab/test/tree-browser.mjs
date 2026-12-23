
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('nested-tree-test',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:/Valid executable project|Opened project folder/}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const option=n=>page.getByRole('option',{name:n,exact:true});
const child=async n=>{await click('Choose child');await page.locator('.child-options').getByRole('button',{name:n,exact:true}).click()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 assert.equal(await page.locator('[data-name=assembly] .kind').innerText(),'assemble');
 assert.equal(await page.locator('#entry-list .portable-member').count(),0);
 await option('A point').click();await option('C point').click({modifiers:['Shift']});assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),3);
 await option('B point').click({modifiers:['Control']});assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),2);
 const eye=n=>page.getByLabel('Show '+n+' in view',{exact:true});
 await eye('A').uncheck();await valid();assert(!(await eye('A').isChecked()));assert(!(await eye('C').isChecked()));assert(await eye('B').isChecked());await click('Undo');await valid();assert.equal(await source(),base);
 await eye('B').uncheck();await valid();assert(await eye('A').isChecked());assert(!(await eye('B').isChecked()));await click('Undo');await valid();
 await option('division record').click();await child('surface1');await child('edges');await child('U/b0/d0/b0/d1');
 const edge='division.surface1.edges["U/b0/d0/b0/d1"]';assert.equal(await page.locator('#inspect .output-address').innerText(),edge);
 const checkbox=eye(edge);assert(await checkbox.isChecked());await checkbox.uncheck();await valid();assert(!(await checkbox.isChecked()));assert((await source()).includes('export const visibility'));await click('Undo');await valid();assert.equal(await source(),base);
 await option('assembly collection').click();await child('F/b6/b7/d0/d1');await child('frame');await child('left');await child('fixing1');
 const fixing='memberAt(assembly, ["F/b6/b7/d0/d1","frame","left","fixing1"])!';assert.equal(await page.locator('#inspect .output-address').innerText(),fixing);assert((await page.locator('#inspect').innerText()).includes('diameter'));
 await click('Isolate');await click('Zoom');await click('Exit isolation');await click('Parent output');assert.equal(await page.locator('#inspect h2').innerText(),'left');
 await option('division record').click();await child('surface1');await child('edges');await child('U/b0/d0/b0/d1');await checkbox.uncheck();await valid();
 await click('Save project');await page.getByText('Saved ordinary project files.',{exact:false}).waitFor();await click('Open project');await valid();await option('division record').click();await child('surface1');await child('edges');await child('U/b0/d0/b0/d1');assert(!(await checkbox.isChecked()));
 const code=(await source())+'\nexport const samples=Array.from({length:6000},(_,i)=>i);\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(code);await click('Run');await valid();
 await option('samples array').click();await click('Choose child');assert((await page.locator('#inspect .child-options button[data-ref]').count())<=80);assert.equal(await page.locator('#entry-list .portable-member').count(),0);
 await page.getByLabel('Filter children',{exact:true}).fill('5999');await page.locator('.child-options').getByRole('button',{name:'5999',exact:true}).click();assert((await page.locator('#inspect').innerText()).includes('samples[5999]'));
 console.log('compact construction history, shift and batch visibility, Inspector output, saved visibility and 6000 item search passed');
}finally{await browser.close()}
