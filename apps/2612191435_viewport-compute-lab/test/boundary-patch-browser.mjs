import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry');
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4389/');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await click('Boundary geometry demo');await row('shell').waitFor();await row('shell').click();await (await import('./output-tree-helpers.mjs')).chooseOutput(page,'0');
 assert(await page.getByText('planar polygon',{exact:true}).count()>0);
 await row('AB').click();for(const n of ['CD','BC','DA'])await row(n).click({modifiers:['Control']});
 await click('Patch');const form=page.locator('#command-form');
 await form.getByRole('button',{name:'Apply',exact:true}).click();await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await row('discoverPatches1').waitFor();assert((await page.locator('.cm-content').textContent()).includes('discoverPatches([AB, CD, BC, DA]'));
 await click('Undo');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();assert.equal(await row('discoverPatches1').count(),0);
 console.log('Planar and spatial demo loaded, unordered boundary patch authoring and Undo passed');
}finally{await browser.close()}

