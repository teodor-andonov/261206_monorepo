import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await browser.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
const click=name=>p.getByRole('button',{name,exact:true}).click();
const valid=()=>p.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const pending=p.waitForEvent('download');await click('Download file');return readFileSync(await (await pending).path(),'utf8')};
try{
 await p.goto(process.argv[2]||'http://127.0.0.1:4384/');await valid();const original=await source();
 await click('Scan');await p.getByLabel('Graph scope').selectOption('02 Curves and collections');
 assert.match(await p.locator('#dep-level').innerText(),/Level 0/);
 const a=p.locator('[data-definition=A]');assert(await a.evaluate(e=>e.classList.contains('dep-active')));
 assert(await p.locator('.dep-edges path').count()>3);
 await click('Next level');assert.match(await p.locator('#dep-level').innerText(),/Level 1/);
 await p.keyboard.press('ArrowRight');assert.match(await p.locator('#dep-level').innerText(),/Level 2/);
 await click('One level');assert(await a.evaluate(e=>e.classList.contains('dep-active')));await p.locator('[data-definition=skin] button.entry').click();assert.equal(await p.locator('#inspect h2').innerText(),'skin');await p.screenshot({path:join(tmpdir(),'dependency-scan.png')});
 await click('Exit');assert.equal(await source(),original);await click('Graph');await p.getByLabel('Graph scope').selectOption('01 Points and lines');await p.locator('[data-definition=sharedLine] button.entry').click();await p.locator('#inspect').getByLabel('End',{exact:true}).selectOption('P4');await valid();assert.equal(await p.locator('[data-definition=sharedLine]').getAttribute('data-inputs'),'P1,P4');await click('Undo');await valid();assert.equal(await source(),original);

 await click('Graph');await p.getByLabel('Graph scope').selectOption('');await p.locator('[data-definition=assembly] button.entry').click();
 const child=async(name)=>{await p.locator('#inspect').getByRole('button',{name:'Choose child',exact:true}).click();await p.locator('#inspect .child-options').getByRole('button',{name,exact:true}).click()};
 await child('F/b0/b1/d0/d1');await child('panel');await click('Isolate');await click('Zoom');await p.waitForTimeout(250);
 const cb=await p.locator('#viewport canvas').boundingBox();await p.mouse.click(cb.x+cb.width/2,cb.y+cb.height/2);assert.equal(await p.locator('#inspect h2').innerText(),'panel');
 await click('Trace');assert.match(await p.locator('#dependency-bar').innerText(),/Local cell F\/b0\/b1\/d0\/d1/);
 assert.equal(await p.locator('[data-definition=b8]').count(),0);
 assert.equal(await p.locator('[data-definition=modules]').getAttribute('data-trace-kind'),'local');
 const max=Number(await p.getByLabel('Dependency distance').getAttribute('max'));
 for(let i=1;i<max;i++)await click('More levels');
 assert(await p.locator('[data-definition=facadeAttractor]').count());assert(await p.locator('[data-definition=b0]').count());
 await p.locator('[data-definition=facadeAttractor] button.entry').click();assert.equal(await p.locator('#inspect h2').innerText(),'facadeAttractor');assert.match(await p.locator('.dep-target').innerText(),/panel/);
 await p.screenshot({path:join(tmpdir(),'dependency-trace.png')});

 const liveDrag=async (name,doCancel=false)=>{
  const control=p.locator('#dependency-bar').getByRole('button',{name:name+': Move point',exact:true});
  await control.click();await click('Zoom');await p.waitForTimeout(250);
  const base=await source();let live=false;let liveMs=0;
  for(const offset of [24,36,48,58]){
   const b=await p.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
   const began=performance.now();await p.mouse.move(cx+offset,cy);await p.mouse.down();await p.mouse.move(cx+offset+45,cy,{steps:8});
   try{await p.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:3000});live=true;liveMs=performance.now()-began}catch{}
   if(live&&doCancel)await p.keyboard.press('Escape');
   await p.mouse.up();
   if(live){if(doCancel){assert.equal(await source(),base)}else{await valid();assert.notEqual(await source(),base);await click('Undo');await valid();assert.equal(await source(),base)}break}
   await control.click();await click('Zoom');await p.waitForTimeout(100);
  }
  assert(live,'Expected live geometry preview before pointer release');return Math.round(liveMs);
 };
 await click('Edit controls');assert(await p.locator('#dependency-bar').getByRole('button',{name:'facadeAttractor: Move point',exact:true}).count());
 await liveDrag('facadeAttractor',true);const liveSmall=await liveDrag('facadeAttractor');
 console.log('12-bay preview latency (ms, includes pointer steps):',liveSmall);
 await click('Done editing');

 await click('Consumers');assert(await p.locator('[data-definition=facadeSchedule]').count());assert(await p.locator('[data-definition=measurements]').count());
 await click('Exit');assert.equal(await source(),original);


 const began=performance.now();await p.getByLabel('Load example').selectOption('stress');await valid();await p.locator('[data-definition=stressPanels]').waitFor();
 await p.waitForTimeout(500);
 const metrics=()=>p.locator('#viewport').evaluate(e=>({primitives:+e.dataset.primitives,batches:+e.dataset.batches,drawCalls:+e.dataset.drawCalls,submitMs:+e.dataset.frameSubmitMs,drawBuildMs:+e.dataset.drawBuildMs,renderMs:+document.querySelector('#app').dataset.renderMs,rows:document.querySelectorAll('#entry-list .explorer-row').length}));
 const normal=await metrics();assert.equal(normal.rows,17);assert.equal(normal.primitives,36000);assert(normal.drawCalls<2000);
 console.log('Stress open wall ms:',Math.round(performance.now()-began),'normal:',JSON.stringify(normal));
 // Pick an actual panel in the combined color batches, not a mock table entry.
 await p.screenshot({path:join(tmpdir(),'dependency-stress-normal.png')});const bb=await p.locator('#viewport canvas').boundingBox();let selected=false;
 for(const [dx,dy] of [[0,0],[8,0],[-8,0],[16,0],[-16,0],[25,10],[20,-15],[0,50],[0,-50],[60,0],[-60,0]]){await p.mouse.click(bb.x+bb.width/2+dx,bb.y+bb.height/2+dy);const h=p.locator('#inspect h2');if(await h.count()&&(await h.innerText()).startsWith('F/')){selected=true;break}}
 assert(selected,'Expected picking an actual generated panel in the 6,000-panel mesh');
 await click('Trace');assert.match(await p.locator('#dependency-bar').innerText(),/Local cell F\//);
 const maxStress=Number(await p.getByLabel('Dependency distance').getAttribute('max'));const traceStart=performance.now();for(let n=1;n<maxStress;n++)await click('More levels');
 const focused=await metrics();assert(focused.primitives<1000);assert(focused.rows<=17);
 console.log('Stress trace step wall ms:',Math.round((performance.now()-traceStart)/Math.max(1,maxStress-1)),'focused:',JSON.stringify(focused));
 await click('Edit controls');const editMetrics=await metrics();assert(editMetrics.primitives<1000);const liveBig=await liveDrag('attractor');console.log('Stress live preview latency (ms, includes pointer steps):',liveBig,'edit:',JSON.stringify(editMetrics));
 await click('Done editing');await click('Exit');await click('Scan');await p.getByLabel('Graph scope').selectOption('Stress study');const scanStart=performance.now();await click('Next level');await p.waitForTimeout(100);console.log('Stress scan wall ms:',Math.round(performance.now()-scanStart),'scan:',JSON.stringify(await metrics()));
 await click('Exit');await p.screenshot({path:join(tmpdir(),'dependency-stress.png')});

 assert.deepEqual(errors,[]);
 console.log('Dependency scan, trace, live edit and scale browser checks passed');
}finally{await browser.close()}
