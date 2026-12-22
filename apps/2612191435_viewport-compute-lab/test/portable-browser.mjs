import assert from 'node:assert/strict';
import {existsSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
const edge=process.platform==='win32'?process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe':'';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:850}});page.setDefaultTimeout(20000);
page.on('dialog',d=>d.accept());
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('project-folder-test',{create:true})}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const valid=()=>page.getByRole('status').filter({hasText:/Valid executable project|Opened project archive/}).waitFor();
const select=(name)=>page.getByRole('option',{name,exact:true}).click();
const click=(name)=>page.getByRole('button',{name,exact:true}).click();
const child=async(name)=>{await page.locator('#inspect').getByRole('button',{name:'Choose child',exact:true}).click();await page.locator('#inspect .child-options').getByRole('button',{name,exact:true}).click()};
const source=async()=>{const pending=page.waitForEvent('download');await click('Download file');return readFileSync(await (await pending).path(),'utf8')};
const field=async(label,value)=>{const input=page.locator('#inspect').getByLabel(label,{exact:true});await input.fill(value);await input.press('Tab');await valid()};
try{
 await page.goto(new URL('./',process.argv[2]||'http://127.0.0.1:4382/').href);await valid();
 await select('A point');await page.getByRole('option',{name:'B point',exact:true}).click({modifiers:['Control']});
 assert((await page.locator('#inspect h2').textContent()).includes('2 selected'));
 // Z-up and additive Move can accept multiple previously selected results.
 await select('A point');await page.getByRole('option',{name:'C point',exact:true}).click({modifiers:['Control']});
 await click('Move');assert(await page.getByLabel('Objects A',{exact:true}).isChecked());assert(await page.getByLabel('Objects C',{exact:true}).isChecked());
 await page.locator('#inspect').getByLabel('Vector',{exact:true}).selectOption('trVector');await click('Apply');await valid();
 assert.match(await source(),/move\(\[A, C\], trVector\)/);
 await click('Undo');await valid();await select('A point');await page.getByRole('option',{name:'B point',exact:true}).click({modifiers:['Control']});
 const baseline=await source();await field('X','-1');assert((await source()).includes('A = point(-1,0,0)'));assert((await source()).includes('B = point(-1,-0.7,0)'));await click('Undo');await valid();assert.equal(await source(),baseline);
 await click('Isolate');assert(await page.getByText('Isolation active',{exact:true}).isVisible());await click('Zoom');await click('Exit isolation');assert.equal(await source(),baseline);
 await page.keyboard.press('Escape');assert.equal(await page.locator('#entry-list [aria-selected=true]').count(),0);await page.keyboard.press('f');
 await select('panels collection');await child('middle/right');
 assert((await page.locator('#inspect').textContent()).includes('depthMm 200'));
 const before=await source();
 await field('Depth override (mm)','350');
 assert((await source()).includes('makePanels(cells,200,{"middle/right":350})'));
 assert.equal((await source()).replace('makePanels(cells,200,{"middle/right":350})','makePanels(cells,200,{})'),before);
 await click('Undo');await valid();assert.equal(await source(),before);
 await click('Redo');await valid();assert((await source()).includes('"middle/right":350'));
 await select('analysis table');assert((await page.locator('#inspect').textContent()).includes('totalDepthMm 550'));
 // New command: compatible point selection, then ground pick.
 await click('Line through points');await select('A point');
 assert((await page.locator('#pickbar').innerText()).includes('End'));
 const b=await page.locator('#viewport canvas').boundingBox();
 await page.mouse.click(b.x+b.width*.74,b.y+b.height*.8);
 await page.waitForFunction(()=>/All required|Preview ready/.test(document.querySelector('#pickbar')?.textContent??''));
 const original=await source();await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();assert.equal(await source(),original);
 await click('Apply');await valid();assert.match(await source(),/export const point\d+ = point\(/);assert.match(await source(),/export const line\d+ = line\(A, point\d+\)/);
 const created=await source();
 await page.locator('#inspect').getByLabel('End',{exact:true}).selectOption('C');await valid();assert.match(await source(),/export const line\d+ = line\(A, C\)/);
 await click('Undo');await valid();assert.equal(await source(),created);
 await click('Undo');await valid();assert.equal(await source(),original);
 await click('Redo');await valid();assert.equal(await source(),created);
 await select('upper curve');assert.equal(await page.getByRole('button',{name:'Move point',exact:true}).count(),0);await click('Follow First plane');assert((await page.locator('#inspect h2').innerText()).includes('upperPlane'));
 // A second loft may take both compatible curves.
 await click('Loft between curves');await select('lower curve');await select('upper curve');await click('Apply');await valid();assert.match(await source(),/loft\(lower, upper\)/);
 // Stable keys survive a guide movement; removal reports the now-invalid exception.
 await select('cells collection');
 await field('Guide middle position','0.6');
 await select('panels collection');await child('middle/right');assert((await page.locator('#inspect').textContent()).includes('depthMm 350'));
 await select('cells collection');await page.getByTitle('Remove guide middle').click();await valid();
 await select('panels collection');assert((await page.locator('#inspect').textContent()).includes('middle/right'));
 await click('Undo');await valid();
 // Live motion must evaluate before pointer-up, with one undoable source commit.
 await select('attractor point');await click('Zoom');await click('Move point');await page.waitForTimeout(300);
 const dragBase=await source();let dragged=false;
 for(const dx of [24,36,48,58]){
  await select('attractor point');await click('Zoom');await click('Move point');await page.waitForTimeout(150);
  const cb=await page.locator('#viewport canvas').boundingBox(),cx=cb.x+cb.width/2,cy=cb.y+cb.height/2;
  await page.mouse.move(cx+dx,cy);await page.mouse.down();await page.mouse.move(cx+dx+45,cy,{steps:8});
  try{await page.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2500});dragged=true;}
  catch{}
  await page.mouse.up();
  if(dragged){await valid();assert.notEqual(await source(),dragBase);await click('Undo');await valid();assert.equal(await source(),dragBase);break}
 }
 assert(dragged,'expected the point gizmo to produce live preview before release');
 await page.keyboard.press('Escape');await click('Zoom');await page.waitForTimeout(300);
 const idleA=await page.locator('#viewport canvas').screenshot();await page.waitForTimeout(300);const idleB=await page.locator('#viewport canvas').screenshot();assert(idleA.equals(idleB),'idle canvas should remain pixel-stable');
 // Named guide sets allow add/remove and edit positions directly.
 await select('bays baySet');const guideBase=await source();
 await page.locator('#inspect').getByRole('button',{name:'Add guide',exact:true}).click();await valid();
 assert.match((await source()).split("\n").find(l=>l.includes("const bays=")),/bayGuide\d+/);
 await click('Undo');await valid();assert.equal(await source(),guideBase);
 await select('bays baySet');await page.getByTitle('Remove guide b1',{exact:true}).click();await valid();assert.match((await source()).split("\n").find(l=>l.includes("const bays=")),/bayGuides\(\[b0, b2, b3,/);
 await click('Undo');await valid();assert.equal(await source(),guideBase);
 // Keyboard confirm, syntax and Lucide icons.
 assert(await page.locator('#choices button svg').count()>20);
 await click('Point');await page.locator('#inspect').getByLabel('X',{exact:true}).fill('123');await page.locator('#inspect').getByLabel('X',{exact:true}).press('Enter');await valid();
 assert.match(await source(),/point\(123, 0, 0\)/);await click('Undo');await valid();
 // Compact definition Explorer; traverse real containment, then create a source-backed reference.
 await select('nestedPanels collection');assert.equal(await page.locator('#entry-list .portable-member').count(),0);
 await child('Module A');await child('middle/right');await click('Isolate');await click('Zoom');await page.waitForTimeout(150);
 const memberBox=await page.locator('#viewport canvas').boundingBox();await page.mouse.click(memberBox.x+memberBox.width/2,memberBox.y+memberBox.height/2);
 assert.equal(await page.locator('#inspect h2').innerText(),'middle/right');
 assert((await page.getByLabel('Containment').innerText()).includes('Module A'));await click('Exit isolation');
 await click('Pick members');assert((await page.locator('#inspect').innerText()).includes('Module A / middle/right'));await click('Apply');await valid();
 assert.match(await source(),/pickMembers\(nestedPanels, \[\["Module A","middle\/right"\]\]\)/);
 await click('Move');await page.locator('#inspect').getByLabel('Vector',{exact:true}).selectOption('trVector');await click('Apply');await valid();
 assert.match(await source(),/move\(\[pickMembers\d+\], trVector\)/);await click('Undo');await valid();await click('Undo');await valid();
 await select('nestedPanels collection');await child('Module A');await child('left/middle');
 await page.getByLabel('Containment').getByRole('button',{name:'Module A',exact:true}).click();assert.equal(await page.locator('#inspect h2').innerText(),'Module A');
 await page.getByLabel('Containment').getByRole('button',{name:'nestedPanels',exact:true}).click();assert.equal(await page.locator('#inspect h2').innerText(),'nestedPanels');
 // Full 12-bay nested assembly: generated component and its producing function.
 await select('assembly collection');await child('F/b6/b7/d0/d1');await child('frame');await child('left');await child('fixing1');
 assert((await page.getByLabel('Containment').innerText()).includes('frame'));
 await page.getByLabel('Containment').getByRole('button',{name:'F/b6/b7/d0/d1',exact:true}).click();
 await page.getByRole('button',{name:'Follow modules',exact:true}).click();await field('Depth override (mm)','180');
 assert.match(await source(),/"F\/b6\/b7\/d0\/d1":180/);await click('Undo');await valid();
 await page.getByLabel('Active representation').selectOption('facadeSchedulePage');await page.locator('#review table').waitFor();assert.equal(await page.locator('#review table tbody tr').count(),21);
 await page.getByLabel('Active representation').selectOption('');
 // Download, external execution, and reopen the same source archive.
 const dPromise=page.waitForEvent('download');await click('Download project');const download=await dPromise;const path=await download.path();assert(path);
 const bundle=JSON.parse(readFileSync(path,'utf8')),dir=mkdtempSync(join(tmpdir(),'lab-browser-check-'));
 try{for(const [name,text] of Object.entries(bundle.files))writeFileSync(join(dir,name),text);const run=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(run.status,0,run.stderr);assert.deepEqual(JSON.parse(run.stdout).panels.members.map(m=>m.properties.depthMm),[200,350])}finally{rmSync(dir,{recursive:true,force:true})}
 await page.locator('#open-file').setInputFiles({name:'compute-project.json',mimeType:'application/json',buffer:readFileSync(path)});await page.getByRole('status').filter({hasText:'Opened project archive'}).waitFor();await select('panels collection');await child('middle/right');assert((await page.locator('#inspect').textContent()).includes('depthMm 350'));
 // Generic representation and composition: no facade-specific application path.
 await page.getByLabel('Active representation').selectOption('sheet');
 await page.locator('#review table').waitFor();assert((await page.locator('#review table').innerText()).includes('350'));
 assert.equal(await page.locator('#review svg').count(),2);
 await select('frontCamera camera');await page.locator('#inspect').getByLabel('Preset',{exact:true}).selectOption('axon');await valid();assert((await source()).includes('frontCamera=camera("axon")'));await click('Undo');await valid();
 await select('sheet page');const placement=page.getByRole('button',{name:'Move placement 1',exact:true});const pb=await placement.boundingBox();await page.mouse.move(pb.x+pb.width/2,pb.y+pb.height/2);await page.mouse.down();await page.mouse.move(pb.x+pb.width/2+20,pb.y+pb.height/2+8,{steps:4});await page.mouse.up();await valid();assert(!(await source()).includes('"x":0.04,"y":0.06,"w":0.43'));
 await click('Undo');await valid();await select('sheet page');const resizer=page.getByRole('button',{name:'Resize placement 1',exact:true});const rb=await resizer.boundingBox();await page.mouse.move(rb.x+rb.width/2,rb.y+rb.height/2);await page.mouse.down();await page.mouse.move(rb.x+rb.width/2-15,rb.y+rb.height/2-10,{steps:4});await page.mouse.up();await valid();assert(!(await source()).includes('"x":0.04,"y":0.06,"w":0.43,"h":0.48'));
 await click('Undo');await valid();await select('sheet page');await field('Placement 1 x','0.08');assert((await source()).includes('"x":0.08'));
 await page.getByLabel('Active representation').selectOption('depthView');
 await select('panels collection');await page.getByLabel('Show panels in view',{exact:true}).uncheck();await valid();assert((await source()).includes('depthView = view([]'));
 await select('analysis table');assert((await page.locator('#inspect').textContent()).includes('totalDepthMm 550'));assert((await source()).includes('assemblyView = view(["lower","upper","panels"]'));
 await page.getByLabel('Active representation').selectOption('');
 await click('View');await page.locator('#inspect').getByLabel('Displayed objects panels',{exact:true}).check();await page.locator('#inspect').getByLabel('Camera',{exact:true}).selectOption('frontCamera');await click('Apply');await valid();
 await click('Open view');assert.equal(await page.getByLabel('Active representation').inputValue(),'view1');
 await click('Page');await page.locator('#inspect').getByLabel('Title',{exact:true}).fill('Second sheet');await page.locator('#inspect').getByLabel('Title',{exact:true}).press('Tab');
 await click('Add view placement');await page.locator('#inspect').getByLabel('Placement 1 reference',{exact:true}).selectOption('view1');
 await click('Add table placement');await page.getByRole('status').filter({hasText:'Preview only'}).waitFor();assert((await page.locator('#review h2').innerText()).includes('Second sheet'));
 await click('Apply');await valid();await click('Open page');assert.equal(await page.getByLabel('Active representation').inputValue(),'page1');assert.equal(await page.locator('#review .portable-sheet-item').count(),2);
 const save2=page.waitForEvent('download');await click('Download project');const saved=await (await save2).path();assert(saved);const b2=JSON.parse(readFileSync(saved,'utf8')),dir2=mkdtempSync(join(tmpdir(),'lab-page-check-'));
 try{for(const [name,text] of Object.entries(b2.files))writeFileSync(join(dir2,name),text);const run=spawnSync(process.execPath,['run.ts'],{cwd:dir2,encoding:'utf8',maxBuffer:64*1024*1024});assert.equal(run.status,0,run.stderr);const values=JSON.parse(run.stdout);assert.deepEqual(values.view1.properties.objects,['panels']);assert.equal(values.page1.properties.title,'Second sheet');assert.equal(values.page1.properties.items.length,2);assert.equal(values.analysis.properties.totalDepthMm,550)}finally{rmSync(dir2,{recursive:true,force:true})}
 await page.locator('#open-file').setInputFiles({name:'compute-project.json',mimeType:'application/json',buffer:readFileSync(saved)});await page.getByRole('status').filter({hasText:'Opened project archive'}).waitFor();await page.getByLabel('Active representation').selectOption('page1');assert.equal(await page.locator('#review .portable-sheet-item').count(),2);
 await page.getByLabel('Active representation').selectOption('');

 const noDescriptors=(await source()).replace('...panelCommands,','');await page.locator('.cm-content').fill(noDescriptors);await click('Run');await valid();await select('panels collection');await child('middle/right');assert.equal(await page.getByLabel('Depth override (mm)',{exact:true}).count(),0);
 // Explicit folder sync uses browser File System handles (OPFS stands in for the native picker).
 await click('Save folder');await page.getByRole('status').filter({hasText:'Saved ordinary project files'}).waitFor();
 const diskRead=()=>page.evaluate(async()=>{const root=await navigator.storage.getDirectory();const dir=await root.getDirectoryHandle('project-folder-test');return (await (await dir.getFileHandle('project.ts')).getFile()).text()});
 const diskWrite=async(name,text)=>page.evaluate(async({name,text})=>{const root=await navigator.storage.getDirectory();const dir=await root.getDirectoryHandle('project-folder-test');const handle=await dir.getFileHandle(name,{create:true});const w=await handle.createWritable();await w.write(text);await w.close()},{name,text});
 await diskWrite('unrelated.txt','untouched');
 await select('A point');await field('X','-2.3');await click('Sync with folder');await page.getByRole('status').filter({hasText:'Pushed project files'}).waitFor();assert((await diskRead()).includes('A = point(-2.3,0,0)'));
 await diskWrite('project.ts',(await diskRead()).replace('B = point(0,-0.7,0)','B = point(0,-1.1,0)'));await click('Sync with folder');await page.getByRole('status').filter({hasText:'Pulled project files'}).waitFor();assert((await source()).includes('B = point(0,-1.1,0)'));
 await select('A point');await field('X','-2.4');await diskWrite('project.ts',(await diskRead()).replace('B = point(0,-1.1,0)','B = point(0,-1.2,0)'));await click('Sync with folder');await page.getByRole('dialog').getByRole('button',{name:'Cancel',exact:true}).click();assert((await diskRead()).includes('B = point(0,-1.2,0)'));
 await click('Sync with folder');await click('Push app changes');await page.getByRole('status').filter({hasText:'Pushed project files'}).waitFor();assert((await diskRead()).includes('A = point(-2.4,0,0)'));assert((await diskRead()).includes('B = point(0,-1.1,0)'));
 await select('A point');await field('X','-2.5');await diskWrite('project.ts',(await diskRead()).replace('B = point(0,-1.1,0)','B = point(0,-1.3,0)'));await click('Sync with folder');await click('Pull folder changes');await page.getByRole('status').filter({hasText:'Pulled project files'}).waitFor();assert((await source()).includes('B = point(0,-1.3,0)'));assert((await source()).includes('A = point(-2.4,0,0)'));
 const savedSource=await source();await diskWrite('project.ts','export const broken = nope(');await click('Sync with folder');await page.getByRole('status').filter({hasText:'Sync failed'}).waitFor();assert.equal(await source(),savedSource);await diskWrite('project.ts',savedSource);
 await page.reload();await valid();await click('Open project');await page.getByRole('status').filter({hasText:'Opened project folder'}).waitFor();assert.equal(await source(),savedSource);assert.equal(await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('project-folder-test');return (await(await dir.getFileHandle('unrelated.txt')).getFile()).text()}),'untouched');
 await page.setViewportSize({width:390,height:844});await click('Source');assert(await page.locator('#viewport canvas').isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(errors.length,0,errors.join('\n'));console.log('Portable browser: source-only override, history, compatible picking, preview/apply, dependency navigation, guide identity, external run, save/reopen, descriptor-free read-only, mobile layout.');
}finally{await browser.close()}

