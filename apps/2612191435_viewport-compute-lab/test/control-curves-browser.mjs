import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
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
 await row('point2').click();await click('Zoom');await click('Move point');await page.waitForTimeout(250);
 let live=false;const beforeEditor=await page.locator('.cm-content').textContent();
 for(const dx of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+45,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2500});live=true;assert.equal(await page.locator('.cm-content').textContent(),beforeEditor)}catch(e){if(live)throw e}
  await page.mouse.up();
  if(live)break;
  await row('point2').click();await click('Zoom');await click('Move point');await page.waitForTimeout(150)
 }
 assert(live,'control-point handle should give a live preview');await valid();assert.notEqual(await source(),before);await click('Undo');await valid();assert.equal(await source(),before);
 await create('Bounded plane',{}, {Origin:'point1'});await create('Arc on plane',{'Radius':1,'Sweep angle (degrees)':90},{Plane:'plane1'});await create('Circle on plane',{'Radius':2},{Plane:'plane1'});await create('Reverse curve',{}, {Curve:'arc1'});
 await row('reverseCurve1').click();assert.match(await source(),/reverseCurve\(arc1\)/);
 console.log('Blank quadratic/cubic/fit curve creation, live shared control edit + one Undo, analytic arc/circle/reverse passed');
}finally{await browser.close()}
