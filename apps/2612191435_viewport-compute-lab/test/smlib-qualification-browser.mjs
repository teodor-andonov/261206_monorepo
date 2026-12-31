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
 const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(45000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const failed=[];page.on('response',r=>{if(r.status()>=400)failed.push([r.status(),r.url()])});
 await page.addInitScript(()=>{
  window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('smlib-export',{create:true})};
  const post=Worker.prototype.postMessage;const seen=new WeakSet();
  Worker.prototype.postMessage=function(input,...rest){if(!seen.has(this)){seen.add(this);this.addEventListener('message',e=>{if(e.data?.result?.values?.sheet)window.qualificationResult=e.data.result;if(e.data?.error)window.qualificationError=e.data.error})}
  if(input?.['project.ts']||input?.files?.['project.ts'])window.qualificationFiles=input.files??input;
  if(window.qualificationDelay)setTimeout(()=>post.call(this,input,...rest),500);else return post.call(this,input,...rest)};
 });
 const url='http://127.0.0.1:'+server.address().port+prefix;
 await page.goto(url+'?demo=smlib');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 const result=await page.evaluate(()=>window.qualificationResult);
 assert.ok(result);assert.ok(Math.abs(result.values.rail.properties.length-6)<1e-9);assert.ok(Math.abs(result.values.sheet.properties.area-24)<1e-9);
 await page.getByRole('button',{name:'Export project',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Exported runnable'}).waitFor();
 const files=await page.evaluate(async()=>{const root=await navigator.storage.getDirectory(),folder=await root.getDirectoryHandle('smlib-export'),result={};async function scan(dir,prefix=''){for await(const item of dir.values()){if(item.kind==='file'){if(!item.name.endsWith('.ttf'))result[prefix+item.name]=await(await item.getFile()).text()}else await scan(item,prefix+item.name+'/')}}await scan(folder);return result});
 for(const [name,value] of Object.entries(files)){const path=join(dir,name);mkdirSync(dirname(path),{recursive:true});writeFileSync(path,value)}
 const npm=spawnSync(process.platform==='win32'?'npm.cmd':'npm',['install','--offline','--ignore-scripts','--no-audit','--no-fund'],{cwd:dir,encoding:'utf8',shell:process.platform==='win32'});assert.equal(npm.status,0,npm.stderr||npm.error);
 const node=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8',maxBuffer:32*1024*1024});assert.equal(node.status,0,node.stderr);const external=JSON.parse(node.stdout);
 for(const [name,keys] of Object.entries({smoothSkin:['area','sectionResidual','normalGapRadians','triangleCount'],ruledSkin:['area','normalGapRadians'],canopySplit:['area','sourceArea','roundTripArea','normalDot','cellCount','cutCount']}))for(const key of keys)assert.ok(Math.abs(external[name].properties[key]-result.values[name].properties[key])<1e-8,name+'.'+key);
 for(const name of ['rail','sheet']){assert.equal(external[name].properties.units,result.values[name].properties.units);assert.deepEqual(external[name].properties.bounds,result.values[name].properties.bounds);for(const key of ['area','length'])if(key in external[name].properties)assert.ok(Math.abs(external[name].properties[key]-result.values[name].properties[key])<1e-9)}
 await page.locator('[data-name=rationalCurve] .entry').click();
 await page.locator('[data-name=rationalSurface] .entry').click({modifiers:['Control']});
 await page.locator('[data-name=smoothSkin] .entry').click({modifiers:['Control']});
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export 3DM native',exact:true}).click();
 const downloaded=await download;await page.getByRole('status').filter({hasText:'3DM export: 3 written; 0 rejected'}).waitFor();
 const fromBrowser=r.File3dm.fromByteArray(new Uint8Array(readFileSync(await downloaded.path())));
 const req={occurrences:['rationalCurve','rationalSurface','smoothSkin'].map(binding=>({binding,path:[]})),units:'meters',fidelity:'native-only'};
 writeFileSync(join(dir,'request.json'),JSON.stringify(req));
 const exportNode=spawnSync(process.execPath,['export-3dm.ts','request.json','result.3dm'],{cwd:dir,encoding:'utf8'});assert.equal(exportNode.status,0,exportNode.stderr);
 const fromNode=r.File3dm.fromByteArray(new Uint8Array(readFileSync(join(dir,'result.3dm'))));
 assert.equal(fromBrowser.objects().count,3);assert.equal(fromNode.objects().count,3);
 const report=x=>JSON.parse(x.strings().getvalue('Lab::manifest')).objects.map(({guid,...rest})=>rest);
 assert.deepEqual(report(fromBrowser),report(fromNode));
 for(let i=0;i<3;i++){const g=fromBrowser.objects().get(i).geometry(),h=fromNode.objects().get(i).geometry();assert.equal(g.constructor.name,h.constructor.name);assert.equal(g.isRational,h.isRational);const x=g instanceof r.Curve?g.pointAt(3.5):g.pointAt(g.domain(0)[0]+(g.domain(0)[1]-g.domain(0)[0])*.5,g.domain(1)[0]+(g.domain(1)[1]-g.domain(1)[0])*.5),y=h instanceof r.Curve?h.pointAt(3.5):h.pointAt(h.domain(0)[0]+(h.domain(0)[1]-h.domain(0)[0])*.5,h.domain(1)[0]+(h.domain(1)[1]-h.domain(1)[0])*.5);assert.ok(Math.hypot(...x.map((a,i)=>a-y[i]))<1e-8);g.delete();h.delete()}
 fromBrowser.delete();fromNode.delete();
 await page.locator('[data-name=sheet] .entry').click();const field=page.getByLabel('Height',{exact:true});await field.fill('5');await field.press('Tab');await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 const next=await page.evaluate(()=>window.qualificationResult);assert.ok(Math.abs(next.values.sheet.properties.area-30)<1e-9);
 await page.evaluate(()=>window.qualificationDelay=true);await field.fill('7');await field.press('Tab');
 await page.getByRole('status').filter({hasText:'Evaluating edit'}).waitFor();
 await page.locator('.cm-content').focus();await page.keyboard.press('Control+Home');await page.keyboard.insertText('// new revision\n');
 await page.getByRole('status').filter({hasText:'newer text retained'}).waitFor();assert.match(await page.locator('.cm-content').textContent(),/new revision/);
 await page.evaluate(()=>window.qualificationDelay=false);await page.getByRole('button',{name:'Run',exact:true}).click();await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 assert.ok(Math.abs((await page.evaluate(()=>window.qualificationResult)).values.sheet.properties.area-30)<1e-9);
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);console.log('SMLib static browser, source edit/race, clean Node parity passed',JSON.stringify({bounds:result.values.sheet.properties.bounds,area:result.values.sheet.properties.area}));
}finally{await browser.close();await new Promise(r=>server.close(r));rmSync(dir,{force:true,recursive:true})}
