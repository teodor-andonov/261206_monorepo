import {sourceHistory} from './mode-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const option=n=>page.getByRole('option',{name:n,exact:true});
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const direction=()=>page.locator('#viewport').evaluate(e=>e.dataset.cameraDirection.split(',').map(Number));
const position=()=>page.locator('#viewport').evaluate(e=>e.dataset.cameraPosition);
const near=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<1e-5);
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 await option('assembly collection').click();await click('Zoom');await page.waitForTimeout(200);
 const b=await page.locator('#viewport canvas').boundingBox(),a=await direction();await page.mouse.move(b.x+b.width*.65,b.y+b.height*.7);await page.mouse.down();await page.mouse.move(b.x+b.width*.65+80,b.y+b.height*.7+35,{steps:8});await page.mouse.up();await page.waitForTimeout(100);const rotated=await direction();assert(!near(a,rotated));const at=await position();await page.waitForTimeout(350);assert.equal(await position(),at);
 await click('Zoom');await page.waitForTimeout(100);assert(near(rotated,await direction()));await click('Edit');await page.waitForTimeout(100);assert(near(rotated,await direction()));assert(await page.locator('#focus-bar').isVisible());const bar=await page.locator('#focus-bar').boundingBox();await page.getByRole('checkbox',{name:'Show unrelated context',exact:true}).uncheck();await page.waitForTimeout(100);const next=await page.locator('#focus-bar').boundingBox();assert.equal(Math.round(bar.x),Math.round(next.x));assert.equal(Math.round(bar.y),Math.round(next.y));await click('Exit Edit (Tab)');
 const parts=page.getByLabel('Parts modules',{exact:true});assert(await parts.isChecked());for(const n of ['framingParts','pickedFins','ruleFins','cap'])assert(await page.getByLabel('Parts '+n,{exact:true}).isChecked());
 await page.keyboard.press('Escape');await page.waitForTimeout(100);assert.equal(await page.locator('#viewport .labels span').count(),0);
 await option('bays record').click();assert.equal(await page.locator('.record-table tbody tr').count(),13);assert(!await page.getByRole('option',{name:'b1 bayGuide',exact:true}).count());
 const field=page.getByLabel('b1 at',{exact:true});await field.fill('0.09');await field.press('Tab');await click('Apply table');await valid();assert((await source()).includes('"at": 0.09'));await sourceHistory(page);assert.equal(await source(),base);
 await page.getByLabel('New row name',{exact:true}).fill('bExtra');await click('Add row');const newAt=page.getByLabel('bExtra at',{exact:true});await newAt.fill('0.04');await newAt.press('Tab');await click('Apply table');await valid();assert((await source()).includes('"bExtra"'));await sourceHistory(page);assert.equal(await source(),base);
 await page.getByLabel('New property name',{exact:true}).fill('description');await page.getByLabel('New property type',{exact:true}).selectOption('string');await click('Add property');await page.getByLabel('b0 description',{exact:true}).fill('edge');await page.getByLabel('b0 description',{exact:true}).press('Tab');await click('Apply table');await valid();assert((await source()).includes('"description": "edge"'));await sourceHistory(page);
 await page.getByLabel('b1 at',{exact:true}).fill('0');await page.getByLabel('b1 at',{exact:true}).press('Tab');await click('Apply table');await page.getByRole('status').filter({hasText:'distinct guide positions'}).waitFor();assert.equal(await source(),base);await click('Reset table');
 await page.screenshot({path:join(tmpdir(),'bobi174-table.png')});
 await click('New data table');await valid();assert((await source()).includes('export const data1 = {row1:{value:0}}'));assert(await page.getByLabel('row1 value',{exact:true}).isVisible());await page.getByLabel('row1 value',{exact:true}).fill('17');await page.getByLabel('row1 value',{exact:true}).press('Tab');await click('Apply table');await valid();assert((await source()).includes('"value": 17'));
 assert.deepEqual(errors,[]);console.log('Camera preservation/no inertia, coherent mode location, no labels, all assembly inputs and editable generic guide table passed');
}finally{await browser.close()}
