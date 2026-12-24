import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=async()=>{try{await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor()}catch(e){console.log(await page.getByRole('status').innerText());throw e}};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form'),inspect=page.locator('#inspect');
const field=async(label,value,host=form)=>{const input=host.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
const create=async(name,nums={},refs={})=>{await click(name);for(const [k,v] of Object.entries(nums))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await apply()};
const child=async n=>{await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:n,exact:true}).click()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 for(const [X,Y,Z] of [[0,0,0],[4,0,0],[0,0,2],[2,1,2],[4,0,2],[0,1,4],[4,1,4]])await create('Point',{X,Y,Z});
 await create('Line through points',{}, {Start:'point1',End:'point2'});
 await create('Quadratic rail (3 control points)',{}, {Start:'point3',Control:'point4',End:'point5'});
 await create('Line through points',{}, {Start:'point6',End:'point7'});
 await row('line1').click();await row('rail1').click({modifiers:['Control']});await row('line2').click({modifiers:['Control']});
 await create('Loft through ordered sections',{'V stations (empty = uniform)':'[0,0.3,1]'});
 assert.match(await source(),/multiSectionLoft\(\[line1, rail1, line2\], \[0,0.3,1\]\)/);
 await create('Evaluate surface UV',{U:.5,V:.3},{Surface:'multiSectionLoft1'});
 await row('evaluateSurfaceAt1').click();await child('point');assert.equal(await inspect.locator('.output-address').innerText(),'evaluateSurfaceAt1.point');assert.match(await inspect.textContent(),/y\s*0.5/);
 await click('Zoom');await page.waitForTimeout(200);await click('Line from vector');const box=await page.locator('#viewport canvas').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
 assert.equal(await form.getByLabel('Origin',{exact:true}).inputValue(),'evaluateSurfaceAt1.point');await form.getByLabel('Direction',{exact:true}).selectOption('evaluateSurfaceAt1.normal');await apply();
 const before=await source();assert.match(before,/vectorLine\(evaluateSurfaceAt1.point, evaluateSurfaceAt1.normal,/);
 await row('point4').click();await field('Y',2,inspect);await valid();await row('evaluateSurfaceAt1').click();await child('point');assert.match(await inspect.textContent(),/y\s*1/);
 await click('Undo');await valid();assert.equal(await source(),before);
 console.log('Blank ordered multisection loft/stations, real UV point pick, normal line, controlling edit and Undo passed');
}finally{await browser.close()}
