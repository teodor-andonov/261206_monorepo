import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {synthetic,refreshed} from './rhino-fixture.mjs';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(25000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error('Page error:',e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.__rhinoFolder??'rhino-test',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),status=pattern=>page.getByRole('status').filter({hasText:pattern}).waitFor();
const fixture=synthetic();
async function pickFile(label,bytes){const pending=page.waitForEvent('filechooser');await click(label);await(await pending).setFiles({name:'fixture.3dm',mimeType:'application/octet-stream',buffer:Buffer.from(bytes)})}
const dir=mkdtempSync(join(tmpdir(),'rhino-portable-'));
try{
 await page.goto(process.argv[2]??'http://127.0.0.1:4383/');await status(/Valid executable/);
 await click('New project');await status(/New executable/);
 await pickFile('Reference 3DM',fixture.bytes);await status(/Referenced 5 Rhino objects/);
 await page.locator('[data-name="rhinoReference1"] .entry').click();
 const inspect=page.locator('#inspect');assert.match(await inspect.textContent(),/Millimeters/);
 await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:fixture.point,exact:true}).click();
 assert.match(await inspect.textContent(),/Fixture point/);assert.match(await inspect.textContent(),/Synthetic layer/);assert.match(await inspect.textContent(),/Fixture point/);
 await click('Zoom');const canvas=await page.locator('#viewport canvas').boundingBox();await page.mouse.click(canvas.x+canvas.width/2,canvas.y+canvas.height/2);assert.match(await inspect.textContent(),/Fixture point/);
 await page.evaluate(()=>window.__rhinoFolder='rhino-export');await click('Export project');await status(/Exported runnable/);
 const files=await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle('rhino-export'),result={};for await(const item of folder.values()){if(item.kind==='file')result[item.name]=await(await item.getFile()).text();else if(item.name==='assets'){for await(const f of item.values())result['assets/'+f.name]=Array.from(new Uint8Array(await(await f.getFile()).arrayBuffer()))}}return result});
 mkdirSync(join(dir,'assets'));mkdirSync(join(dir,'node_modules'));symlinkSync(fileURLToPath(new URL('../../../node_modules/rhino3dm/',import.meta.url)),join(dir,'node_modules','rhino3dm'),'junction');
 for(const [name,value] of Object.entries(files))writeFileSync(join(dir,name),typeof value==='string'?value:Buffer.from(value));
 assert.deepEqual(Buffer.from(files['assets/fixture.3dm']),Buffer.from(fixture.bytes));const run=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(run.status,0,run.stderr);assert.equal(JSON.parse(run.stdout).rhinoReference1.members.length,5);
 await click('Open project');await status(/Opened project folder/);await page.locator('[data-name="rhinoReference1"] .entry').click();
 await pickFile('Refresh 3DM',refreshed(fixture));await status(/Refreshed Rhino copy/);await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:fixture.poly,exact:true}).click();assert.match(await inspect.textContent(),/Missing GUID/);
 console.log('Browser reference and GUID refresh, viewport pick, portable Node reopen passed.');
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}



