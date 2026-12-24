import {targetOnly} from './mode-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(35000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.__publishFolder??'publish-drawing-test',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),status=async pattern=>{try{await page.getByRole('status').filter({hasText:pattern}).waitFor()}catch(e){console.log(await page.getByRole('status').innerText());throw e}},row=n=>page.locator('[data-name="'+n+'"] .entry');
const dir=mkdtempSync(join(tmpdir(),'vcl-drawing-'));
async function readFolder(name){return page.evaluate(async name=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle(name),result={};async function scan(d,prefix=''){for await(const e of d.values()){if(e.kind==='file')result[prefix+e.name]=Array.from(new Uint8Array(await(await e.getFile()).arrayBuffer()));else await scan(e,prefix+e.name+'/')}}await scan(folder);return result},name)}
async function publish(folder,name){await page.evaluate(n=>window.__publishFolder=n,folder);await click('Publish');const d=page.getByRole('dialog');await d.getByLabel('Output name').fill(name);for(const n of ['facadeAnalysis','facadeSheet','facadeSchedulePage','buildingSheet']){const c=d.getByRole('checkbox',{name:n,exact:true});if(!await c.isChecked())await c.check()}for(const n of ['JSON','CSV'])await d.getByRole('checkbox',{name:n,exact:true}).uncheck();for(const n of ['SVG','PNG'])await d.getByRole('checkbox',{name:n,exact:true}).check();await click('Choose destination');await status(/Published 8 artifact/)}
try{
 await page.goto(process.argv[2]??'http://127.0.0.1:4383/');await status(/Valid executable/);
 await publish('drawing-before','before');
 const before=await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),d=await root.getDirectoryHandle('drawing-before'),e=await d.getDirectoryHandle('exports'),f=await e.getFileHandle('before-facadeSchedulePage.svg');return (await f.getFile()).text()});
 await row('facadeAttractor').click();const x=page.locator('#inspect').getByLabel('X',{exact:true});await x.fill('18');await x.press('Tab');await status(/Valid executable/);await targetOnly(page);
 await publish('drawing-after','study');await click('Exit Edit (Tab)');
 const artifacts=await readFolder('drawing-after'),svg=Buffer.from(artifacts['exports/study-facadeSchedulePage.svg']).toString();assert.notEqual(svg,before.replace('before','study'));assert.match(svg,/width="420mm" height="297mm"/);assert.match(svg,/Façade glazing schedule/);assert(!svg.includes('Commands'));
 const legend=Buffer.from(artifacts['exports/study-facadeSheet.svg']).toString();assert.match(legend,/Within limit/);assert.match(legend,/#4e9e95/);
 const png=Buffer.from(artifacts['exports/study-facadeSheet.png']);assert.equal(png.readUInt32BE(16),2480);assert.equal(png.readUInt32BE(20),1754);assert.equal(png.toString('ascii',37,41),'pHYs');assert.equal(png.readUInt32BE(41),5906);
 const decoded=await page.evaluate(async bytes=>{const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));return [bitmap.width,bitmap.height]},Array.from(png));assert.deepEqual(decoded,[2480,1754]);
 await page.evaluate(()=>window.__publishFolder='drawing-source');await click('Export project');await status(/Exported runnable/);const files=await readFolder('drawing-source');for(const [name,bytes] of Object.entries(files)){const filepath=join(dir,name);mkdirSync(join(filepath,'..'),{recursive:true});writeFileSync(filepath,Buffer.from(bytes))}
 mkdirSync(join(dir,'node_modules','@resvg'),{recursive:true});symlinkSync(fileURLToPath(new URL('../node_modules/typescript/',import.meta.url)),join(dir,'node_modules','typescript'),'junction');symlinkSync(fileURLToPath(new URL('../../../node_modules/@resvg/resvg-wasm/',import.meta.url)),join(dir,'node_modules','@resvg','resvg-wasm'),'junction');
 writeFileSync(join(dir,'request.json'),JSON.stringify({name:'study',occurrences:[{binding:'facadeAttractor',path:[]}],tables:[],views:['facadeAnalysis'],pages:['facadeSheet','facadeSchedulePage','buildingSheet'],dpi:150,formats:['svg','png']}));
 const pub=spawnSync(process.execPath,['publish.ts','request.json','exports'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(pub.status,0,pub.stderr);
 for(const [name,bytes] of Object.entries(artifacts))assert.deepEqual(readFileSync(join(dir,name)),Buffer.from(bytes),name);
 for(const name of ['facadeSheet','facadeSchedulePage','buildingSheet'])writeFileSync(join(tmpdir(),'bobi-browser-'+name+'.png'),readFileSync(join(dir,'exports','study-'+name+'.png')));
 console.log('Physical SVG and PNG, source parameter edit, selection/isolate independence, dimensions/legend, raw browser/Node byte parity passed.');
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
