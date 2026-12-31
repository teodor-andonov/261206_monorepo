import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(25000);page.on('dialog',d=>d.accept());
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('catalogue-test',{create:true})}});
const search=page.getByRole('textbox',{name:'Find command'}),cmd=id=>page.locator('[data-command="'+id+'"]'),row=n=>page.locator('[data-name="'+n+'"] .entry');
const status=txt=>page.getByRole('status').filter({hasText:txt}).waitFor();
const click=label=>page.getByRole('button',{name:label,exact:true}).click();
const lookup=async(query,id)=>{await search.fill(query);await cmd(id).waitFor();return cmd(id)};
const run=async(query,id)=>{await (await lookup(query,id)).click();await search.fill('');await search.blur()};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await status('Valid executable project');
 const catalogue=await page.locator('#choices [data-command]').evaluateAll(nodes=>nodes.map(n=>n.dataset.command));
 assert.equal(catalogue.length,new Set(catalogue).size);assert(catalogue.includes('point'));assert(catalogue.includes('action:run'));assert(catalogue.includes('action:sourcePanel'));
 for(const [id,label] of [['commandSearch','Space'],['showInputs','Tab'],['hide','H'],['frame','F'],['repeat','R'],['undo','Ctrl/⌘ Z'],['redo','Ctrl/⌘ ⇧ Z']]){
  assert.equal(await cmd('action:'+id).locator('kbd').innerText(),label);assert(await cmd('action:'+id).locator('[data-command-icon]').count());
 }
 await search.fill('App actions');await page.screenshot({path:join(tmpdir(),'bobi-221-catalogue.png')});await search.fill('');await search.blur();
 // One pane toggle, two invocation surfaces.
 const panelHeight=()=>page.locator('#source-panel').evaluate(e=>e.getBoundingClientRect().height);
 const before=await panelHeight();assert(before>100);await run('source panel','action:sourcePanel');await page.waitForFunction(()=>document.querySelector('#source-panel').getBoundingClientRect().height<2);await click('Source');await page.waitForFunction(()=>document.querySelector('#source-panel').getBoundingClientRect().height>70);
 await row('sharedLine').click();
 assert.match(await page.locator('#choices section').first().innerText(),/Suggested for selection/);
 const pinned=await page.locator('#choices [data-command]').evaluateAll(nodes=>nodes.map(n=>n.dataset.command));
 assert.deepEqual(pinned.sort(),catalogue.sort());
 await run('show inputs','action:showInputs');assert.match(await page.locator('#viewport-hint').innerText(),/Inputs shown/);
 await page.keyboard.press('Escape');await row('P1').click();await page.keyboard.press('f');
 await run('hide selection','action:hide');await status('Valid executable project');assert(!await page.getByRole('checkbox',{name:'Show P1 in view',exact:true}).isChecked());
 await click('Undo');await status('Valid executable project');assert(await page.getByRole('checkbox',{name:'Show P1 in view',exact:true}).isChecked());
 await row('P1').click();await page.keyboard.press('h');await status('Valid executable project');assert(!await page.getByRole('checkbox',{name:'Show P1 in view',exact:true}).isChecked());await click('Undo');await status('Valid executable project');
 // Keyboard selection/confirmation of shipped design descriptor remains intact.
 await page.locator('#viewport canvas').click({position:{x:8,y:8}});await page.keyboard.press('Space');assert(await search.evaluate(e=>e===document.activeElement));await search.fill('Point');await page.keyboard.press('Space');
 assert.equal(await page.locator('#command-form h2').innerText(),'Point');await page.keyboard.press('Enter');await status('Valid executable project');assert(await row('point1').count());
 // Authored descriptors enter exactly the same catalogue and command draft.
 const old=await source(),custom=old+'\nfunction catalogueRecipe(){return point(4,5,6)}\ncommands.push({name:"catalogueRecipe",label:"Catalogue recipe",category:"Geometry",icon:"Ruler",ports:[]});\n';
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(custom);
 await run('evaluate project','action:run');await status('Valid executable project');
 const recipe=await lookup('Catalogue recipe','catalogueRecipe');assert.equal(await recipe.locator('[data-command-icon]').getAttribute('data-command-icon'),'Ruler');await recipe.click();assert.equal(await page.locator('#command-form h2').innerText(),'Catalogue recipe');await click('Apply');await status('Valid executable project');assert(await row('catalogueRecipe1').count());
 await search.fill('');await search.blur();
 // Save via catalogue, publish from same operation registry, verify real output.
 await run('save project','action:save');await status('Saved ordinary project files');await row('catalogueRecipe1').click();
 await (await lookup('publish','action:publish')).click();const dialog=page.getByRole('dialog');await dialog.waitFor();await dialog.getByLabel('Output name').fill('catalogue');await click('Choose destination');await status('Published');
 const output=await page.evaluate(async()=>{const base=await(await navigator.storage.getDirectory()).getDirectoryHandle('catalogue-test'),dir=await base.getDirectoryHandle('exports'),names=[];for await(const f of dir.values())names.push(f.name);return names});assert(output.some(n=>n.endsWith('.json')));
 assert.deepEqual(errors,[]);console.log('Unified actionable catalogue, exact shortcuts, toolbar/palette parity, space search, built-in and authored commands, real folder Save and Publish passed');
}finally{await browser.close()}
