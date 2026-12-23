import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole(['Script','Graph'].includes(n)?'tab':'button',{name:n,exact:true}).click();
const select=n=>page.getByRole('option',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const child=async n=>{await click('Choose child');await page.locator('.child-options').getByRole('button',{name:n,exact:true}).click()};
const scope=()=>page.locator('#edit-scope').innerText();
const depth=()=>page.getByLabel('Depth override (mm)',{exact:true});
const field=async(label,val)=>{const f=page.getByLabel(label,{exact:true});await f.fill(val);await f.press('Tab');await valid()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 await select('nestedPanels collection');await child('Module A');await child('middle/right');
 assert.match(await scope(),/No writable member-local override/);
 const aliases=page.getByLabel('Shared geometry addresses',{exact:true});const opts=await aliases.locator('option').allTextContents();const owner=opts.find(x=>x.startsWith('memberAt(panels'));
 assert(owner,'direct panel address should be available');await aliases.selectOption({label:owner});
 assert.match(await scope(),/Owner: panels = makePanels/);assert.match(await scope(),/Member-local override/);
 await field('Depth override (mm)','350');assert.equal(await depth().inputValue(),'350');
 await select('panels collection');await child('left/middle');assert.equal(await depth().inputValue(),'200');
 await click('Undo');await valid();await select('panels collection');await child('middle/right');assert.equal(await depth().inputValue(),'200');
 await click('Inputs: panels = makePanels()');assert.match(await scope(),/Shared call or data inputs/);
 await field('Default depth (mm)','275');await child('left/middle');assert.notEqual(await depth().inputValue(),'200');
 await select('panels collection');await child('middle/right');assert.notEqual(await depth().inputValue(),'200');await click('Undo');await valid();
 await select('panels collection');await child('middle/right');await click('Edit');const pinned=await page.locator('#focus-target').innerText();
 await select('A point');assert.match(await scope(),/Editing input for/);assert.equal(await page.locator('#focus-target').innerText(),pinned);
 await field('X','-3');assert.equal(await page.locator('#focus-target').innerText(),pinned);await click('Undo');await valid();await click('Exit Edit (Esc)');
 // Keep arbitrary TS valid and inspect the precise expression instead of claiming complete links.
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+End');await page.keyboard.insertText('\nexport const conditional = line(true ? A : B, B);\n');await click('Run');await valid();
 await select('conditional curve');assert.match(await scope(),/Partial dependencies/);
 await click('Open Start expression in Script');assert.equal(await page.evaluate(()=>window.getSelection()?.toString()),'true ? A : B');
 await click('Edit');assert.match(await page.locator('#focus-info').innerText(),/untraced, not independent/);await click('Exit Edit (Esc)');
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('');
 assert(await page.locator('[data-node=conditional] .graph-partial').count());const start=page.getByRole('button',{name:'conditional input Start',exact:true});assert.match(await start.innerText(),/expression/);await start.click();
 assert.equal(await page.evaluate(()=>window.getSelection()?.toString()),'true ? A : B');
 assert.deepEqual(errors,[]);console.log('Exact output, explicit override, shared controls and Undo, pinned Edit, partial conditional and precise Script navigation passed');
}finally{await browser.close()}

