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
 const child=async n=>{await inspect.getByRole('button',{name:'Choose child',exact:true}).click();await inspect.locator('.child-options').getByRole('button',{name:n,exact:true}).click()};
 const wall=async()=>{await row('resolveWall1').click();await child('wall')};
 const nearVolume=async(expected)=>{const v=Number((await inspect.textContent()).match(/netVolumeM3\s*([0-9.e+-]+)/)?.[1]);assert(Math.abs(v-expected)<1e-9,String(v))};
 await wall();await nearVolume(2.604);
 // Saved view hides reference wall and fills, exposing the constructed holes.
 for(const n of ['wallBody1','wallBody2']){await page.getByLabel('Show '+n+' in view',{exact:true}).uncheck();await valid()}
 await row('resolveWall1').click();await child('fills');await inspect.getByLabel('Show resolveWall1.fills in view',{exact:true}).uncheck();await valid();
 await wall();await click('Zoom');await page.waitForTimeout(300);await page.screenshot({path:join(tmpdir(),'bobi-building-holes.png')});
 await row('openingRequest2').click();await field('Station (m)',3.2,inspect);await valid();
 await wall();await nearVolume(2.604);await click('Undo');await valid();
 await row('point2').click();await field('X',5,inspect);await page.getByRole('status').filter({hasText:/W-02.*outside host/}).waitFor();
 await wall();await nearVolume(2.604);

 await row('level2').click();await field('Elevation (m)',4,inspect);await valid();
 await measure('wallBody1',4.8);
 await row('wallType1').click();await field('Thickness (m)',.3,inspect);await valid();
 await measure('wallBody1',7.2);await measure('wallBody2',2.4);
 await click('Save project');await page.getByRole('status').filter({hasText:'Saved ordinary project files'}).waitFor();
 const node=await saved();assert(Math.abs(node.wallBody1.properties.grossVolumeM3-7.2)<1e-9);assert(Math.abs(node.wallBody2.properties.grossVolumeM3-2.4)<1e-9);
 assert.equal(node.wallHost1.properties.type,'Wall 200');assert.equal(node.wallHost2.properties.thicknessM,.3);
 console.log('Blank wall hosts, shared type/level edits, correct quantities and independently saved Node evaluation passed');
}finally{await browser.close()}
