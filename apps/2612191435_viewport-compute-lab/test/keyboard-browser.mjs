
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();const before=await source();
 const split=page.locator('#source-resize');await split.focus();for(let i=0;i<15;i++)await page.keyboard.press('ArrowUp');assert((await page.locator('#source').boundingBox()).height>420);for(let i=0;i<15;i++)await page.keyboard.press('ArrowDown');
 await page.locator('#viewport canvas').click({position:{x:10,y:10}});await page.keyboard.press('Space');await page.getByLabel('Find command',{exact:true}).waitFor();assert(await page.getByLabel('Find command',{exact:true}).evaluate(e=>e===document.activeElement));
 await page.keyboard.type('loft');await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowUp');await page.keyboard.press('Space');assert.equal(await page.locator('#command-form h2').innerText(),'Loft between curves');
 await page.keyboard.press('Space');assert(await page.locator('#command-form').isVisible());
 await page.getByRole('option',{name:'lower curve',exact:true}).click();await page.getByRole('option',{name:'upper curve',exact:true}).click();await page.keyboard.press('Space');await valid();assert.match(await source(),/loft\(lower, upper\)/);
 await click('Undo');await valid();assert.equal(await source(),before);
 await page.locator('#viewport canvas').click({position:{x:10,y:10}});await page.keyboard.press('Space');await page.keyboard.type('point');await page.keyboard.press('Space');const name=page.getByLabel('Object name',{exact:true});await name.focus();await page.keyboard.press('End');await page.keyboard.press('Space');assert((await name.inputValue()).endsWith(' '));await page.keyboard.press('Escape');
 console.log('panel resize, keyboard command search/selection/apply and ordinary property spaces passed');
}finally{await browser.close()}
