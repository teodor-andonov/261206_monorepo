import assert from 'node:assert/strict';import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),row=n=>page.locator('[data-name="'+n+'"] .entry'),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const form=page.locator('#command-form'),apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4389/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 for(const coords of [[0,0,0],[2,0,0],[.5,2,0]]){
  await click('Point');for(const [i,label] of ['X','Y','Z'].entries()){const f=form.getByLabel(label,{exact:true});await f.fill(String(coords[i]));await f.press('Tab')}await apply();
 }
 for(const [a,b] of [[1,2],[2,3],[3,1]]){
  await row('point'+a).click();await row('point'+b).click({modifiers:['Control']});await click('Mixed corner curve');await apply()
 }
 await row('mixedCurve1').click();await row('mixedCurve2').click({modifiers:['Control']});await row('mixedCurve3').click({modifiers:['Control']});await click('Patch');await apply();
 await row('discoverPatches1').click();await (await import('./output-tree-helpers.mjs')).chooseOutput(page,'0');assert(await page.getByText('bounded plane',{exact:true}).count()||await page.getByText('planar polygon',{exact:true}).count());
 assert.match(await page.locator('.cm-content').textContent(),/discoverPatches\(\[mixedCurve1, mixedCurve2, mixedCurve3\]/);
 console.log('Blank project: three authored points, three typed mixed curves and triangular patch');
}finally{await browser.close()}

