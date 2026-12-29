import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chooseOutput,outputRow} from './output-tree-helpers.mjs';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);page.on('dialog',d=>d.accept());const errors=[];page.on('pageerror',e=>errors.push(e.message));
const click=n=>page.getByRole(['Graph','Script'].includes(n)?'tab':'button',{name:n,exact:true}).click(),valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await(await d).path(),'utf8')};
const row=n=>page.locator('[data-name='+JSON.stringify(n)+'] .entry'),inspect=page.locator('#inspect'),canvas=page.locator('#viewport canvas');
const address=()=>inspect.locator('.output-address').innerText();
const edit=async text=>{await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);await click('Run');await valid()};
const hover=async(x,y)=>{await page.mouse.move(x,y);await page.waitForTimeout(45);return await page.locator('#viewport').getAttribute('data-preselection')};
const pick=async(x,y,alt=false)=>{if(alt)await page.keyboard.down('Alt');try{await page.mouse.click(x,y)}finally{if(alt)await page.keyboard.up('Alt')}};
const scanMembers=async()=>{const box=await canvas.boundingBox(),hits={};
 for(let y=.12;y<.91;y+=.01){const x=box.x+box.width/2,q=box.y+box.height*y,text=await hover(x,q);const m=text?.match(/^(movedCurves\[[01]\]) · curve$/);if(m&&!hits[m[1]])hits[m[1]]=[x,q];if(Object.keys(hits).length===2)break}
 assert.equal(Object.keys(hits).length,2,JSON.stringify(hits));return hits};
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 await row('division').click();assert.equal(await inspect.locator('[data-output-path]').count(),2,'Only root output rows initially');
 assert.equal(await inspect.locator('#inspector-outputs [aria-expanded=true]').count(),0);
 await chooseOutput(page,'surface1');await chooseOutput(page,'cells');const cells=inspect.locator('[data-output-parent='+JSON.stringify(JSON.stringify(['surface1','cells']))+'] > div > div > button[data-output-path]');
 assert(await cells.count()>0);await cells.first().click();assert.match(await address(),/^division\.surface1\.cells\[/);assert.match(await inspect.locator('#inspector-properties').innerText(),/area/i);
 await page.screenshot({path:join(tmpdir(),'bobi-219-facade-inspector.png')});
 await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 const empty=await source(),model=empty.replace('export const display:string[]=[];','export const display:string[]=["curveA","curveB"];')+'\nexport const p1=point(-3,0,0);\nexport const p2=point(3,0,0);\nexport const p3=point(-3,0,4);\nexport const p4=point(3,0,4);\nexport const curveA=line(p1,p2);\nexport const curveB=line(p3,p4);\nexport const offset=vector(12,0,0);\n';
 await edit(model);await row('curveA').click();await row('curveB').click({modifiers:['Control']});assert.deepEqual(JSON.parse(await page.locator('#code').getAttribute('data-selected-addresses')),['curveA','curveB']);await click('Move');const objectName=page.getByLabel('Object name',{exact:true});await objectName.fill('movedCurves');await objectName.press('Tab');await page.getByLabel('Vector',{exact:true}).selectOption('offset');await click('Apply');await valid();
 await row('movedCurves').click();await click('Zoom');await page.waitForTimeout(200);const hits=await scanMembers();
 await pick(...hits['movedCurves[0]']);assert.equal(await address(),'movedCurves[0]');assert.equal(await row('movedCurves').getAttribute('aria-selected'),'true');
 await pick(...hits['movedCurves[1]']);assert.equal(await address(),'movedCurves[1]');assert.equal(await outputRow(page,['1']).getAttribute('aria-current'),'true');
 assert.equal(await page.locator('#code').getAttribute('data-selected-address'),'movedCurves[1]');assert.equal(await page.locator('.cm-selected-binding').getAttribute('title'),'Selected output: movedCurves[1]');
 await outputRow(page,['0']).click();assert.equal(await address(),'movedCurves[0]');assert.match(await page.locator('#viewport .labels .strong').first().innerText(),/movedCurves\[0\]/);
 await click('Graph');assert.equal(await page.locator('[data-node=movedCurves]').getAttribute('data-selected-ref'),'movedCurves[0]');assert((await page.locator('#graph-hint').innerText()).includes('movedCurves[0]'));
 await click('Script');await page.screenshot({path:join(tmpdir(),'bobi-219-moved-inspector.png')});
 await row('movedCurves').click();assert.equal(await address(),'movedCurves');await click('Loft between curves');
 // No modifier is required while a typed command requests an individual curve.
 await pick(...hits['movedCurves[0]']);assert.equal(await page.getByLabel('First curve',{exact:true}).inputValue(),'movedCurves[0]');
 await pick(...hits['movedCurves[1]']);assert.equal(await page.getByLabel('Second curve',{exact:true}).inputValue(),'movedCurves[1]');
 await click('Apply');await valid();assert.match(await source(),/loft\(movedCurves\[0\], movedCurves\[1\]\)/);
 const loftLine=page.locator('.cm-line').filter({hasText:'export const loft1'});await loftLine.getByText('movedCurves',{exact:true}).first().click();await page.waitForTimeout(50);assert.equal(await address(),'movedCurves[0]','Script reference click selects the exact output');
 // Coincident point and curve are independently usable according to the requested type.
 const overlapping=empty.replace('export const display:string[]=[];','export const display:string[]=["start","rail"];')+'\nexport const hiddenPoint=point(0,0,1);\nexport const start=hiddenPoint;\nexport const finish=point(4,0,1);\nexport const hiddenRail=line(start,finish);\nexport const rail=hiddenRail;\n';
 await edit(overlapping);
 await row('start').click();await click('Zoom');await page.waitForTimeout(150);
 let box=await canvas.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 for(let pass=0;pass<2;pass++){
  if(pass){await page.mouse.move(x,y);await page.mouse.wheel(0,550);await page.waitForTimeout(160)}
  await page.keyboard.press('Escape');await pick(x+3,y,true);assert.equal(await address(),'rail');await row('rail').click();await page.keyboard.press('Escape');await pick(x+3,y);assert.equal(await address(),'start');await click('Line to vector');assert.match(await hover(x+3,y),/^rail · curve$/);await pick(x+3,y);assert.equal(await page.getByLabel('Line',{exact:true}).inputValue(),'rail');await page.locator('#command-form').getByRole('button',{name:'Cancel',exact:true}).click();
  await row('rail').click();await click('Line through points');await pick(x+3,y);assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'start','Saved-visible point alias wins over hidden one');await page.locator('#command-form').getByRole('button',{name:'Cancel',exact:true}).click();
  await row('rail').click();await click('Show inputs');await row('start').click();await click('Line through points');assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'start');
  await click('Pick Start');await pick(x+3,y);assert.equal(await page.getByLabel('Start',{exact:true}).inputValue(),'start');await page.locator('#command-form').getByRole('button',{name:'Cancel',exact:true}).click();await page.keyboard.press('Escape');
 }
 assert.deepEqual(errors,[]);console.log('Exact result/member, nested Inspector and graph/source synchronization, typed overlap at two zooms and input exploration passed');
}finally{await browser.close()}
