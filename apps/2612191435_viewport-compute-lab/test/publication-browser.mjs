import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(30000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.__publishFolder??'publish-test',{create:true})}});
const click=(n)=>page.getByRole('button',{name:n,exact:true}).click(),status=async pattern=>{try{await page.getByRole('status').filter({hasText:pattern}).waitFor()}catch(e){console.log(await page.getByRole('status').innerText());throw e}},row=n=>page.locator('[data-name="'+n+'"] .entry');
const dir=mkdtempSync(join(tmpdir(),'vcl-publication-'));
async function readFolder(name){return page.evaluate(async name=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle(name),result={};async function scan(d,prefix=''){for await(const e of d.values()){if(e.kind==='file')result[prefix+e.name]=Array.from(new Uint8Array(await(await e.getFile()).arrayBuffer()));else await scan(e,prefix+e.name+'/')}}await scan(folder);return result},name)}
try{
 await page.goto(process.argv[2]??'http://127.0.0.1:4383/');await status(/Valid executable/);
 // Add an opaque call, a real alias, and a CSV-special record to the authored source.
 const dl=page.waitForEvent('download');await click('Download file');const source=readFileSync(await(await dl).path(),'utf8')+'\nexport const aliasPoint=P1;\nexport const opaquePoint=point(Math.min(1,2),0,0);\nexport const specialTable={kind:"table",properties:{rows:[{id:"row,1",text:"quote \\" and newline\\nline",zero:0,yes:false}]}};\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(source);await click('Run');await status(/Valid executable/);
 await row('panels').click();await row('movedCurves').click({modifiers:['Control']});await row('P1').click({modifiers:['Control']});await row('opaquePoint').click({modifiers:['Control']});
 await page.evaluate(()=>window.__publishFolder='publication-data');await click('Publish');const dialog=page.getByRole('dialog');await dialog.getByLabel('Output name').fill('study');await dialog.getByRole('checkbox',{name:'specialTable',exact:true}).check();await dialog.getByRole('checkbox',{name:'baySchedule',exact:true}).check();await click('Choose destination');await status(/Published 3 artifact/);
 const artifacts=await readFolder('publication-data'),browserJson=JSON.parse(Buffer.from(artifacts['exports/study.json']).toString());assert(browserJson.objects.some(o=>o.address.binding==='opaquePoint'&&o.partial));assert(browserJson.objects.some(o=>o.address.binding==='P1'&&o.sharedPrimitiveOccurrences.some(a=>a.binding==='aliasPoint')));
 await click('Publish');await dialog.getByLabel('Output name').fill('study');await dialog.getByRole('checkbox',{name:'specialTable',exact:true}).check();await dialog.getByRole('checkbox',{name:'baySchedule',exact:true}).check();await click('Choose destination');await status(/Output already exists/);
 // Export ordinary source and independently publish with Node. No app screenshot or browser required.
 await page.evaluate(()=>window.__publishFolder='publication-source');await click('Export project');await status(/Exported runnable/);
 const files=await readFolder('publication-source');for(const [name,bytes] of Object.entries(files)){const filepath=join(dir,name);mkdirSync(join(filepath,'..'),{recursive:true});writeFileSync(filepath,Buffer.from(bytes))}
 mkdirSync(join(dir,'node_modules'));symlinkSync(fileURLToPath(new URL('../node_modules/typescript/',import.meta.url)),join(dir,'node_modules','typescript'),'junction');
 writeFileSync(join(dir,'request.json'),JSON.stringify({name:'study',occurrences:browserJson.requested,tables:['specialTable','baySchedule'],formats:['json','csv']}));
 const pub=spawnSync(process.execPath,['publish.ts','request.json','exports'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(pub.status,0,pub.stderr);
 for(const [name,bytes] of Object.entries(artifacts)){const actual=readFileSync(join(dir,name));assert.deepEqual(JSON.parse(name.endsWith('.json')?actual.toString():'null'),JSON.parse(name.endsWith('.json')?Buffer.from(bytes).toString():'null'));if(name.endsWith('.csv'))assert.deepEqual(actual,Buffer.from(bytes))}
 assert.notEqual(spawnSync(process.execPath,['publish.ts','request.json','exports'],{cwd:dir,encoding:'utf8'}).status,0);
 assert.equal(readFileSync(join(dir,'project.ts'),'utf8'),source.replace(/\r\n/g,'\n'));
 console.log('Browser named data JSON and CSV; exact source paths, aliases, opaque diagnostics, independent Node parity and collision refusal passed.');
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
