import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {PerspectiveCamera,Vector3} from 'three';
const edge=process.platform==='win32' ? process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe' : '';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || (existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:800},acceptDownloads:true});
page.setDefaultTimeout(9000); const errors=[];page.on('pageerror',e=>errors.push(e.message));
const url=process.argv[2] || 'http://127.0.0.1:4357/';
const cmd=async text=>{if(!await page.locator('#palette').isVisible())await page.getByRole('button',{name:'Commands',exact:true}).click();await page.locator('#choices').getByRole('button',{name:text,exact:false}).click();};
const input=(name,value)=>page.getByLabel('Command input '+name,{exact:true}).selectOption(value);
const apply=()=>page.locator('#command-form').getByRole('button',{name:'Apply',exact:true}).click();
const entry=async name=>page.getByRole('option',{name:new RegExp('^'+name+' ')}).click();
const doc=async()=>page.locator('.cm-content').innerText();
async function pickPoint(p,facade=false){
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const b=await page.locator('#viewport canvas').boundingBox();
  const camera=new PerspectiveCamera(43,b.width/b.height,0.05,1200);
  camera.position.set(...(facade?[5.7,4.7,10.8]:[6.7,5,10.4]));camera.lookAt(0,facade?1.75:1.4,0);camera.updateMatrixWorld();
  const q=new Vector3(...p).project(camera);
  await page.mouse.click(b.x+(1+q.x)*b.width/2,b.y+(1-q.y)*b.height/2);
}
async function dragX(p) {
  const facade=false;
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const b=await page.locator('#viewport canvas').boundingBox();
  const camera=new PerspectiveCamera(43,b.width/b.height,0.05,1200);
  camera.position.set(...(facade?[5.7,4.7,10.8]:[6.7,5,10.4]));camera.lookAt(0,facade?1.75:1.4,0);camera.updateMatrixWorld();
  const origin=new Vector3(...p);
  const gizmoSize=origin.distanceTo(camera.position)*1.9*Math.tan(Math.PI*43/360)*0.67/4;
  function screen(dx){const q=origin.clone().add(new Vector3(dx,0,0)).project(camera);return [b.x+(1+q.x)*b.width/2,b.y+(1-q.y)*b.height/2];}
  const a=screen(gizmoSize*0.39),end=screen(gizmoSize*0.39+0.6);
  await page.mouse.move(...a);await page.mouse.down();await page.mouse.move(...end,{steps:8});await page.mouse.up();
}

