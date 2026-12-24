import {targetOnly,sourceHistory} from './mode-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(30000);page.on('dialog',d=>d.accept());page.on('pageerror',e=>console.error(e));
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('building',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=async()=>{try{await page.getByRole('status').filter({hasText:/Valid executable project/}).waitFor()}catch(e){console.log('Status:',await page.getByRole('status').innerText());throw e}};
const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form'),inspect=page.locator('#inspect');
const field=async(label,value,host=form)=>{const el=host.getByLabel(label,{exact:true});await el.fill(String(value));await el.press('Tab')};
const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
const create=async(name,values={},refs={})=>{await click(name);for(const [k,v] of Object.entries(values))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await apply();console.log('Created',name)};
const property=async(name,value)=>{const v=Number((await inspect.textContent()).match(new RegExp(name+'\\s*([0-9.e+-]+)'))?.[1]);assert(Math.abs(v-value)<1e-9,name+': '+v)};
const prop=async(name,key,value)=>{await row(name).click();await property(key,value)};
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const editSource=async text=>{await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);await click('Run');await valid()};
const saved=async()=>{const files=await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('building'),files={};for await(const item of dir.values())if(item.kind==='file'&&item.name.endsWith('.ts'))files[item.name]=await(await item.getFile()).text();return files});const directory=mkdtempSync(join(tmpdir(),'building-run-'));try{for(const [name,text] of Object.entries(files))writeFileSync(join(directory,name),text);const run=spawnSync(process.execPath,['run.ts'],{cwd:directory,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(run.status,0,run.stderr);return JSON.parse(run.stdout)}finally{rmSync(directory,{recursive:true,force:true})}};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 // Standalone components first: no wall exists yet, and the same type can later be reused on the wall.
 await create('Opening type',{Name:'Door 1000','Width (m)':1,'Height (m)':2.1},{Fill:'door'});
 await create('Opening type',{Name:'Window 1200','Width (m)':1.2,'Height (m)':1.2},{Fill:'window'});
 await create('Point',{X:10,Y:4,Z:0});await create('Point',{X:12,Y:4,Z:1});
 await create('Bounded plane',{}, {Origin:'point1',Orientation:'XZ'});
 await create('Bounded plane',{}, {Origin:'point2',Orientation:'XZ'});
 await create('Door',{Mark:'Free door',Properties:'{"finish":"oak"}'},{'Placement plane':'plane1',Type:'openingType1'});
 await create('Window',{Mark:'Free window'},{'Placement plane':'plane2',Type:'openingType2'});
 await row('door1').click();assert.match(await inspect.textContent(),/finish oak/);await prop('window1','widthM',1.2);assert(await inspect.getByRole('button',{name:'Move plane origin',exact:true}).isVisible());
 for(const [X,Y,Z] of [[0,0,0],[6,0,0],[6,2,0]])await create('Point',{X,Y,Z});
 await create('Line through points',{}, {Start:'point3',End:'point4'});
 await create('Line through points',{}, {Start:'point4',End:'point5'});
 await create('Level',{Name:'Ground','Elevation (m)':0});
 await create('Level',{Name:'Ceiling','Elevation (m)':3});
 await create('Wall type',{Name:'Wall 200','Thickness (m)':.2});
 await create('Wall',{Name:'Bay'},{Baseline:'line1','Base level':'level1','Top level':'level2',Type:'wallType1'});
 await create('Wall',{Name:'Return'},{Baseline:'line2','Base level':'level1','Top level':'level2',Type:'wallType1'});
 await prop('wall1','grossVolumeM3',3.6);await prop('wall2','grossVolumeM3',1.2);
 await create('Wall placement plane',{'Station (m)':1,'Sill (m)':0},{Wall:'wall1'});
 await create('Door',{Mark:'D-01'},{'Placement plane':'wallPlane1',Type:'openingType1'});
 await create('Wall placement plane',{'Station (m)':3,'Sill (m)':.9},{Wall:'wall1'});
 await create('Window',{Mark:'W-01'},{'Placement plane':'wallPlane2',Type:'openingType2'});
 await create('Wall placement plane',{'Station (m)':5,'Sill (m)':.9},{Wall:'wall1'});
 await create('Window',{Mark:'W-02'},{'Placement plane':'wallPlane3',Type:'openingType2'});
 await page.keyboard.press('Escape');await click('Cut wall openings');await form.getByLabel('Wall',{exact:true}).selectOption('wall1');
 for(const n of ['door2','window2','window3'])if(await form.getByLabel('Add Openings',{exact:true}).locator('option[value='+n+']').count())await form.getByLabel('Add Openings',{exact:true}).selectOption(n);
 await apply();await prop('cutOpenings1','netVolumeM3',2.604);
 assert.equal(await page.getByLabel('Show wall1 in view',{exact:true}).isChecked(),false,'uncut input hidden by authored display');
 assert.equal(await page.getByLabel('Show cutOpenings1 in view',{exact:true}).isChecked(),true);
 assert.equal(await page.getByLabel('Show window3 in view',{exact:true}).isChecked(),true,'independent component stays visible');
 await targetOnly(page);await click('Zoom');await page.waitForTimeout(300);await page.screenshot({path:join(tmpdir(),'bobi-222-building-holes.png')});await click('Exit Edit (Tab)');

 // Physical drag on an independent window edits the named placement source and propagates.
 await row('wallPlane2').click();await click('Zoom');await row('window2').click();await click('Move station');await page.waitForTimeout(200);
 const beforeDrag=await source();let dragged=false;
 for(const dx of [24,36,48,58]){
  const b=await page.locator('#viewport canvas').boundingBox(),cx=b.x+b.width/2,cy=b.y+b.height/2;
  await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+11,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2300});dragged=true;assert(await page.locator('.handle-readout').isVisible());assert.match(await page.locator('.handle-readout').innerText(),/Move station/);await page.screenshot({path:join(tmpdir(),'bobi-222-building-drag.png')})}catch(e){if(dragged)throw e}
  await page.mouse.up();if(dragged)break;
  await row('wallPlane2').click();await click('Zoom');await row('window2').click();await click('Move station');await page.waitForTimeout(150);
 }
 assert(dragged,'placement gumball should preview an actual edit');await valid();assert.notEqual(await source(),beforeDrag);
 await sourceHistory(page);assert.equal(await source(),beforeDrag);await prop('window2','stationM',3);
 await row('wallPlane2').click();await field('Station (m)',3.2,inspect);await valid();await prop('window2','stationM',3.2);await prop('cutOpenings1','netVolumeM3',2.604);await sourceHistory(page);

 const beforeInvalid=await source();await row('point4').click();await field('X',5,inspect);await page.getByRole('status').filter({hasText:/W-02.*outside wall/}).waitFor();
 assert.equal(await source(),beforeInvalid);await prop('cutOpenings1','netVolumeM3',2.604);

 const beforeRule=await source(),afterRule=beforeRule.replace(/(wallPlane3\s*=\s*wallPlane\(\s*wall1,\s*)5(\s*,\s*0\.9\s*\))/, '$1wall1.length-1$2');
 assert.notEqual(beforeRule,afterRule);await editSource(afterRule);
 await row('openingType2').click();await field('Width (m)',1.4,inspect);await valid();
 await prop('window2','widthM',1.4);await prop('window3','widthM',1.4);await prop('window1','widthM',1.4);
 await row('wallPlane3').click();assert.match(await inspect.textContent(),/Computed or unsupported expression/);await field('Sill (m)',.75,inspect);await valid();
 await prop('window2','sillM',.9);await prop('window3','sillM',.75);
 await row('point4').click();await field('X',7,inspect);await valid();await prop('window2','stationM',3);await prop('window3','stationM',6);
 await sourceHistory(page);await prop('window3','stationM',5);
 await create('Building schedule',{'Source binding':'cutOpenings1','Opening addresses by mark':'{"D-01":"door2","W-01":"window2","W-02":"window3"}'},{'Finished wall':'cutOpenings1'});
 await row('buildingSchedule1').click();await page.getByRole('row',{name:'Inspect window3',exact:true}).click();assert.equal(await inspect.locator('.output-address').innerText(),'window3');
 await inspect.getByRole('button',{name:'Follow Placement plane',exact:true}).click();assert.match(await inspect.textContent(),/Computed or unsupported expression/);
 await editSource(await source()+'\nexport const buildCamera=camera("axon");\nexport const buildView=view(["cutOpenings1","door2","window2","window3"],buildCamera,{"cutOpenings1":0xc2b7a6});\nexport const buildSheet=page("Building study",[{type:"view",ref:"buildView",x:.04,y:.04,w:.92,h:.43},{type:"table",ref:"buildingSchedule1",x:.04,y:.51,w:.92,h:.45}]);\n');
 await row('buildSheet').click();await inspect.getByRole('button',{name:'Open page',exact:true}).click();await page.locator('#review').getByRole('row',{name:'Inspect window3',exact:true}).click();
 assert.equal(await inspect.locator('.output-address').innerText(),'window3');await page.screenshot({path:join(tmpdir(),'bobi-222-building-schedule.png')});
 await row('buildView').click();await inspect.getByRole('button',{name:'Open view',exact:true}).click();await row('window3').click();await targetOnly(page);await click('Zoom');await page.waitForTimeout(250);
 const box=await page.locator('#viewport canvas').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);assert.equal(await inspect.locator('.output-address').innerText(),'window3');await click('Exit Edit (Tab)');
 await row('level2').click();await field('Elevation (m)',4,inspect);await valid();await prop('wall1','grossVolumeM3',4.8);
 await row('wallType1').click();await field('Thickness (m)',.3,inspect);await valid();
 await prop('wall1','grossVolumeM3',7.2);await prop('wall2','grossVolumeM3',2.4);
 await click('Save project');await page.getByRole('status').filter({hasText:'Saved ordinary project files'}).waitFor();
 const node=await saved();assert.equal(node.window3.properties.stationM,5);assert.equal(node.window3.properties.sillM,.75);assert.equal(node.window2.properties.sillM,.9);assert.equal(node.buildingSchedule1.properties.openingCount,3);assert(Math.abs(node.wall1.properties.grossVolumeM3-7.2)<1e-9);assert(Math.abs(node.wall2.properties.grossVolumeM3-2.4)<1e-9);
 assert.equal(node.wall1.properties.type,'Wall 200');assert.equal(node.wall2.properties.thicknessM,.3);assert.deepEqual(node.buildingSchedule1.properties.rowAddresses,['cutOpenings1','door2','window2','window3']);
 await page.reload();await valid();await click('Open project');await page.getByRole('status').filter({hasText:'Opened project folder'}).waitFor();await prop('window3','stationM',5);await prop('window3','sillM',.75);
 console.log('Blank standalone and wall-placed openings, actual cut, independent fill identity, real placement drag, invalid and Undo, shared/local edits, relative station, schedule, saved view/page, exact viewport, folder reopen and Node passed');
}finally{await browser.close()}
