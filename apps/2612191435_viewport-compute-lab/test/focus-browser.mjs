import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const before=await source(),row=n=>page.locator('[data-name='+JSON.stringify(n)+'] .entry');
 const address=()=>page.locator('.output-address').innerText(),esc=()=>page.keyboard.press('Escape');

 const field=async(label,value)=>{const f=page.locator('#inspect').getByLabel(label,{exact:true});await f.fill(value);await f.press('Tab')};
 await row('D01').click();await field('Station (m)','1.25');await valid();const edited=await source();assert.match(edited,/wallPlane\(bay,1.25,0\)/);
 await row('finishedBay').click();assert.match(await page.locator('#inspect').innerText(),/D01/);
 await row('D01').click();await field('Station (m)','3');await page.getByRole('status').filter({hasText:/overlap/i}).waitFor();assert.equal(await source(),edited);
 await row('W02').click();assert.equal(await page.getByLabel('Station (m)',{exact:true}).inputValue(),'bay.length-1');
 await row('sharedWallType').click();await field('Thickness (m)','0.25');await valid();
 for(const name of ['bay','returnWall']){await row(name).click();assert.match(await page.locator('#inspector-properties').innerText(),/0.25/)}
 await click('Undo');await valid();await click('Undo');await valid();assert.equal(await source(),before);
 console.log('Demo openings, computed station, overlap rejection and shared type passed')
}finally{await browser.close()}
