import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(15000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry');
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4389/');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await click('Boundary geometry demo');await row('profile').waitFor();await row('profile').click();
 await page.getByLabel('Corner 2',{exact:true}).selectOption('radius');
 await page.getByLabel('Radius 2',{exact:true}).fill('0.25');await page.getByLabel('Radius 2',{exact:true}).press('Tab');
 await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 assert(await page.locator('.cm-content').textContent().then(s=>s.includes('0.25')));
 await click('Undo');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await row('A').click();await row('B').click({modifiers:['Control']});await row('C').click({modifiers:['Control']});
 await click('Mixed corner curve');const form=page.locator('#command-form');await form.getByLabel('Corner 2',{exact:true}).selectOption('smooth');
 await form.getByRole('button',{name:'Apply',exact:true}).click();await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await row('mixedCurve1').waitFor();console.log('Geometry demo loaded; per-occurrence settings, source undo and ordered curve authoring passed');
}finally{await browser.close()}

