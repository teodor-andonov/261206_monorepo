import {sourceHistory} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle(window.__coldStartFolder??'cold-start',{create:true})}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:/Valid executable project|Opened project folder/}).waitFor();
const row=n=>page.locator('[data-name="'+n+'"] .entry');
const inspect=page.locator('#inspect'),form=page.locator('#command-form');
const graph=async()=>page.getByRole('tab',{name:'Graph',exact:true}).click();
const listView=async()=>page.getByRole('tab',{name:'List',exact:true}).click();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const editSource=async s=>{await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(s);await click('Run');await valid()};
const field=async(label,value,host=inspect)=>{const input=host.getByLabel(label,{exact:true});await input.fill(String(value));await input.press('Tab')};
const select=async(label,name)=>form.getByLabel(label,{exact:true}).selectOption(name);
const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
const create=async(name,numbers={},references={})=>{await click(name);for(const [k,v] of Object.entries(numbers))await field(k,v,form);for(const [k,v] of Object.entries(references))await select(k,v);await apply();console.log('Created',name)};
const shot=async(name)=>{await page.waitForTimeout(250);await page.screenshot({path:join(tmpdir(),'bobi-191-'+name+'.png')})};
const chooseFolder=name=>page.evaluate(n=>window.__coldStartFolder=n,name);
const savedFiles=name=>page.evaluate(async name=>{const root=await navigator.storage.getDirectory(),dir=await root.getDirectoryHandle(name),files={};for await(const item of dir.values())if(item.kind==='file')files[item.name]=await(await item.getFile()).text();return files},name);
const runProject=files=>{const dir=mkdtempSync(join(tmpdir(),'cold-start-export-'));try{for(const [name,text] of Object.entries(files))writeFileSync(join(dir,name),text);const result=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(result.status,0,result.stderr);return JSON.parse(result.stdout)}finally{rmSync(dir,{recursive:true,force:true})}};
const addGuideTable=async(prefix,count)=>{
 await click('New data table');await valid();
 await field('Property name value','at');await field('Row name row1',prefix+'0');
 for(let i=1;i<count;i++){
  await inspect.getByLabel('New row name',{exact:true}).fill(prefix+i);
  await inspect.getByRole('button',{name:'Add row',exact:true}).click();
  await field(prefix+i+' at',i/(count-1))
 }
 await inspect.getByRole('button',{name:'Apply table',exact:true}).click();await valid();console.log('Guide table',prefix,count)
};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 assert.equal(await page.locator('#entry-list .entry').count(),0);assert(!/export const point1/.test(await source()));
 await create('Point',{X:-3,Y:0,Z:0});await create('Point',{X:3,Y:0,Z:0});
 await create('Point',{X:-3,Y:0,Z:4});await create('Point',{X:3,Y:0,Z:4});
 await create('Line through points',{}, {Start:'point1',End:'point2'});await create('Line through points',{}, {Start:'point3',End:'point4'});
 await create('Vector',{X:12,Y:0,Z:0});
 await row('line1').click();await row('line2').click({modifiers:['Control']});await create('Move',{}, {Vector:'vector1'});
 const beforeLoftSource=await source();assert.match(beforeLoftSource,/move\(\[line1, line2\], vector1\)/);await click('Zoom');await page.waitForTimeout(300);
 await click('Loft between curves');await page.waitForTimeout(300);
 const c=await page.locator('#viewport canvas').boundingBox();let first='',second='';
 for(let y=.18;y<.83;y+=.015){
  await page.mouse.click(c.x+c.width/2,c.y+c.height*y);first=await form.getByLabel('First curve',{exact:true}).inputValue();if(first)break
 }
 assert.match(first,/^move1\[[01]\]$/);
 for(let y=.8;y>.17;y-=.015){
  await page.mouse.click(c.x+c.width/2,c.y+c.height*y);
  second=await form.getByLabel('Second curve',{exact:true}).inputValue();
  if(second&&second!==first)break;
  if(second===first){await click('Pick Second curve');second=''}
 }
 assert.match(second,/^move1\[[01]\]$/);assert.notEqual(first,second);await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();assert.equal(await source(),beforeLoftSource);await apply();
 const loftSource=await source();assert(loftSource.includes('loft('+first+', '+second+')'));
 await row('loft1').click();await click('Zoom');await shot('01-created-loft');
 await graph();assert((await page.getByRole('button',{name:'loft1 input First curve',exact:true}).innerText()).includes(first));
 assert((await page.getByRole('button',{name:'loft1 input Second curve',exact:true}).innerText()).includes(second));
 await listView();await click('Show inputs');assert.match(await page.locator('#viewport-hint').innerText(),/Inputs shown/);
 await row('point1').click();await click('Zoom');
 await field('X',-4);await valid();assert.match(await source(),/point1 = point\(-4, 0, 0\)/);await shot('02-upstream-edit');
 await sourceHistory(page);assert.equal(await source(),loftSource);await page.keyboard.press('Escape');
 // This is the only scripted source extension; the initial model was authored by commands.
 await editSource((await source())+'\nfunction offsetPoint(x:number){return point(x,1,2)}\ncommands.push({name:"offsetPoint",label:"Offset point",category:"Project recipes",ports:[{label:"Offset",kind:"number",default:2}]});\nexport const opaquePoint=offsetPoint(2+3);\nexport const bay={kind:"bay",properties:{finish:"glass"},depth:5};\nexport const bays=[bay];\n');
 await create('Offset point',{Offset:7});await row('offsetPoint1').click();await field('Offset',8);await valid();assert.match(await source(),/offsetPoint1 = offsetPoint\(8\)/);
 await row('bay').click();await chooseOutput(page,'properties');await chooseOutput(page,'finish');assert.match(await inspect.innerText(),/glass/);
 await row('bays').click();await chooseOutput(page,'0');await chooseOutput(page,'depth');assert.match(await inspect.innerText(),/5/);
 await row('opaquePoint').click();assert((await inspect.innerText()).includes('Computed or unsupported expression'));assert(await inspect.getByRole('button',{name:'Open Offset expression in Script',exact:true}).isVisible());
 await graph();assert(await page.locator('[data-node=opaquePoint] .graph-partial').count());await listView();
 // Explicit authoring: named guide tables and ordinary reusable operations, no prewired facade.
 await addGuideTable('b',13);await addGuideTable('d',3);
 await create('Subdivide surface by guide sets',{}, {Surface:'loft1','Bay data':'data1','Division data':'data2'});
 await create('Local U gradient',{'Start depth':.1,'End depth':.3});await create('Panels from field',{}, {Cells:'guideGrid1','Depth field':'gradientField1'});
 await create('Build panels',{'Default depth (mm)':200},{Cells:'guideGrid1'});
 await create('Panel analysis',{'Threshold (mm)':250},{'Panel collection':'makePanels1'});
 await row('summarizePanels1').click();assert.match(await inspect.textContent(),/count\s*24/);assert.match(await inspect.textContent(),/totalDepthMm\s*4800/);
 // Exact UV center is an ordinary typed output, and an upstream edit recomputes its normal.
 const chooseChild=async n=>{await chooseOutput(page,n)};
 await create('Evaluate cell center',{'Frame width':.4,'Frame height':.4},{Cell:'memberAt(guideGrid1, ["F/b2/b3/d0/d1"])!'});
 await create('Line from vector',{Length:.2},{Origin:'evaluateCellCenter1.point',Direction:'evaluateCellCenter1.normal'});
 await row('evaluateCellCenter1').click();await chooseChild('normal');const normalBefore=await inspect.textContent();
 await row('point1').click();await field('Y',1);await valid();await row('evaluateCellCenter1').click();await chooseChild('normal');assert.notEqual(await inspect.textContent(),normalBefore);await sourceHistory(page);
 await create('Approximate surface area',{'Samples per direction':16},{Surface:'loft1'});
 // Keyed overrides must not jump to a neighbor when a guide is removed; fields recompute.
 await row('makePanels1').click();await chooseChild('F/b0/b1/d0/d1');await field('Depth override (mm)',350);await valid();
 await row('data1').click();await inspect.getByRole('button',{name:'Remove row b1',exact:true}).click();await inspect.getByRole('button',{name:'Apply table',exact:true}).click();await valid();
 await row('makePanels1').click();assert.match(await inspect.textContent(),/unresolved\s*\["F\/b0\/b1\/d0\/d1"\]/);
 await row('panelize1').click();assert.match(await inspect.textContent(),/panel \[22\]/);await sourceHistory(page);await sourceHistory(page);
 await row('summarizePanels1').click();assert.match(await inspect.textContent(),/totalDepthMm\s*4800/);
 // Display authored generated geometry, not duplicate coincident grid/panel layers.
 for(const n of ['loft1','guideGrid1','makePanels1']){const eye=page.getByLabel('Show '+n+' in view',{exact:true});if(await eye.isChecked()){await eye.click();await valid()}}
 await row('panelize1').click();assert.match(await inspect.textContent(),/panel \[24\]/);await click('Zoom');await shot('03-guide-field');
 await row('summarizePanels1').click();await shot('04-analysis');
 await chooseFolder('cold-start');await click('Save project');await page.getByRole('status').filter({hasText:'Saved ordinary project files'}).waitFor();
 const saved=await savedFiles('cold-start');assert.equal(saved['project.ts'],await source());
 await chooseFolder('cold-export');await click('Export project');await page.getByRole('status').filter({hasText:'Exported runnable project source'}).waitFor();
 const exported=await savedFiles('cold-export');assert.deepEqual(exported,saved);assert.equal(await page.locator('#attached-folder').innerText(),'cold-start');
 const run=runProject(exported);
 assert.deepEqual(run.point1.p,[-3,0,0]);assert.equal(run.move1.members.length,2);assert.equal(run.loft1.kind,'surface');const corners=run.loft1.geometry.flatMap(g=>g.points);assert.equal(run.loft1.geometry.length,32);assert.equal(Math.min(...corners.map(p=>p[0])),9);assert.equal(Math.max(...corners.map(p=>p[0])),15);assert.equal(Math.min(...corners.map(p=>p[2])),0);assert.equal(Math.max(...corners.map(p=>p[2])),4);assert.deepEqual(run.loft1.geometry,runProject({...exported,'project.ts':loftSource}).loft1.geometry);assert.equal(run.guideGrid1.properties.count,24);assert.equal(run.guideGrid1.members[0].properties.normalMethod,'evaluated UV center');assert(Math.abs(run.measureSurfaceArea1.members.find(m=>m.id==='areaM2').properties.value-24)<1e-8);assert.equal(run.evaluateCellCenter1.members.find(m=>m.id==='normal').kind,'vector');assert.equal(run.panelize1.members.length,24);assert(new Set(run.panelize1.members.map(p=>p.properties.depthMm)).size>1);
 assert.equal(run.bays.members[0].members.find(m=>m.id==='depth').properties.value,5);
 assert.deepEqual(run.offsetPoint1.p,[8,1,2]);assert.deepEqual(run.opaquePoint.p,[5,1,2]);assert.equal(run.summarizePanels1.properties.rows.length,24);assert.equal(run.summarizePanels1.properties.totalDepthMm,4800);assert.equal(run.summarizePanels1.properties.totalDepthMm,run.makePanels1.members.reduce((sum,p)=>sum+p.properties.depthMm,0));
 await page.reload();await valid();await chooseFolder('cold-export');await click('Open project');await page.getByRole('status').filter({hasText:'Opened project folder'}).waitFor();assert.equal(await source(),exported['project.ts']);
 assert.deepEqual(errors,[]);console.log('Cold-start: actual UI points/lines/Move/viewport-pick Loft, Edit/Undo, custom descriptor/opaque expression, 12x2 named-guide fields, analysis, UV center normals, surface area, keyed warning vs resampled field, real folder API save/export and independent Node run passed.');
 console.log(JSON.stringify({cells:run.guideGrid1.properties.count,fieldPanels:run.panelize1.members.length,analysisRows:run.summarizePanels1.properties.rows.length,totalDepthMm:run.summarizePanels1.properties.totalDepthMm,sourceNames:[first,second]}));
}finally{await browser.close()}