try{
  await page.goto(url);await page.getByRole('combobox',{name:'Demo',exact:true}).selectOption('lines');await page.getByText('Valid model',{exact:false}).waitFor();
  await page.locator('#viewport canvas').waitFor();
  await page.getByRole('button',{name:'Source',exact:true}).click();
  await entry('span');
  await page.getByRole('button',{name:'Pick source for End',exact:true}).click();
  await pickPoint([1,0.55,2.3]);
  assert.match(await doc(),/line\(A, \/\* shared end \*\/ D\)/);
  assert.match(await doc(),/brace = line\(C, B\)/);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  assert.match(await doc(),/line\(A, \/\* shared end \*\/ B\)/);
  await page.getByRole('button',{name:'Redo',exact:true}).click();
  assert.match(await doc(),/line\(A, \/\* shared end \*\/ D\)/);
  await entry('B');
  await page.getByRole('button',{name:'Move point',exact:true}).click();
  const beforeDrag=await doc();
  await dragX([-0.5,2,2]);
  assert.notEqual(await doc(),beforeDrag);
  assert.match(await doc(),/const B = point\(0\.1, 2, 2\)/);
  assert.match(await doc(),/span = line\(A, \/\* shared end \*\/ D\)/);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  assert.equal(await doc(),beforeDrag);

  await entry('span'); await cmd('Line through points');await input('Start','A');await input('End','C');await apply();
  assert.match(await doc(),/const line1 = line\(A, C\);/);
  await cmd('Line from vector');await input('Origin','D');await input('Direction','east');await apply();
  assert.match(await doc(),/const vectorLine1 = vectorLine\(D, east, 2\);/);
  await page.getByRole('button',{name:'Stretch length',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Stretch length',exact:true}).getAttribute('aria-pressed'),'true');
  await entry('seam');assert.equal(await page.getByRole('button',{name:'Move start',exact:true}).count(),0);
  await page.getByRole('button',{name:'Follow First plane wall',exact:true}).click();
  await page.getByRole('button',{name:'Move plane origin',exact:true}).waitFor();
  const source=await doc();
  await page.locator('.cm-content').fill(source.replace('line(A, /* shared end */ D)','line(A, /* shared end */ C)'));
  await entry('span');assert.match(await page.locator('.coordinates').innerText(),/-1, 1.3, 3.6/);
  await page.waitForTimeout(650);
  await page.locator('.cm-content').press('Control+End');
  await page.keyboard.insertText('\nconst invalid =');
  await page.getByText('Last valid scene',{exact:false}).waitFor();
  assert.equal(await page.getByRole('button',{name:'Pick source for End',exact:true}).isDisabled(),true);
  await page.getByRole('button',{name:'Undo',exact:true}).click();
  await page.getByText('Valid model',{exact:false}).waitFor();
  const pending=page.waitForEvent('download');await cmd('Download model source');
  const download=await pending; const portable=await readFile(await download.path(),'utf8');
  assert.match(portable,/line\(A, \/\* shared end \*\/ C\)/);
  await page.reload();await page.getByText('Valid model',{exact:false}).waitFor();
  await page.locator('#open-file').setInputFiles({name:'test-model.ts',mimeType:'text/plain',buffer:Buffer.from(portable)});
  await entry('span');assert.match(await page.locator('.coordinates').innerText(),/-1, 1.3, 3.6/);
  if(process.env.LAB_SCREENSHOT){await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/lines.png'});}
  await page.getByRole('combobox',{name:'Demo'}).selectOption('facade');
  await page.getByRole('button',{name:'Source',exact:true}).click();
  await page.getByText('18 panels · one shared depth rule').waitFor();
  await page.getByRole('button',{name:'Follow Grid cells',exact:true}).click();
  const columns=page.getByRole('spinbutton',{name:'Columns',exact:true});
  await columns.fill('4');await columns.press('Enter');
  await entry('panels');await page.getByText('12 panels · one shared depth rule').waitFor();
  await page.getByRole('button',{name:'New depth field…',exact:true}).click();
  await page.getByRole('button',{name:'Distance field Depth field',exact:true}).click();
  await page.getByRole('button',{name:'Pick command input Attractor',exact:true}).click();
  await pickPoint([-1.8,1.2,3.1],true);await apply();
  assert.match(await doc(),/distanceField1 = distanceField\(attractorA,/);
  assert.match(await doc(),/panelize\(cells, \/\* shared depth \*\/ distanceField1\)/);
  await pickPoint([-3,0.6,0.86],true);
  const readout=page.locator('.cell-readout');await readout.waitFor();
  const depthBefore=await readout.innerText();
  await page.getByRole('button',{name:'Follow Depth distanceField1',exact:true}).click();
  await page.getByRole('button',{name:'Pick source for Attractor',exact:true}).click();
  await pickPoint([2.1,2.5,2.7],true);
  assert.match(await doc(),/distanceField1 = distanceField\(attractorB,/);
  await pickPoint([-3,0.6,0.86],true);
  await readout.waitFor();assert.notEqual(await readout.innerText(),depthBefore);
  await page.getByRole('button',{name:'New depth field…',exact:true}).click();
  await page.getByRole('button',{name:'Local U gradient Depth field',exact:true}).click();await apply();
  assert.match(await doc(),/panelize\(cells, \/\* shared depth \*\/ gradientField1\)/);
  await page.locator('.cm-content').fill((await doc()).replace('shared depth */ gradientField1','shared depth */ distanceField1'));
  await page.getByText('distanceField1 · world-space distance', {exact:true}).waitFor();
  const b=page.waitForEvent('download');await cmd('Download model source');
  const portableFacade=await readFile(await (await b).path(),'utf8');
  await page.reload();await page.getByText('Valid model',{exact:false}).waitFor();
  await page.locator('#open-file').setInputFiles({name:'facade.ts',mimeType:'text/plain',buffer:Buffer.from(portableFacade)});
  await entry('panels');await page.getByText('12 panels · one shared depth rule').waitFor();
  await page.getByText('distanceField1 · world-space distance',{exact:true}).waitFor();
  if(process.env.LAB_SCREENSHOT){await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/facade.png'});}
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Source',exact:true}).click();
  await page.locator('#viewport canvas').waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);

  assert.deepEqual(errors,[]);
  console.log('Browser passed: 3D input pick, both construction commands, source round-trip, undo, diagnostics, portable reload, façade field authoring and mobile layout.');
}finally{await browser.close();}
