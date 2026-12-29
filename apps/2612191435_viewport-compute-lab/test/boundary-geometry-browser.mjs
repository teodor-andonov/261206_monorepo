import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
try{
 await page.goto((process.argv[2]||'http://127.0.0.1:4389/')+'?demo=boundary');await valid();
 await row('profile').click();await click('Zoom');
 const marker=page.locator('.corner-control[data-corner="1"]');assert.equal(await marker.count(),0);await row('profile').dblclick();await marker.waitFor();assert.equal(await marker.getAttribute('data-mode'),'smooth');
assert.equal(await page.locator('[data-name="curveB"]').getAttribute('data-focus-role'),'handles');
 const anchor=await marker.boundingBox();await page.mouse.click(anchor.x-7,anchor.y-7);assert.equal(await page.locator('.output-address').innerText(),'curveB');assert.equal(await page.locator('.corner-control').count(),0);
 await page.keyboard.press('Escape');assert.equal(await page.locator('.output-address').innerText(),'profile');assert.equal(await marker.count(),0);await click('Show inputs');await marker.waitFor();
 await marker.click();await valid();assert.equal(await marker.getAttribute('data-mode'),'radius');const before=await marker.textContent();
 const b=await marker.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+40,b.y+b.height/2,{steps:6});
 await page.getByRole('status').filter({hasText:'Live preview'}).waitFor();await page.mouse.up();await valid();
 assert.notEqual(await marker.textContent(),before);
 await click('Undo');await valid();assert.equal(await marker.textContent(),before);
 await marker.click();await valid();assert.equal(await marker.getAttribute('data-mode'),'sharp');
 await marker.click();await valid();assert.equal(await marker.getAttribute('data-mode'),'smooth');
 await page.screenshot({path:process.env.TEMP+'/boundary-curve-controls.png'});
 console.log('Viewport corners tap cycle, live radius drag and single Undo passed');
}finally{await browser.close()}
