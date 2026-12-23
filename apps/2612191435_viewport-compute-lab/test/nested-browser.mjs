
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(15000);page.on('dialog',d=>d.accept());
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const valid=()=>page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const d=page.waitForEvent('download');await click('Download file');return readFileSync(await (await d).path(),'utf8')};
const option=n=>page.getByRole('option',{name:n,exact:true});
try{
 await page.goto(process.argv[2]||'http://127.0.0.1:4383/');await valid();
 const child=async name=>{await page.getByRole('button',{name:'Choose child',exact:true}).click();await page.locator('.child-options').getByRole('button',{name,exact:true}).click()};
 await option('division record').click();await child('surface1');await child('edges');await child('U/b0/d0/b0/d1');
 await click('Move');await page.getByLabel('Vector',{exact:true}).selectOption('trVector');await click('Apply');await valid();assert((await source()).includes('division.surface1.edges["U/b0/d0/b0/d1"]'));
 await click('Undo');await valid();await click('New project');await page.getByRole('status').filter({hasText:'New executable project'}).waitFor();
 let text=await source();text=text.replace('export const display:string[]=[];', 'export const display:string[]=["curveA","curveB"];');
 text+='\nexport const p1=point(-3,0,0);\nexport const p2=point(3,0,0);\nexport const p3=point(-3,0,4);\nexport const p4=point(3,0,4);\nexport const curveA=line(p1,p2);\nexport const curveB=line(p3,p4);\nexport const offset=vector(12,0,0);\n';
 await page.locator('.cm-content').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);await click('Run');await valid();
 await option('curveA curve').click();await option('curveB curve').click({modifiers:['Control']});
 await click('Move');await page.getByLabel('Vector',{exact:true}).selectOption('offset');await click('Apply');await valid();
 assert.match(await source(),/move\(\[curveA, curveB\], offset\)/);
 await click('Zoom');await page.waitForTimeout(300);
 await click('Loft between curves');await page.waitForTimeout(300);
 
 const c=await page.locator('#viewport canvas').boundingBox();console.log(c);
 // Camera was fitted to the two moved curves; their projected midpoint lies around x=centre.
 for(let y=.18;y<.83;y+=.015){
  await page.mouse.click(c.x+c.width/2,c.y+c.height*y);
  if((await page.locator('#pickbar').innerText()).includes('Second curve')){console.log('first',y,await page.getByLabel('First curve',{exact:true}).inputValue());break}
 }
 const first=await page.getByLabel('First curve',{exact:true}).inputValue();assert.match(first,/^move1\[[01]\]$/);
 // Find other line, avoiding re-picking the first in this pass.
 let second='';
 for(let y=.8;y>.17;y-=.015){
  await page.mouse.click(c.x+c.width/2,c.y+c.height*y);
  second=await page.getByLabel('Second curve',{exact:true}).inputValue();
  if(second&&second!==first)break;
  if(second===first){await page.getByRole('button',{name:'Pick Second curve',exact:true}).click();second=''}
 }
 assert.match(second,/^move1\[[01]\]$/);assert.notEqual(first,second);
 await click('Apply');await valid();assert.match(await source(),/loft\(move1\[[01]\], move1\[[01]\]\)/);
 const project=await source();const dir=mkdtempSync(join(tmpdir(),'nested-browser-'));try{cpSync(new URL('../portable-project/',import.meta.url),dir,{recursive:true});writeFileSync(join(dir,'project.ts'),project);const external=spawnSync(process.execPath,['run.ts'],{cwd:dir,encoding:'utf8'});assert.equal(external.status,0,external.stderr);assert.equal(JSON.parse(external.stdout).loft1.kind,'surface')}finally{rmSync(dir,{recursive:true,force:true})}
 await click('Undo');await valid();assert(!/export const loft1/.test(await source()));console.log('nested viewport Move -> Loft passed');
}finally{await browser.close()}

