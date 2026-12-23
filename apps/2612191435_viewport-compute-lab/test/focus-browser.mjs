
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const option=n=>page.getByRole('option',{name:n,exact:true});
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const metrics=()=>page.locator('#viewport').evaluate(e=>JSON.parse(e.dataset.focusMarks));
const role=(name)=>page.locator('[data-name="'+name+'"]').getAttribute('data-focus-role');
const child=async name=>{await click('Choose child');await page.locator('.child-options').getByRole('button',{name,exact:true}).click()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const baseline=await source();const normal=await metrics();
 await option('assembly collection').click();await click('Zoom');await click('Focus');
 assert.equal(await page.locator('#focus-target').innerText(),'Focus: assembly');
 assert.equal(await role('assembly'),'target');assert.equal(await role('guideSurface'),'derived');assert.equal(await role('lowRail'),'handles');assert.equal(await role('facadeAttractor'),'handles');assert.equal(await role('facadeDepth'),'inputs');
 for(const name of ['modules','framingParts','pickedFins','ruleFins','cap','facadeGrid','lowA','bays','divisions'])assert(await role(name),name);
 assert.equal(await role('copiedModule'),null);
 assert(await page.locator('#entry-list .portable-member').count()===0);
 const focused=await metrics();assert(focused.target>0&&focused.context>0&&focused.handles>0&&focused.derived>0);
 assert.equal(await source(),baseline);
 await page.screenshot({path:join(tmpdir(),'bobi143-focus.png')});
 await option('guideSurface surface').click();assert.equal(await page.locator('#focus-target').innerText(),'Focus: assembly');assert.equal(await page.getByRole('button',{name:'Move point',exact:true}).count(),0);
 await option('facadeAttractor point').click();assert.equal(await page.locator('#focus-target').innerText(),'Focus: assembly');
 await click('Zoom');await click('Move point');await page.waitForTimeout(250);
 const original=await source();let live=false;
 for(const offset of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+offset,cy);await page.mouse.down();await page.mouse.move(cx+offset+45,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2500});live=true;const m=await metrics();assert(m.target>0);assert.equal(await page.locator('#focus-target').innerText(),'Focus: assembly');await page.screenshot({path:join(tmpdir(),'bobi143-focus-edit.png')})}catch(e){if(live)throw e}
  await page.mouse.up();if(live)break;
  await option('facadeAttractor point').click();await click('Zoom');await click('Move point');await page.waitForTimeout(150)
 }
 assert(live,'expected real handle drag preview');
 await valid();assert.notEqual(await source(),original);assert.equal(await page.locator('#focus-target').innerText(),'Focus: assembly');await click('Undo');await valid();assert.equal(await source(),baseline);
 await option('lowRail curve').click();await click('Focus selected');assert.equal(await page.locator('#focus-target').innerText(),'Focus: lowRail');assert.equal(await role('guideSurface'),null);
 await click('Exit focus');assert.deepEqual(await metrics(),normal);assert.equal(await source(),baseline);
 // The selected individual still has an exact address; the focus plan is call-level, not falsely member-specific.
 await option('assembly collection').click();await child('F/b6/b7/d0/d1');await child('panel');await click('Focus');
 assert((await page.locator('#focus-target').innerText()).includes('F/b6/b7/d0/d1'));assert((await page.locator('#focus-info').innerText()).includes('Call-level dependencies'));
 assert((await metrics()).target<focused.target);await click('Exit focus');assert.equal(await source(),baseline);
 // Partial arbitrary TS remains inspectable, not exact; a hidden 6,000-point output reveals one picked item, not 6,000 rows.
 const code=baseline+'\nexport const many=Array.from({length:6000},(_,i)=>point(i%100,0,Math.floor(i/100)));\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(code);await click('Run');await valid();await option('many array').click();await click('Choose child');await page.getByLabel('Filter children',{exact:true}).fill('5999');await page.locator('.child-options').getByRole('button',{name:'5999',exact:true}).click();
 await click('Focus');assert.equal(await page.locator('#focus-bar').getAttribute('data-partial'),'true');assert.equal((await metrics()).target,1);assert.equal(await page.locator('#entry-list .portable-member').count(),0);await click('Exit focus');assert.equal(await source(),code);
 assert.deepEqual(errors,[]);console.log('Focus upstream highlights, physical live edit, Undo, nested selection, partial 6000-point output and restore passed',focused)
}finally{await browser.close()}
