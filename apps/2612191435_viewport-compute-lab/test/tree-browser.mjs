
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
const expand=n=>click('Expand '+n);
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const base=await source();
 await expand('A');await option('point output of A').click();assert.equal(await page.locator('#inspect .output-address').innerText(),'A');assert(await page.getByRole('button',{name:'Inputs: A = point()',exact:true}).count());
 await expand('division');await expand('surface1');await expand('edges');
 const edge='division.surface1.edges["U/b0/d0/b0/d1"]';
 await option(edge).click();assert.equal(await page.locator('#inspect .output-address').innerText(),edge);
 const checkbox=page.getByLabel('Show '+edge+' in view',{exact:true});assert(await checkbox.isChecked());await checkbox.uncheck();await valid();assert(!(await checkbox.isChecked()));assert((await source()).includes('export const visibility'));
 await click('Undo');await valid();assert.equal(await source(),base);
 await page.getByLabel('Show division in view',{exact:true}).uncheck();await valid();assert(!(await checkbox.isChecked()));await click('Undo');await valid();assert(await checkbox.isChecked());
 await expand('assembly');await expand('F/b6/b7/d0/d1');await expand('frame');await expand('left');
 const fixing='memberAt(assembly, ["F/b6/b7/d0/d1","frame","left","fixing1"])!';
 await option(fixing).click();assert.equal(await page.locator('#inspect .output-address').innerText(),fixing);assert((await page.locator('#inspect').innerText()).includes('diameter'));
 await click('Isolate');await click('Zoom');await click('Exit isolation');
 await checkbox.uncheck();await valid();await click('Save project');await page.getByText('Saved ordinary project files.',{exact:false}).waitFor();await click('Open project');await valid();
 await expand('division');await expand('surface1');await expand('edges');assert(!(await checkbox.isChecked()));
 // A large, ordinary generated array stays compact, and search opens only its matching member.
 const code=(await source())+'\nexport const samples=Array.from({length:6000},(_,i)=>i);\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(code);await click('Run');await valid();
 await expand('samples');assert((await page.locator('.portable-member[data-ref^="samples["]').count())<=80);
 await page.getByLabel('Find data',{exact:true}).fill('samples[5999]');await option('samples[5999]').click();assert((await page.locator('#inspect').innerText()).includes('5999'));assert((await page.locator('.portable-member[data-ref^="samples["]').count())===1);
 console.log('call/output tree, leaf visibility, saved source, nested assembly, 6000 item lazy search passed');
}finally{await browser.close()}

