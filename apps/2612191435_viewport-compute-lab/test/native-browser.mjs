import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {r} from './rhino-fixture.mjs';
import {createServer} from 'node:http';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {resolve,dirname,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const prefix='/nested/archbook/',root=resolve('build');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json'};
const server=createServer((req,res)=>{try{const route=new URL(req.url,'http://localhost').pathname;if(!route.startsWith(prefix))throw Error('wrong route');const path=resolve(root,decodeURIComponent(route.slice(prefix.length)||'index.html'));if(!path.startsWith(root+String.fromCharCode(92))&&!path.startsWith(root+'/'))throw Error('outside root');res.setHeader('content-type',types[extname(path)]||'application/octet-stream');res.end(readFileSync(path))}catch{res.statusCode=404;res.end('not found')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const dir=mkdtempSync(join(tmpdir(),'archbook-smlib-'));
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('smlib-export',{create:true})};
  const post=Worker.prototype.postMessage;const seen=new WeakSet();
  Worker.prototype.postMessage=function(input,...rest){if(!seen.has(this)){seen.add(this);this.addEventListener('message',e=>{if(e.data?.result?.values)window.qualificationResult=e.data.result;if(e.data?.error)window.qualificationError=e.data.error})}
  if(input?.['project.ts']||input?.files?.['project.ts'])window.qualificationFiles=input.files??input;
  return post.call(this,input,...rest)};
 });
 const url='http://127.0.0.1:'+server.address().port+prefix;
 page.on('dialog',d=>d.accept());
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 const status=text=>page.getByRole('status').filter({hasText:text}).waitFor();
 const valid=()=>status('Valid executable project');
 const form=page.locator('#command-form'),row=name=>page.locator('[data-name="'+name+'"] .entry');
 const select=async(...names)=>{for(const [i,name] of names.entries())await row(name).click({modifiers:i?['Control']:[]})};
 const field=async(host,name,value)=>{const input=host.getByLabel(name,{exact:true});await input.fill(value);await input.press('Tab')};
 const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
 const result=()=>page.evaluate(()=>window.qualificationResult.values);
 try{
 await page.goto(url);await valid();await click('New project');await status('New executable project');
 const blank=await page.evaluate(()=>window.qualificationFiles['project.ts']);
 const run=async text=>{await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);await click('Run');await valid()};
 await run(blank+'\nexport const a=point(1,0,0);\nexport const b=point(1,1,0);\nexport const c=point(0,1,0);');
 await select('a','b','c');await click('NURBS from control points');
 const weights='Weights ([] unit)';
 await field(form,weights,'[1,2,1]');await status('Preview only');
 await form.getByRole('button',{name:'Cancel'}).click();assert.equal(await row('nurbsCurve1').count(),0);
 await select('a','b','c');await click('NURBS from control points');
 await field(form,weights,'[1,0.7071067811865476,1]');await apply();
 const length=async()=> (await result()).nurbsCurve1.properties.length;
 assert.ok(Math.abs(await length()-Math.PI/2)<1e-8);
 await field(page.locator('#inspect'),weights,'[1,1,1]');await valid();
 assert.ok(await length()>1.6);
 await click('Undo');await valid();assert.ok(Math.abs(await length()-Math.PI/2)<1e-8);
 await click('Redo');await valid();assert.ok(await length()>1.6);
 await click('Undo');await valid();
 const source=async()=>{const download=page.waitForEvent('download');await click('Download file');return readFileSync(await(await download).path(),'utf8')};
 const profiles=[0,3,6].map(y=>{
  const ids=[0,2,4,6].map(x=>'p'+x+y);
  const controls=ids.map((id,i)=>'export const '+id+'=point('+[i*2,y,i===0||i===3?0:y===3?2:1]+');');
  return [...controls,'export const section'+y+'=cubicBezier('+(y===3?ids.reverse():ids)+');'].join('\n');
 });
 await run(await source()+'\n'+profiles.join('\n'));
 await select('section0','section3','section6');await click('Smooth loft through open sections');
 await field(form,'Reverse each section','[false,true,false]');await apply();
 const before=await source();
 assert.ok((await result()).smoothLoft1.properties.sectionResidual<1e-8);
 await select('p23');await click('Zoom');await click('Move point');await page.waitForTimeout(250);
 const box=await page.locator('#viewport canvas').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 const drag=async()=>{await page.mouse.move(x+24,y);await page.mouse.down();await page.mouse.move(x+60,y,{steps:8});await status('Live preview')};
 await drag();await page.keyboard.press('Escape');await page.mouse.up();assert.equal(await source(),before);
 await select('p23');await click('Zoom');await click('Move point');await page.waitForTimeout(250);
 await drag();await page.mouse.up();await valid();const after=await source();assert.notEqual(after,before);
 await click('Undo');await valid();assert.equal(await source(),before);
 await click('Redo');await valid();assert.equal(await source(),after);
 await click('Trimmed canopy sheet');await apply();await click('Zoom');await page.waitForTimeout(350);
 await page.keyboard.press('Escape');await click('Intersect canopy with vertical plane');
 const sheet=form.getByLabel('Trimmed sheet',{exact:true});
 for(const dx of [65,-65,110,-110]){
  await page.mouse.click(x+dx,y);await page.waitForTimeout(200);
  if(await sheet.inputValue())break;
 }
 assert.equal(await form.getByLabel('Trimmed sheet',{exact:true}).inputValue(),'canopySheet1');
 await apply();await click('Split canopy at intersection');await apply();
 await chooseOutput(page,'west');await chooseOutput(page,'edge1');
 assert.equal(await page.locator('#inspector-outputs').getAttribute('data-selected-path'),'["west","edge1"]');
 await select('splitCanopy1');await chooseOutput(page,'east');
 await click('Export 3DM native');await status('0 written');
 await select('intersectCanopy1');await field(page.locator('#inspect'),'Cutter X (m)','0.3');await valid();
 assert.match((await result()).splitCanopy1.properties.status,/Unresolved/);
 await click('Undo');await valid();
 const values=await result();
 assert.equal(values.splitCanopy1.members.length,2);
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Exported runnable'}).waitFor();
 const files=await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle('smlib-export'),result={};async function scan(dir,prefix=''){for await(const item of dir.values()){if(item.kind==='file'){if(!item.name.endsWith('.ttf'))result[prefix+item.name]=await(await item.getFile()).text()}else await scan(item,prefix+item.name+'/')}}await scan(folder);return result});
 for(const [name,value] of Object.entries(files)){const path=join(dir,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,value)}
 const npm=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund'],{cwd:dir,encoding:'utf8',shell:process.platform==='win32'});assert.equal(npm.status,0,npm.stderr||npm.error);
 const node=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(node.status,0,node.stderr);const external=JSON.parse(node.stdout);

 assert.deepEqual(external.splitCanopy1.properties,values.splitCanopy1.properties);
 assert.deepEqual(external.intersectCanopy1.members,values.intersectCanopy1.members);
 assert.deepEqual(external.smoothLoft1.definition,values.smoothLoft1.definition);
 assert.deepEqual(external.nurbsCurve1.definition,values.nurbsCurve1.definition);
 assert.deepEqual(external.nurbsCurve1.points,values.nurbsCurve1.points);
 await click('Open project');await status('Opened project folder');
 assert.equal(await source(),files['project.ts']);
 await select('nurbsCurve1','smoothLoft1');
 const download=page.waitForEvent('download');await click('Export 3DM native');await status('2 written');
 const doc=r.File3dm.fromByteArray(new Uint8Array(readFileSync(await(await download).path())));
 const objects=[0,1].map(i=>doc.objects().get(i));
 const curve=objects.find(o=>o.geometry() instanceof r.NurbsCurve);
 assert.ok(Math.abs(curve.geometry().pointAt(.5)[0]-Math.SQRT1_2)<1e-8);
 assert.deepEqual(JSON.parse(curve.attributes().getUserString('Lab::definition')),external.nurbsCurve1.definition);
 const surface=objects.find(o=>o.geometry() instanceof r.NurbsSurface);
 assert.deepEqual(JSON.parse(surface.attributes().getUserString('Lab::definition')),external.smoothLoft1.definition);
 doc.delete();
 assert.deepEqual(errors,[]);
 console.log('Native authoring passed');
 }catch(e){console.log(errors,await page.getByRole('status').allTextContents(),await form.allTextContents(),await page.evaluate(()=>window.qualificationError));throw e}
}finally{await browser.close();server.close();rmSync(dir,{recursive:true,force:true})}
