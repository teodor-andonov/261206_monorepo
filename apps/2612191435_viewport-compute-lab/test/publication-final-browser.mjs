import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {PDFDocument,PDFArray,PDFRawStream,decodePDFRawStream} from 'pdf-lib';
import {r} from './rhino-fixture.mjs';
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
function compareClose(a,b,path='root'){
 if(typeof a==='number'&&typeof b==='number'){assert(Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(a),Math.abs(b)),path+': '+a+' vs '+b);return}
 if(a&&b&&typeof a==='object'&&typeof b==='object'){assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);for(const k of Object.keys(a))compareClose(a[k],b[k],path+'.'+k);return}assert.equal(a,b,path);
}
const csvCells=s=>s.trimEnd().split(/\r?\n/).map(row=>row.split(',').map(c=>c!==''&&Number.isFinite(Number(c))?Number(c):c));
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(45000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.__publishFolder??'publish-final-test',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),status=async pattern=>{try{await page.getByRole('status').filter({hasText:pattern}).waitFor()}catch(e){console.log(await page.getByRole('status').innerText());throw e}},row=n=>page.locator('[data-name="'+n+'"] .entry');
const dir=mkdtempSync(join(tmpdir(),'vcl-publication-final-'));
async function readFolder(name){return page.evaluate(async name=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle(name),result={};async function scan(d,prefix=''){for await(const e of d.values()){if(e.kind==='file')result[prefix+e.name]=Array.from(new Uint8Array(await(await e.getFile()).arrayBuffer()));else await scan(e,prefix+e.name+'/')}}await scan(folder);return result},name)}
try{
 await page.goto(process.argv[2]??'http://127.0.0.1:4383/');await status(/Valid executable/);
 const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
 const original=await source(),form=page.locator('#command-form'),apply=async()=>{await form.getByText('Apply',{exact:true}).click();await status(/Valid executable/)};
 await row('movedLoft').click();await click('Pick First curve');await row('lower').click();await apply();
 const replaced=original.replace('loft(movedCurves[0],movedCurves[1])','loft(lower,movedCurves[1])');
 assert.equal(await source(),replaced);
 const startInsert=async()=>{await click('Insert Move · Second curve');await form.getByLabel('Vector',{exact:true}).selectOption('east');await status(/Preview only/)};
 await startInsert();
 const objectName=form.getByLabel('Object name',{exact:true});await objectName.fill('lower');await objectName.press('Tab');
 await form.getByRole('alert').filter({hasText:/unused/}).waitFor();assert(await form.getByText('Apply',{exact:true}).isDisabled());
 await form.getByText('Cancel',{exact:true}).click();assert.equal(await source(),replaced);
 await startInsert();await apply();
 const inserted=replaced.replace('export const movedLoft=loft(lower,movedCurves[1]);','export const move1 = move(movedCurves[1], east);\nexport const movedLoft=loft(lower,move1);');
 assert.equal(await source(),inserted);assert.equal(await page.getByLabel('Second curve',{exact:true}).inputValue(),'move1');
 assert.equal(await page.locator('#code').getAttribute('data-selected-address'),'movedLoft');
 await page.getByRole('tab',{name:'Graph'}).click();assert.match(await page.getByRole('button',{name:'movedLoft input Second curve',exact:true}).innerText(),/move1/);
 await page.getByRole('tab',{name:'Script'}).click();
 await click('Undo');await status(/Valid executable/);assert.equal(await source(),replaced);
 await click('Redo');await status(/Valid executable/);assert.equal(await source(),inserted);
 console.log('Exact replacement, insert, cancel, graph, atomic undo and redo passed');
 // Real editable building datum changes wall geometry and schedule, not a separately generated report.
 await row('topLevel').click();const elevation=page.locator('#inspect').getByLabel('Elevation (m)',{exact:true});await elevation.fill('3.4');await elevation.press('Tab');await status(/Valid executable/);
 await row('finishedBay').click();
 await row('returnWall').click({modifiers:['Control']});await row('lower').click({modifiers:['Control']});await row('W02').click({modifiers:['Control']});
 await row('movedLoft').click({modifiers:['Control']});
 await page.evaluate(()=>window.__publishFolder='publication-final');await click('Publish');const dialog=page.getByRole('dialog');await dialog.getByLabel('Output name').fill('architecture');
 for(const n of ['baySchedule','facadeSchedule','assessment','buildingSheet','facadeSheet','SVG','PNG','PDF','3DM'])await dialog.getByRole('checkbox',{name:n,exact:true}).check();
 await dialog.getByLabel('3DM geometry fidelity').selectOption('native-or-tessellated');await click('Choose destination');await status(/Published 11 artifact/);
 const artifacts=await readFolder('publication-final'),report=JSON.parse(Buffer.from(artifacts['exports/architecture-report.json']).toString()),data=JSON.parse(Buffer.from(artifacts['exports/architecture.json']).toString());
 assert.deepEqual(report.pdfPages.map(x=>[x.widthMm,x.heightMm,x.rasterImages]),[[297,210,0],[420,297,0]]);assert(report.rhino.objects.some(o=>o.address.binding==='finishedBay'&&o.address.path.length===0&&o.quality==='tessellated'));
 assert(data.objects.some(o=>o.address.binding==='movedLoft'));assert(artifacts['exports/architecture-facadeSchedule.csv']);
 const wall=data.objects.find(o=>o.address.binding==='finishedBay'&&o.address.path.length===0);assert.equal(wall.properties.heightM,3.4);const W02=data.objects.find(o=>o.address.binding==='W02');assert.equal(W02.properties.mark,'W-02');assert.equal(W02.properties.stationM,5);assert(report.rhino.objects.some(o=>o.address.binding==='W02'&&o.address.path.length===0));assert(Math.abs(wall.properties.netVolumeM3-3.084)<1e-8);
 assert.match(Buffer.from(artifacts['exports/architecture-baySchedule.csv']).toString(),/3\.4/);
 const uiFile=r.File3dm.fromByteArray(new Uint8Array(artifacts['exports/architecture.3dm']));assert.equal(uiFile.objects().count,5);assert.equal(uiFile.settings().modelUnitSystem.value,r.UnitSystem.Meters.value);
 const uiPdf=Buffer.from(artifacts['exports/architecture.pdf']),pdf=await PDFDocument.load(uiPdf);assert.equal(pdf.getPageCount(),2);
 for(const p of pdf.getPages()){const c=p.node.Contents();assert(c instanceof PDFArray);const ops=c.asArray().map(ref=>{const s=pdf.context.lookup(ref);assert(s instanceof PDFRawStream);return new TextDecoder().decode(decodePDFRawStream(s).decode())}).join('\n');assert.match(ops,/\bBT\b/);assert.match(ops,/\bm\b/);assert(!/\bDo\b/.test(ops))}
 // Independent source folder and CLI publication: exact same source and request.
 await page.evaluate(()=>window.__publishFolder='final-source');await click('Export project');await status(/Exported runnable/);
 const files=await readFolder('final-source');for(const [name,bytes] of Object.entries(files)){const output=join(dir,name);mkdirSync(dirname(output),{recursive:true});writeFileSync(output,Buffer.from(bytes))}
 mkdirSync(join(dir,'node_modules'),{recursive:true});
 for(const pkg of ['typescript','rhino3dm','@resvg/resvg-wasm','pdf-lib','@pdf-lib/fontkit']){
  const root=existsSync(fileURLToPath(new URL('../node_modules/'+pkg+'/',import.meta.url)))?'../node_modules/':'../../../node_modules/';
  const dest=join(dir,'node_modules',pkg);mkdirSync(dirname(dest),{recursive:true});symlinkSync(fileURLToPath(new URL(root+pkg+'/',import.meta.url)),dest,'junction');
 }
 writeFileSync(join(dir,'request.json'),JSON.stringify(report.request));const pub=spawnSync(process.execPath,['publish.ts','request.json','exports'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(pub.status,0,pub.stderr);
 for(const [name,bytes] of Object.entries(artifacts)){if(name.endsWith('.3dm')||name.endsWith('-report.json'))continue;{const actual=readFileSync(join(dir,name)),expected=Buffer.from(bytes);if(name.endsWith('.json'))compareClose(JSON.parse(actual),JSON.parse(expected),name);else if(name.endsWith('.csv'))compareClose(csvCells(actual.toString()),csvCells(expected.toString()),name);else assert.deepEqual(actual,expected,name)}}
 const nodeReport=JSON.parse(readFileSync(join(dir,'exports','architecture-report.json'),'utf8')),norm=x=>({...x,rhino:{...x.rhino,objects:x.rhino.objects.map(({guid,...o})=>o)}});assert.deepEqual(norm(report),norm(nodeReport));
 const nodeFile=r.File3dm.fromByteArray(new Uint8Array(readFileSync(join(dir,'exports','architecture.3dm'))));assert.equal(nodeFile.objects().count,5);
 for(let i=0;i<5;i++){const a=uiFile.objects().get(i).attributes(),b=nodeFile.objects().get(i).attributes();const normalizeEntries=attrs=>Object.fromEntries(attrs.getUserStrings().map(([key,value])=>{try{return [key,JSON.parse(value)]}catch{return [key,value]}}));compareClose(normalizeEntries(a),normalizeEntries(b));assert.equal(a.name,b.name)}
 const out=join(tmpdir(),'bobi-final-architecture.pdf');writeFileSync(out,uiPdf);
 const info=spawnSync('pdfinfo',['-f','1','-l','2',out],{encoding:'utf8'});assert.equal(info.status,0,info.stderr);assert.match(info.stdout,/Pages:\s+2/);assert.match(info.stdout,/Page\s+1 size:.*A4/);assert.match(info.stdout,/Page\s+2 size:.*A3/);console.log(info.stdout);
 const render=spawnSync('pdftoppm',['-r','120','-png',out,join(tmpdir(),'bobi-final-architecture')],{encoding:'utf8'});assert.equal(render.status,0,render.stderr);
 writeFileSync(join(tmpdir(),'bobi-final-architecture-report.json'),JSON.stringify(report,null,2));writeFileSync(join(tmpdir(),'bobi-final-architecture.3dm'),Buffer.from(artifacts['exports/architecture.3dm']));
 assert.notEqual(spawnSync(process.execPath,['publish.ts','request.json','exports'],{cwd:dir,encoding:'utf8'}).status,0);nodeFile.delete();uiFile.delete();
 console.log('Edited building, selected 3DM and data, schedules, two vector PDF sheets, SVG/PNG, browser/Node byte and normalized Rhino parity, independent Poppler dimensions/render, collision refusal passed.');
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
