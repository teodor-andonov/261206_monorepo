import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form'),inspect=page.locator('#inspect');
const field=async(label,value)=>{const input=form.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
const create=async(name,nums={},refs={})=>{await click(name);for(const [k,v] of Object.entries(nums))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 await create('Point',{X:1,Y:2,Z:0});await create('Point',{X:4,Y:6,Z:0});await create('Line through points',{}, {Start:'point1',End:'point2'});await create('Line through points',{}, {Start:'point2',End:'point1'});
 await create('Line to vector',{}, {Line:'line1'});await row('point1').click();await create('Move',{}, {Vector:'lineToVector1'});
 await row('move1').click();await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:'0',exact:true}).click();assert.match(await inspect.textContent(),/x\s*4/);assert.match(await inspect.textContent(),/y\s*6/);
 const before=await source();assert.match(before,/lineToVector\(line1\)/);assert.match(before,/move\(\[point1\], lineToVector1\)/);
 await row('lineToVector1').click();await inspect.getByLabel('Line',{exact:true}).selectOption('line2');await valid();
 await row('move1').click();await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:'0',exact:true}).click();assert.match(await inspect.textContent(),/x\s*-2/);assert.match(await inspect.textContent(),/y\s*-2/);
 await click('Undo');await valid();assert.match(await source(),/lineToVector\(line1\)/);
 console.log('Blank line displacement, reverse direction, exact moved member and Undo passed');
}finally{await browser.close()}
