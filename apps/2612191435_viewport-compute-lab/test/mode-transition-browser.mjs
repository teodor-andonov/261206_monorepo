import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const canvas=page.locator('#viewport canvas');
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const before=await source(),row=n=>page.locator('[data-name='+JSON.stringify(n)+'] .entry');
 const address=()=>page.locator('.output-address').innerText(),esc=()=>page.keyboard.press('Escape');

 await row('movedLoft').click();await click('Show inputs');
 assert.match(await page.locator('#viewport-hint').innerText(),/Inputs shown/);
 await click('Follow First curve');assert.equal(await address(),'movedCurves[0]');
 await click('Show inputs');await row('lower').click();await esc();assert.equal(await address(),'movedCurves[0]');
 await esc();assert.equal(await address(),'movedLoft');await esc();assert.equal(await page.locator('.output-address').count(),0);
 assert.equal(await source(),before);assert(await page.locator('#undo').isDisabled());
 await row('P2').click();await click('Zoom');await row('sharedLine').click();
 assert.match(await page.getByRole('button',{name:'Move end',exact:true}).getAttribute('title'),/P2.*brace.*openPath/);
 await click('Move end');await page.waitForTimeout(300);
 const b=await canvas.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
 for(const cancel of [true,false]){
  let live=false;
  for(const dx of [24,36,48,58]){
   await page.mouse.move(x+dx,y);await page.mouse.down();await page.mouse.move(x+dx+32,y,{steps:6});
   try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:5000});live=true}catch{}
   if(live&&cancel)await esc();await page.mouse.up();if(live)break
  }
  assert(live);if(cancel)assert.equal(await source(),before);else await valid()
 }
 const after=await source();assert.notEqual(after,before);assert.deepEqual(after.split('\n').filter((l,i)=>l!==before.split('\n')[i]).map(l=>l.split('=')[0]),['export const P2']);
 await row('assembly').click();await click('Show inputs');await click('Undo');await valid();assert.equal(await source(),before);
 await esc();await row('P2').click();await page.keyboard.press('h');await valid();assert.notEqual(await source(),before);await click('Undo');await valid();assert.equal(await source(),before);
 console.log('Immediate input route, shared P2 drag, cancellation, source-only Undo and Hide passed')
}finally{await browser.close()}
