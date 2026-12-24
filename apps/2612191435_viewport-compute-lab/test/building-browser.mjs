import {targetOnly,sourceHistory} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('building',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:/Valid executable project/}).waitFor();
const row=n=>page.locator('[data-name="'+n+'"] .entry'),form=page.locator('#command-form'),inspect=page.locator('#inspect');
const field=async(label,value,host=form)=>{const el=host.getByLabel(label,{exact:true});await el.fill(String(value));await el.press('Tab')};
const apply=async()=>{await form.getByRole('button',{name:'Apply',exact:true}).click();await valid()};
const create=async(name,values={},refs={})=>{await click(name);for(const [k,v] of Object.entries(values))await field(k,v);for(const [k,v] of Object.entries(refs))await form.getByLabel(k,{exact:true}).selectOption(v);await apply();console.log('Created',name)};
const measure=async(name,pattern)=>{await row(name).click();const v=Number((await inspect.textContent()).match(/grossVolumeM3\s*([0-9.e+-]+)/)?.[1]);assert(Math.abs(v-pattern)<1e-9, String(v))};
const saved=async()=>{const files=await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('building'),files={};for await(const item of dir.values())if(item.kind==='file')files[item.name]=await(await item.getFile()).text();return files});const directory=mkdtempSync(join(tmpdir(),'building-run-'));try{for(const [name,text] of Object.entries(files))writeFileSync(join(directory,name),text);const run=spawnSync(process.execPath,['run.ts'],{cwd:directory,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(run.status,0,run.stderr);return JSON.parse(run.stdout)}finally{rmSync(directory,{recursive:true,force:true})}};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 for(const [X,Y,Z] of [[0,0,0],[6,0,0],[6,2,0]])await create('Point',{X,Y,Z});
 await create('Line through points',{}, {Start:'point1',End:'point2'});
 await create('Line through points',{}, {Start:'point2',End:'point3'});
 await create('Level',{Name:'Ground','Elevation (m)':0});
 await create('Level',{Name:'Ceiling','Elevation (m)':3});
 await create('Wall type',{Name:'Wall 200','Thickness (m)':.2});
 await create('Straight wall host',{Name:'Bay'},{Baseline:'line1','Base level':'level1','Top level':'level2',Type:'wallType1'});
 await create('Wall body',{}, {Host:'wallHost1'});
 await create('Straight wall host',{Name:'Return'},{Baseline:'line2','Base level':'level1','Top level':'level2',Type:'wallType1'});
 await create('Wall body',{}, {Host:'wallHost2'});
 await measure('wallBody1',3.6);await measure('wallBody2',1.2);

 // Author hosted requests from blank, using the shared type and host.
 await click('Opening type');await field('Name','Door 1000');await field('Width (m)',1);await field('Height (m)',2.1);await form.getByLabel('Fill',{exact:true}).selectOption('door');await apply();
 await create('Opening type',{Name:'Window 1200','Width (m)':1.2,'Height (m)':1.2},{Fill:'window'});
 await create('Hosted opening request',{Mark:'D-01','Station (m)':1,'Sill (m)':0},{Host:'wallHost1',Type:'openingType1'});
 await create('Hosted opening request',{Mark:'W-01','Station (m)':3,'Sill (m)':.9},{Host:'wallHost1',Type:'openingType2'});
 await create('Hosted opening request',{Mark:'W-02','Station (m)':5,'Sill (m)':.9},{Host:'wallHost1',Type:'openingType2'});
 await click('Resolve wall openings');await form.getByLabel('Host',{exact:true}).selectOption('wallHost1');
 for(let i=1;i<=3;i++)if(await form.getByLabel('Add Opening requests',{exact:true}).locator('option[value=openingRequest'+i+']').count())await form.getByLabel('Add Opening requests',{exact:true}).selectOption('openingRequest'+i);
 await apply();
 const child=async n=>{await chooseOutput(page,n)};
 const wall=async()=>{await row('resolveWall1').click();await child('wall')};
 const nearVolume=async(expected)=>{const v=Number((await inspect.textContent()).match(/netVolumeM3\s*([0-9.e+-]+)/)?.[1]);assert(Math.abs(v-expected)<1e-9,String(v))};
 await wall();await nearVolume(2.604);
 // Saved view hides reference wall and fills, exposing the constructed holes.
 for(const n of ['wallBody1','wallBody2']){await page.getByLabel('Show '+n+' in view',{exact:true}).uncheck();await valid()}
 await row('resolveWall1').click();await child('fills');await inspect.getByLabel('Show resolveWall1.fills in view',{exact:true}).uncheck();await valid();
 await wall();await click('Zoom');await page.waitForTimeout(300);await page.screenshot({path:join(tmpdir(),'bobi-building-holes.png')});
 await row('openingRequest2').click();await field('Station (m)',3.2,inspect);await valid();
 await wall();await nearVolume(2.604);await sourceHistory(page);
 await row('point2').click();await field('X',5,inspect);await page.getByRole('status').filter({hasText:/W-02.*outside host/}).waitFor();
 await wall();await nearVolume(2.604);


 // Replace only the authored placement with an ordinary host-relative expression.
 const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
 const editSource=async text=>{await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);await click('Run');await valid()};
 const beforeRule=await source(),afterRule=beforeRule.replace(/(openingRequest3\s*=\s*openingRequest\([^\n]*?,\s*)5(\s*,\s*0\.9\s*\))/, '$1wallHost1.length-1$2');
 assert.notEqual(beforeRule,afterRule);await editSource(afterRule);
 const fill=async n=>{await row('resolveWall1').click();await child('fills');await child(n)};
 const numProperty=async(name,value)=>{const v=Number((await inspect.textContent()).match(new RegExp(name+'\\s*([0-9.e+-]+)'))?.[1]);assert(Math.abs(v-value)<1e-9,name+': '+v)};
 await row('openingType2').click();await field('Width (m)',1.4,inspect);await valid();
 await fill('W-01');await numProperty('widthM',1.4);await fill('W-02');await numProperty('widthM',1.4);
 await row('openingRequest3').click();assert.match(await inspect.textContent(),/Computed or unsupported expression/);await field('Sill (m)',.75,inspect);await valid();
 await fill('W-01');await numProperty('sillM',.9);await fill('W-02');await numProperty('sillM',.75);
 await row('point2').click();await field('X',7,inspect);await valid();
 await fill('W-01');await numProperty('stationM',3);await fill('W-02');await numProperty('stationM',6);
 await sourceHistory(page);await fill('W-02');await numProperty('stationM',5);
 await create('Building schedule',{'Source binding':'resolveWall1'},{'Resolved wall':'resolveWall1'});
 await row('buildingSchedule1').click();await page.getByRole('row',{name:'Inspect resolveWall1.fills["W-02"]',exact:true}).click();
 assert.equal(await inspect.locator('.output-address').innerText(),'resolveWall1.fills["W-02"]');
 await inspect.getByRole('button',{name:'Inspect resolveWall1',exact:true}).click();
 await inspect.getByRole('button',{name:'Follow Opening requests openingRequest3',exact:true}).click();
 assert.equal(await inspect.getByLabel('Mark',{exact:true}).inputValue(),'W-02');assert.match(await inspect.textContent(),/Computed or unsupported expression/);
 await editSource(await source()+'\nexport const buildCamera=camera("axon");\nexport const buildView=view(["resolveWall1.wall","resolveWall1.fills"],buildCamera,{"resolveWall1/wall":0xc2b7a6,"resolveWall1/fills/W-01":0x78abc6,"resolveWall1/fills/W-02":0x78abc6});\nexport const buildSheet=page("Building study",[{type:"view",ref:"buildView",x:.04,y:.04,w:.92,h:.43},{type:"table",ref:"buildingSchedule1",x:.04,y:.51,w:.92,h:.45}]);\n');
 await row('buildSheet').click();await inspect.getByRole('button',{name:'Open page',exact:true}).click();
 await page.locator('#review').getByRole('row',{name:'Inspect resolveWall1.fills["W-02"]',exact:true}).click();
 assert.equal(await inspect.locator('.output-address').innerText(),'resolveWall1.fills["W-02"]');
 await page.screenshot({path:join(tmpdir(),'bobi-building-schedule.png')});
 await row('buildView').click();await inspect.getByRole('button',{name:'Open view',exact:true}).click();await fill('W-02');await targetOnly(page);await click('Zoom');await page.waitForTimeout(250);
 const box=await page.locator('#viewport canvas').boundingBox();await page.keyboard.down('Alt');await page.mouse.click(box.x+box.width/2,box.y+box.height/2);await page.keyboard.up('Alt');
 assert.equal(await inspect.locator('.output-address').innerText(),'resolveWall1.fills["W-02"]');
 await click('Exit Edit (Tab)');

 await row('level2').click();await field('Elevation (m)',4,inspect);await valid();
 await measure('wallBody1',4.8);
 await row('wallType1').click();await field('Thickness (m)',.3,inspect);await valid();
 await measure('wallBody1',7.2);await measure('wallBody2',2.4);
 await click('Save project');await page.getByRole('status').filter({hasText:'Saved ordinary project files'}).waitFor();
 const node=await saved();const bay=node.resolveWall1.members;const fills=bay.find(m=>m.id==='fills').members;assert.equal(fills.find(m=>m.id==='W-02').properties.stationM,5);assert.equal(fills.find(m=>m.id==='W-02').properties.sillM,.75);assert.equal(fills.find(m=>m.id==='W-01').properties.sillM,.9);assert.equal(node.buildingSchedule1.properties.openingCount,3);assert(Math.abs(node.wallBody1.properties.grossVolumeM3-7.2)<1e-9);assert(Math.abs(node.wallBody2.properties.grossVolumeM3-2.4)<1e-9);
 assert.equal(node.wallHost1.properties.type,'Wall 200');assert.equal(node.wallHost2.properties.thicknessM,.3);
 await page.reload();await valid();await click('Open project');await page.getByRole('status').filter({hasText:'Opened project folder'}).waitFor();await fill('W-02');await numProperty('stationM',5);await numProperty('sillM',.75);
 console.log('Blank wall hosts, exact openings, shared/local edits, host-relative expression, schedule navigation, saved view/page, viewport pick, Undo, folder reopen and independent Node evaluation passed');
}finally{await browser.close()}
