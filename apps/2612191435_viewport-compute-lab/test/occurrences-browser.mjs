import {targetOnly} from './mode-helpers.mjs';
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
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 const empty=await source();
 const model=empty+'\nexport const a=point(0,0,1);\nexport const b=a;\nexport const nested=[a];\n';
 for(const objects of ['["a","b","nested"]','["nested","b","a"]']){
  await edit(model.replace('export const display:string[]=[];', 'export const display:string[]='+objects+';'));
  await canvas.click({position:{x:12,y:12}});await click('Zoom');await page.waitForTimeout(300);await pick();
  assert.deepEqual(await selected(),['a']);assert.deepEqual((await options()).slice(1),['b','nested[0]']);
 }
 await page.getByLabel('Shared geometry addresses',{exact:true}).selectOption({label:'b'});assert.deepEqual(await selected(),['b']);await pick();assert.deepEqual(await selected(),['b']);
 await page.getByLabel('Shared geometry addresses',{exact:true}).selectOption({label:'nested[0]'});assert.deepEqual(await selected(),['nested']);assert.match(await page.locator('.output-address').innerText(),/nested\[0\]/);await pick();assert.equal(await page.locator('.output-address').innerText(),'nested');await pick(true);assert.match(await page.locator('.output-address').innerText(),/nested\[0\]/);
 await targetOnly(page);await pick(true);assert.match(await page.locator('.output-address').innerText(),/nested\[0\]/);await click('Exit Edit (Tab)');
 await click('Edit');await pick(true);assert.match(await page.locator('.output-address').innerText(),/nested\[0\]/);await click('Exit Edit (Tab)');
 // Source stays untouched by interaction.
 assert.equal(await source(),model.replace('export const display:string[]=[];', 'export const display:string[]=["nested","b","a"];'));
 console.log('Shared primitive real clicks, reversed order, exact alternate nested address, target-only/Edit passed');
}finally{await browser.close()}
