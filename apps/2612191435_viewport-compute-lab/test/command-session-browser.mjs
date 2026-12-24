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
const list=()=>form.locator('code').allTextContents();
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 for(const [X,Y,Z] of [[0,0,0],[4,0,0],[0,0,2],[4,0,2],[0,1,4],[4,1,4]])await create('Point',{X,Y,Z});
 for(const [Start,End] of [['point1','point2'],['point3','point4'],['point5','point6']])await create('Line through points',{}, {Start,End});
 const before=await source();await row('line3').click();await row('line1').click({modifiers:['Control']});await row('line2').click({modifiers:['Control']});
 await click('Loft through ordered sections');assert.deepEqual(await list(),['line3','line1','line2']);
 await click('Move Ordered sections 3 up');assert.deepEqual(await list(),['line3','line2','line1']);await click('Remove Ordered sections 3');
 await click('Pick Ordered sections');await row('line1').click();assert.deepEqual(await list(),['line3','line2','line1']);await click('Undo last pick');assert.deepEqual(await list(),['line3','line2']);
 await row('line1').click();await page.keyboard.press('Escape');assert.deepEqual(await list(),['line3','line2']);assert(await form.isVisible());
 await click('Pick Ordered sections');await page.getByRole('tab',{name:'Graph',exact:true}).click();await click('Graph output line1');assert.deepEqual(await list(),['line3','line2','line1']);await click('Done picking');await page.getByRole('tab',{name:'Script',exact:true}).click();
 await field('V stations (empty = uniform)','[0,0.8,0.2]');await page.getByRole('status').filter({hasText:'Stations must'}).waitFor();assert(await form.getByRole('button',{name:'Apply',exact:true}).isDisabled());
 await field('V stations (empty = uniform)','[0,0.4,1]');await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();assert.equal(await source(),before);
 await apply();assert.match(await source(),/multiSectionLoft\(\[line3, line2, line1\], \[0,0.4,1\]\)/);await click('Undo');await valid();assert.equal(await source(),before);
 await create('Vector',{X:2,Y:0,Z:0});await row('line1').click();await row('vector1').click({modifiers:['Control']});await click('Move');assert(await form.getByLabel('Objects line1',{exact:true}).isChecked());assert(!await form.getByLabel('Objects vector1',{exact:true}).isChecked());assert.equal(await form.getByLabel('Vector',{exact:true}).inputValue(),'vector1');await apply();
 await row('move1').click();await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:'0',exact:true}).click();await click('Line to vector');assert.equal(await form.getByLabel('Line',{exact:true}).inputValue(),'move1[0]');await apply();assert.match(await source(),/lineToVector\(move1\[0\]\)/);
 console.log('Ordered preselection/reorder/remove, viewport/Explorer/Graph list picking, Esc restoration, invalid preview, exact generated ref + Undo passed');
}finally{await browser.close()}
