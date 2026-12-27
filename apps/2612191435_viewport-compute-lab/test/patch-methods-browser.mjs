import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(45000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));const url=(process.argv[2]||'http://127.0.0.1:4389/')+'?demo=boundary';
const row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
try{
 await page.goto(url);await valid();
 await page.getByLabel('Active representation',{exact:true}).selectOption('patchComparisonView');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Zoom',exact:true}).click();
 await page.waitForTimeout(700);
 await page.locator('#viewport canvas').screenshot({path:process.env.TEMP+'/patch-comparison-final.png'});
 const names=JSON.parse(await page.locator('#viewport').getAttribute('data-pickable-names'));
 for(const name of ['canopyPatches','canopyCoons','canopyBending','pentagonQuadratic','pentagonCoons','pentagonBending'])assert(names.includes(name),name);
 assert(!names.includes('cube'));
 await row('canopyCoons').click();
 const method=page.getByLabel('Spatial method',{exact:true});assert.equal(await method.inputValue(),'coons');
 await method.selectOption('minimum-bending');await valid();assert.equal(await method.inputValue(),'minimum-bending');
 const {chooseOutput}=await import('./output-tree-helpers.mjs');await chooseOutput(page,'0');assert(await page.getByText('thin-plate minimum bending (sampled + boundary correction)',{exact:true}).count());
 await page.getByRole('button',{name:'Undo',exact:true}).click();await valid();await row('canopyCoons').click();assert.equal(await method.inputValue(),'coons');
 assert.deepEqual(errors,[]);
 console.log('Comparison view, six results, source-backed method change and Undo verified');
 const phone=await browser.newPage({viewport:{width:412,height:915},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await phone.goto(url);await phone.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();await phone.getByLabel('Active representation',{exact:true}).selectOption('patchComparisonView');await phone.getByRole('button',{name:'Zoom',exact:true}).click();
 await phone.locator('#viewport canvas').screenshot({path:process.env.TEMP+'/patch-comparison-phone.png'});console.log('Mobile-size comparison view loaded');
}finally{await browser.close()}
