import {chooseOutput,outputRow} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=async()=>{try{await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor()}catch(e){console.log(await page.getByRole('status').innerText());throw e}};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form'),inspect=page.locator('#inspect');
const field=async(label,value,host=form)=>{const input=host.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
const create=async(name,nums={},refs={})=>{await click(name);for(const [k,v] of Object.entries(nums))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await apply()};

try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 await click('Source');
 await page.evaluate(()=>{window.clicks=[];document.addEventListener('click',e=>window.clicks.push(e.target.closest('button')?.textContent??e.target.tagName),true)});
 await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 for(const [X,Z] of [[-3,0],[3,0],[-3,4],[3,4]])await create('Point',{X,Y:0,Z});
 for(const [Start,End] of [['point1','point2'],['point3','point4']])await create('Line through points',{}, {Start,End});
 await create('Vector',{X:12,Y:0,Z:0});
 // A second consumer makes point2 shared without changing the two Loft sections.
 await create('Line from vector',{Length:2},{Origin:'point2',Direction:'vector1'});await page.keyboard.press('Escape');
 await click('Move');await row('line1').click();await row('line2').click();await click('Done picking');await row('vector1').click();await apply();
 await chooseOutput(page,'0');await outputRow(page,['1']).click({modifiers:['Control']});
 await click('Loft between curves');
 assert.equal(await form.getByLabel('First curve',{exact:true}).inputValue(),'move1[0]');
 assert.equal(await form.getByLabel('Second curve',{exact:true}).inputValue(),'move1[1]');
 await apply();await click('Show inputs');await row('move1').click();await chooseOutput(page,'0');await click('Show inputs');
 await row('point2').click();assert.match(await inspect.innerText(),/vectorLine1/);await field('X',4,inspect);await valid();await click('Undo');await valid();
 assert.equal(await inspect.getByLabel('X',{exact:true}).inputValue(),'3');
 await page.keyboard.press('Escape');await page.keyboard.press('Escape');
 await row('loft1').click();await click('Pick First curve');await row('line1').click();await apply();
 console.log('Inspector route clicks',await page.evaluate(()=>window.clicks.length));
 await click('Source');await page.locator('#code').waitFor();const changed=await source();
 assert.match(changed,/vectorLine\(point2, vector1, 2\)/);assert.match(changed,/move\(\[line1, line2\], vector1\)/);assert.match(changed,/loft\(line1, move1\[1\]\)/);
 await click('Undo');await valid();const baseline=await source();
 assert.equal(baseline.replace('loft(move1[0], move1[1])','loft(line1, move1[1])'),changed);
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(changed);await click('Run');await valid();
 assert.equal(await source(),changed);await click('Undo');await valid();assert.equal(await source(),baseline);
 await page.getByRole('tab',{name:'Graph',exact:true}).click();
 await click('Graph node line1');await click('Graph output line1');await click('loft1 input First curve');
 await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();
 assert.equal(await source(),baseline);await apply();assert.equal(await source(),changed);
 // Return to the original moved curve through the exact member port.
 await click('Graph node move1');await chooseOutput(page,'0');await click('Graph output move1[0]');
 await click('loft1 input First curve');await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();
 assert.equal(await source(),changed);await apply();assert.equal(await source(),baseline);
 await click('Undo');await valid();assert.equal(await source(),changed);
 await click('Undo');await valid();assert.equal(await source(),baseline);
}finally{await browser.close()}
