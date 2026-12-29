import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
 page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>{
  const post=Worker.prototype.postMessage;
  Worker.prototype.postMessage=function(...args){if(window.delayEval)setTimeout(()=>post.apply(this,args),1500);else post.apply(this,args)};
  const write=FileSystemWritableFileStream.prototype.write;
  FileSystemWritableFileStream.prototype.write=async function(...args){if(window.delayWrite){window.writeStarted=true;await new Promise(resolve=>setTimeout(resolve,1500))}return write.apply(this,args)};
  window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('revision-test',{create:true})};
 });
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');
 const status=txt=>page.getByRole('status').filter({hasText:txt}).waitFor();
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const select=name=>page.getByRole('option',{name,exact:true}).click();
 const editor=page.locator('.cm-content');
 const delay=on=>page.evaluate(on=>{window.delayEval=on},on);
 const file=name=>page.locator('#file-select').selectOption(name);
 const type=async text=>{await editor.focus();await page.keyboard.press('Control+Home');await page.keyboard.insertText('// '+text+'\n')};
 const has=async text=>assert.match(await editor.textContent(),new RegExp(text));
 async function run(){await delay(false);await click('Run');await status('Valid executable project')}
 await status('Valid executable project');
 await page.locator('[data-name=movedLoft] .entry').click();await delay(true);
 await click('Insert Move · First curve');await page.locator('#command-form').getByLabel('Vector',{exact:true}).selectOption('east');
 await page.waitForTimeout(200);await type('stale-insert');await page.waitForTimeout(1700);await has('stale-insert');
 assert.equal(await page.locator('#command-form').count(),0);
 const pending=page.waitForEvent('download');await click('Download file');
 const {readFileSync}=await import('node:fs');const text=readFileSync(await(await pending).path(),'utf8');
 assert.match(text,/movedLoft=loft\(movedCurves\[0\],movedCurves\[1\]\)/);assert.doesNotMatch(text,/export const move1/);
 await run();await select('A point');
 for(const name of ['project.ts','commands.ts']){
  await file('project.ts');await delay(true);
  const x=page.getByLabel('X',{exact:true});await x.fill('-4.125');await x.press('Tab');
  await status('Evaluating edit');await file(name);const marker='inspector-'+name;await type(marker);await has(marker);
  await status('newer text retained');await has(marker);
  await run();
 }
 for(const name of ['project.ts','commands.ts']){
  await file('project.ts');await delay(true);await click('Run');await status('Evaluating project');
  await file(name);const marker='run-'+name;await type(marker);
  await status('newer text retained');await has(marker);await run();
 }
 // An interrupted history transaction must neither change the editor nor consume the undo entry.
 await file('project.ts');await delay(true);await click('Undo');await status('Evaluating undo');await type('history-interrupted');
 await status('newer text retained');await has('history-interrupted');await run();
 await click('Undo');await status('Valid executable project');assert.doesNotMatch(await editor.textContent(),/history-interrupted/);
 await click('Redo');await status('Valid executable project');await has('history-interrupted');
 // Preserve app/disk divergence if the user types during a pull or push evaluation.
 await click('Save project');await status('Saved ordinary project files');
 const diskText=()=>page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('revision-test');return (await(await dir.getFileHandle('project.ts')).getFile()).text()});
 await type('before-push');await delay(true);await click('Save project');await status('Checking project folder');
 await page.waitForTimeout(250);await type('during-push');await status('newer text retained');await has('during-push');assert.doesNotMatch(await diskText(),/before-push/);
 await delay(false);await click('Save project');await status('Pushed project files');assert.match(await diskText(),/during-push/);
 // A disk write already in progress saves its immutable snapshot, not newer app text.
 await type('push-snapshot');await page.evaluate(()=>{window.delayWrite=true});await click('Save project');
 await page.waitForFunction(()=>window.writeStarted);await type('after-write-started');
 await status('newer edits remain unsaved');await has('after-write-started');
 assert.match(await diskText(),/push-snapshot/);assert.doesNotMatch(await diskText(),/after-write-started/);
 await page.evaluate(()=>{window.delayWrite=false});await click('Save project');await status('Pushed project files');assert.match(await diskText(),/after-write-started/);
 await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('revision-test');const handle=await dir.getFileHandle('project.ts'),text=await(await handle.getFile()).text(),writer=await handle.createWritable();await writer.write('// disk-only\n'+text);await writer.close()});
 await delay(true);await click('Save project');await status('Checking project folder');await page.waitForTimeout(250);await type('during-pull');await status('newer text retained');await has('during-pull');assert.match(await diskText(),/disk-only/);
 await delay(false);await click('Save project');await page.getByRole('dialog').waitFor();await page.getByRole('button',{name:'Cancel',exact:true}).click();await has('during-pull');
 // New/Open must not replace text entered while the requested project evaluates.
 await delay(true);await click('New project');await page.waitForTimeout(250);await type('during-new');await status('newer text retained');await has('during-new');
 await click('Open project');await status('Opening project folder');await page.waitForTimeout(250);await type('during-open');await status('newer text retained');await has('during-open');
 console.log('Source revision race checks passed');
}finally{await browser.close()}

