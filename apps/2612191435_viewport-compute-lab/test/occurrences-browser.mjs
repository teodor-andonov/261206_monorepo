import {chooseOutput,outputRow} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const edit=async s=>{await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(s);await click('Run');await valid()};
const selected=()=>page.locator('#entry-list [aria-selected=true]').evaluateAll(es=>es.map(e=>e.closest('[data-name]').dataset.name));
const canvas=page.locator('#viewport canvas');
const pick=async(alt=false)=>{const box=await canvas.boundingBox();await canvas.click({position:{x:box.width/2,y:box.height/2},modifiers:alt?['Alt']:[]})};
const options=()=>page.getByLabel('Shared geometry addresses',{exact:true}).locator('option').allTextContents();
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const before=await source(),row=n=>page.locator('[data-name='+JSON.stringify(n)+'] .entry');
 const address=()=>page.locator('.output-address').innerText(),cell='F/b6/b7/d0/d1';
 const path=[cell,'frame','left','fixing1'];
 await row('assembly').click();for(const key of path)await chooseOutput(page,key);
 await click('Zoom');await page.waitForTimeout(350);await pick();
 assert.match(await address(),/assembly.*fixing1/);
 for(const key of ['left','frame',cell]){
  await page.getByRole('navigation',{name:'Containment path'}).getByText(key,{exact:true}).click();
  assert.equal(JSON.parse(await page.locator('#inspector-outputs').getAttribute('data-selected-path')).at(-1),key)
 }
 await click('Inspect assembly');await outputRow(page,path).click();assert.match(await address(),/fixing1/);
 await page.locator('#representation').selectOption('facadeAnalysis');
 for(const name of ['glazedOnly','assembly']){
  await row(name).click();await chooseOutput(page,cell);await chooseOutput(page,'panel');
  await click('Zoom');await page.waitForTimeout(300);await pick();
  assert.equal(await address(),'memberAt('+name+', '+JSON.stringify([cell,'panel'])+')!');
  assert.deepEqual(await selected(),[name]);assert.equal(await page.locator('#code').getAttribute('data-selected-address'),await address());
  assert((await options()).some(o=>o.includes(name==='assembly'?'glazedOnly':'assembly')))
 }
 await row('P2').click();assert.match(await page.locator('#selection-visibility').innerText(),/Temporary/);
 assert.equal(await source(),before);console.log('Demo fixing, ancestors, filtered and assembly paths, analysis and hidden reveal passed');
}finally{await browser.close()}
