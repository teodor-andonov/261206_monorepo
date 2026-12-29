import {readFileSync,mkdtempSync,writeFileSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sourceHistory} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole(['Script','Graph'].includes(n)?'tab':'button',{name:n,exact:true}).click();
const select=n=>page.getByRole('option',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const child=async n=>{await chooseOutput(page,n)};
const scope=()=>page.locator('#edit-scope').innerText();
const depth=()=>page.getByLabel('Depth override (mm)',{exact:true});
const field=async(label,val)=>{const f=page.getByLabel(label,{exact:true});await f.fill(val);await f.press('Tab');await valid()};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
 const key='F/b6/b7/d0/d1',before=await source(),row=n=>page.locator('[data-name='+JSON.stringify(n)+'] .entry');
 const panel=async(name,id=key)=>{await row(name).click();await child(id);await child('panel')};
 const apply=async()=>{await page.locator('#command-form').getByText('Apply',{exact:true}).click();await valid()};
 await panel('assembly');assert.equal(await depth().inputValue(),'150');
 await depth().fill('160');await depth().press('Tab');await apply();
 const after=await source();assert.equal(after,before.replace('"'+key+'":150','"'+key+'":160'));
 assert.match(await page.locator('.output-address').innerText(),/assembly/);
 await panel('glazedOnly');assert.equal(await depth().inputValue(),'160');
 const dir=mkdtempSync(join(tmpdir(),'vcl-depth-'));
 try{
  cpSync('portable-project',dir,{recursive:true});writeFileSync(join(dir,'project.ts'),after);
  const edited=await import(pathToFileURL(join(dir,'project.ts')).href),base=await import('../portable-project/project.ts');
  const rows=m=>m.facadeSchedule.properties.rows;
  assert.deepEqual(rows(edited),rows(base).map(r=>r.key===key+' / panel'?{...r,depthMm:160}:r))
 }finally{rmSync(dir,{recursive:true,force:true})}
 const neighbour='F/b5/b6/d0/d1';await panel('assembly',neighbour);const original=await depth().inputValue();
 await row('facadeAttractor').click();await field('X','14');await panel('assembly',neighbour);assert.notEqual(await depth().inputValue(),original);
 await panel('glazedOnly');assert.equal(await depth().inputValue(),'160');await click('Reset to field');await apply();
 assert.notEqual(await depth().inputValue(),'160');await sourceHistory(page);assert.equal(await depth().inputValue(),'160');
 await row('bays').click();await click('Remove row b7');await click('Apply table');await valid();await row('modules').click();
 assert((await page.locator('#inspector-properties').innerText()).includes(key));await sourceHistory(page);
 await panel('assembly');assert.equal(await depth().inputValue(),'160');
 await sourceHistory(page);await sourceHistory(page);assert.equal(await source(),before);
 console.log('Keyed depth, alias, schedule in Node, field, reset and orphan passed');
 await select('nestedPanels collection');await child('Module A');await child('middle/right');
 assert.match(await scope(),/No writable member-local override/);
 const aliases=page.getByLabel('Shared geometry addresses',{exact:true});const opts=await aliases.locator('option').allTextContents();const owner=opts.find(x=>x.startsWith('memberAt(panels'));
 assert(owner,'direct panel address should be available');await aliases.selectOption({label:owner});
 assert.match(await scope(),/Binding: panels = makePanels/);assert.match(await scope(),/Member-local override/);
 await field('Depth override (mm)','350');assert.equal(await depth().inputValue(),'350');
 await select('panels collection');await child('left/middle');assert.equal(await depth().inputValue(),'200');
 await sourceHistory(page);await select('panels collection');await child('middle/right');assert.equal(await depth().inputValue(),'200');
 await click('Inspect panels');assert.match(await scope(),/Shared call or data inputs/);
 await field('Default depth (mm)','275');await child('left/middle');assert.notEqual(await depth().inputValue(),'200');
 await select('panels collection');await child('middle/right');assert.notEqual(await depth().inputValue(),'200');await sourceHistory(page);
 // Keep arbitrary TS valid and inspect the precise expression instead of claiming complete links.
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+End');await page.keyboard.insertText('\nexport const conditional = line(true ? A : B, B);\n');await click('Run');await valid();
 await select('conditional curve');assert.match(await scope(),/Partial dependencies/);
 await click('Open Start expression in Script');assert.equal(await page.evaluate(()=>window.getSelection()?.toString()),'true ? A : B');
 await click('Graph');await page.getByLabel('Graph scope',{exact:true}).selectOption('');
 assert(await page.locator('[data-node=conditional] .graph-partial').count());const start=page.getByRole('button',{name:'conditional input Start',exact:true});assert.match(await start.innerText(),/expression/);await start.click();
 assert.equal(await page.evaluate(()=>window.getSelection()?.toString()),'true ? A : B');
 assert.deepEqual(errors,[]);console.log('Exact output, explicit override, shared controls and Undo, partial conditional and precise Script navigation passed');
}finally{await browser.close()}
