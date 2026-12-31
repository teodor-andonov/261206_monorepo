import {outputChild} from './output-tree-helpers.mjs';

import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const row=n=>page.locator('[data-name="'+n+'"] .entry');
const sel=n=>row(n).click();
const eye=n=>page.getByLabel('Show '+n+' in view',{exact:true});
const child=n=>outputChild(page,n);
const shot=async n=>{await page.waitForTimeout(350);await page.screenshot({path:join(tmpdir(),'bobi184-'+n+'.png')})};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const pickable=()=>page.locator('#viewport').evaluate(e=>JSON.parse(e.dataset.pickableNames));
const cvs=page.locator('#viewport canvas');
try {
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const base=await source();
 await sel('P1');await row('P2').click({modifiers:['Control']});
 await eye('P2').click();await valid();
 for(const name of ['P1','P2'])assert(!await eye(name).isChecked());
 await click('Undo');await valid();assert.equal(await source(),base);
 // The list header/search never disappears after viewport or Explorer selection.
 await sel('assembly');await click('Zoom');assert(await page.getByRole('heading',{name:'Explorer',exact:true}).isVisible());await shot('after-normal');
 await sel('P1');await click('Zoom');await page.waitForTimeout(150);
 const details=await page.locator('#inspect').innerText(),b=await cvs.boundingBox();
 await cvs.hover({position:{x:b.width/2,y:b.height/2}});
 await page.waitForFunction(()=>document.querySelector('#viewport').dataset.preselection?.startsWith('P1 ·'));
 console.log('P1 candidates',await page.locator('#viewport').getAttribute('data-pick-candidates'));
 await cvs.click({position:{x:b.width/2,y:b.height/2}});assert(await row('P1').getAttribute('aria-selected')==='true');assert.equal(await page.locator('#inspect').innerText(),details);
 // Explicit Explorer selection previews hidden geometry without changing saved visibility.
 await sel('lowRail');assert(!await eye('lowRail').isChecked());assert((await page.locator('#selection-visibility').innerText()).includes('Temporary preview'));assert((await pickable()).includes('lowRail'));assert.equal(await source(),base);await page.keyboard.press('Escape');assert(!(await pickable()).includes('lowRail'));
 // Shared geometry aliases remain addressable and do not change saved view.
 await sel('modules');assert((await page.locator('#selection-visibility').innerText()).includes('Temporary preview'));await click('Zoom');assert((await page.locator('#viewport .labels .strong').count())>0);await shot('after-shared');
 await sel('assembly');await click('Show inputs');assert((await pickable()).includes('modules'));await page.keyboard.press('Escape');
 await sel('assembly');console.log('Tab focus',await page.evaluate(()=>document.activeElement.tagName));await page.keyboard.press('Tab');
 console.log(await page.locator('#viewport-hint').innerText(),await page.locator('#viewport').getAttribute('data-revealed-inputs'));assert((await pickable()).includes('modules'));assert((await pickable()).includes('P2'));
 await page.keyboard.press('Escape');assert.equal(await source(),base);assert.deepEqual(errors,[]);
 await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 const code=(await source()).replace('export const display:string[]=[]','export const display=["one","two","three"]')+'\nexport const one=point(0,0,0);\nexport const two=point(0,0,0);\nexport const three=point(0,0,0);';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(code);await click('Run');await valid();
 await sel('one');await click('Zoom');
 for(const zoom of [0,-220]){
  const box=await cvs.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);if(zoom)await page.mouse.wheel(0,zoom);await page.waitForTimeout(300);
  const seen=new Set();await page.keyboard.down('Alt');
  for(let i=0;i<3;i++){await page.mouse.click(x,y);seen.add(await page.locator('#code').getAttribute('data-selected-address'))}
  await page.keyboard.up('Alt');assert.deepEqual(seen,new Set(['one','two','three']));
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
