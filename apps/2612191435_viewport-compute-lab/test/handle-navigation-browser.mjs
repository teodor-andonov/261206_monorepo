import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=async()=>{try{await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor()}catch(e){console.log('Status',await page.getByRole('status').innerText());throw e}};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form');
const field=async(label,value)=>{const input=form.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
const create=async(name,nums={},refs={})=>{await click(name);for(const [k,v] of Object.entries(nums))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();console.log('Created',name)};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 await create('Point',{X:0,Y:0,Z:0});await create('Point',{X:1,Y:2,Z:0});await create('Point',{X:2,Y:0,Z:0});await create('Point',{X:3,Y:1,Z:0});
 await create('Quadratic rail (3 control points)',{}, {Start:'point1',Control:'point2',End:'point3'});
 await create('Cubic Bézier (4 control points)',{}, {Start:'point1','Control 1':'point2','Control 2':'point3',End:'point4'});
 await row('point1').click();for(const n of ['point2','point3','point4'])await row(n).click({modifiers:['Control']});
 await create('Cubic spline through points');const before=await source();assert.match(before,/interpolateSpline\(\[point1, point2, point3, point4\]\)/);
 // Actual live drag of a point used by all three curves, with one source transaction.
 await row('point2').click();await click('Zoom');await row('interpolateSpline1').click();await click('Move fit point 2');await page.waitForTimeout(250);
 let live=false;const beforeEditor=await page.locator('.cm-content').textContent();
 for(const dx of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+45,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2500});live=true;assert(await page.locator('.handle-readout').isVisible());assert.match(await page.locator('.handle-readout').innerText(),/Move fit point 2.*m/);await page.screenshot({path:join(tmpdir(),'bobi-208-live.png')});assert.equal(await page.locator('.cm-content').textContent(),beforeEditor)}catch(e){if(live)throw e}
  await page.mouse.up();
  if(live)break;
  await row('point2').click();await click('Zoom');await row('interpolateSpline1').click();await click('Move fit point 2');await page.waitForTimeout(150)
 }
 assert(live,'control-point handle should give a live preview');await valid();assert.notEqual(await source(),before);await click('Undo');await valid();assert.equal(await source(),before);
 await create('Bounded plane',{}, {Origin:'point1'});await create('Arc on plane',{'Radius':1,'Sweep angle (degrees)':90},{Plane:'plane1'});await create('Circle on plane',{'Radius':2},{Plane:'plane1'});await create('Reverse curve',{}, {Curve:'arc1'});
 await row('circle1').click();await click('Resize radius');assert(await page.getByRole('button',{name:'Stop resize radius',exact:true}).isVisible());
 await row('plane1').click();assert(await page.getByRole('button',{name:'Resize width',exact:true}).isVisible());
 await create('Vector',{X:1,Y:0,Z:0});await create('Line from vector',{Length:2.5},{Origin:'point1',Direction:'vector1'});
 await row('point3').click();await click('Repeat');assert.equal(await form.getByLabel('Origin',{exact:true}).inputValue(),'point3');assert.equal(await form.getByLabel('Direction',{exact:true}).inputValue(),'');assert.equal(await form.getByLabel('Length',{exact:true}).inputValue(),'2.5');
 const viewport=page.locator('#viewport'),canvas=viewport.locator('canvas');const pose=await viewport.getAttribute('data-camera-position');
 const box=await canvas.boundingBox(),x=box.x+box.width*.72,y=box.y+box.height*.65;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+80,y+30,{steps:10});await page.mouse.up();await page.waitForTimeout(200);assert.notEqual(await viewport.getAttribute('data-camera-position'),pose);const moved=await viewport.getAttribute('data-camera-position');await page.waitForTimeout(300);assert.equal(await viewport.getAttribute('data-camera-position'),moved);
 await page.keyboard.press('Escape');if(await form.isVisible())await page.keyboard.press('Escape');await page.waitForTimeout(200);assert.equal(await viewport.getAttribute('data-camera-position'),pose);
 await row('point3').click();await click('Repeat');await form.getByLabel('Direction',{exact:true}).selectOption('vector1');await form.getByRole('button',{name:'Apply',exact:true}).click();await valid();assert.match(await source(),/vectorLine\(point3, vector1, 2.5\)/);
 await page.screenshot({path:join(tmpdir(),'bobi-208-repeat.png')});
 await row('point2').click();await click('Zoom');await row('interpolateSpline1').click();await click('Move fit point 2');
 const cancelBefore=await source();let cancelled=false;
 for(const dx of [24,36,48,58]){const b=await canvas.boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+35,cy,{steps:6});try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2200});cancelled=true;await page.keyboard.press('Escape')}catch(e){if(cancelled)throw e}await page.mouse.up();if(cancelled)break;await row('point2').click();await click('Zoom');await row('interpolateSpline1').click();await click('Move fit point 2')}
 assert(cancelled);assert.equal(await source(),cancelBefore);assert(!await page.locator('.handle-readout').isVisible());
 await row('point2').click();await click('Zoom');const cameraDir=await viewport.getAttribute('data-camera-direction');await row('point3').click();await click('Zoom');await page.waitForTimeout(150);const d1=cameraDir.split(',').map(Number),d2=(await viewport.getAttribute('data-camera-direction')).split(',').map(Number);assert(d1.every((v,i)=>Math.abs(v-d2[i])<1e-6));const preWheel=await viewport.getAttribute('data-camera-position');const wheelBox=await canvas.boundingBox();await page.mouse.move(wheelBox.x+wheelBox.width*.7,wheelBox.y+wheelBox.height*.6);await page.mouse.wheel(0,-150);await page.waitForTimeout(150);assert.notEqual(await viewport.getAttribute('data-camera-position'),preWheel);
 await row('reverseCurve1').click();assert.match(await source(),/reverseCurve\(arc1\)/);
 console.log('Ordered fit handles, live numeric preview, one Undo, cancel, dimensional handles, repeat scalar defaults and fresh references, draft orbit and camera restoration, angle-preserving frame and wheel zoom passed');
}finally{await browser.close()}
