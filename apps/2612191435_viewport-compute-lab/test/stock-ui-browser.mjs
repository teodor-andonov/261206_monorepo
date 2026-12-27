import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
await page.addInitScript(()=>{window.showDirectoryPicker=async()=>{const root=await navigator.storage.getDirectory();return root.getDirectoryHandle('stock-ui-test',{create:true})}});
const click=n=>page.getByRole('button',{name:n,exact:true}).click();
const status=s=>page.getByRole('status').filter({hasText:s}).waitFor();
const select=n=>page.getByRole('option',{name:n,exact:true}).click();
const url=process.argv[2]||'http://127.0.0.1:4383/';
try{
 await page.goto(url);await status('Valid executable project');
 // Stock UI styles, not merely component names: all controls use registry slots.
 for(const slot of ['button','input','checkbox','native-select','tabs','resizable-panel','resizable-handle'])assert(await page.locator('[data-slot="'+slot+'"]').count(),slot);
 assert.equal(await page.locator('#app button:not([data-slot]),#app select:not([data-slot])').count(),0);assert(await page.locator('#inspector-outputs button[data-slot=button][data-output-path]').count());
 const light=await page.locator('#run').evaluate(e=>getComputedStyle(e).backgroundColor);assert.match(light,/oklch/);assert.equal(await page.locator('#run').evaluate(e=>getComputedStyle(e).fontFamily.includes('Geist')),true);
 await select('bays record');assert(await page.locator('[data-slot=table]').count());
 await page.getByRole('tab',{name:'Graph',exact:true}).click();assert(await page.locator('.graph-node[data-slot=card]').count());assert(await page.locator('.graph-port[data-slot=button]').count());await page.getByRole('tab',{name:'Script',exact:true}).click();
 await page.getByLabel('Active representation',{exact:true}).selectOption('facadeSchedulePage');assert.equal(await page.locator('#review table[data-slot=table] tbody tr').count(),21);assert(await page.locator('.portable-sheet-item[data-slot=card]').count());await page.getByLabel('Active representation',{exact:true}).selectOption('');
 await click('Save project');await status('Saved ordinary project files');await select('A point');const f=page.getByLabel('X',{exact:true});await f.fill('-2.5');await f.press('Tab');await status('Valid executable project');
 await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('stock-ui-test');const h=await dir.getFileHandle('project.ts');const source=await(await h.getFile()).text();const w=await h.createWritable();await w.write(source.replace('B = point(0,-0.7,0)','B = point(0,-1.2,0)'));await w.close()});
 await click('Save project');const dialog=page.getByRole('dialog');await dialog.waitFor({state:'visible'});assert.equal(await dialog.getAttribute('data-slot'),'dialog-content');await dialog.getByRole('button',{name:'Cancel',exact:true}).click();await dialog.waitFor({state:'hidden'});await click('Save project');await click('Push app changes');await status('Pushed project files');
 await page.evaluate(()=>{localStorage.setItem('testlab-theme','dark');window.dispatchEvent(new Event('testlab:themechange'))});assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');const dark=await page.locator('#run').evaluate(e=>getComputedStyle(e).backgroundColor);assert.notEqual(light,dark);
 await page.setViewportSize({width:390,height:844});await click('Source');await page.waitForTimeout(200);assert(await page.locator('#viewport canvas').isVisible());assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.deepEqual(errors,[]);console.log('Stock registry controls, neutral theme, graph and page cards, folder conflict dialog, dark theme and mobile resize passed');
}finally{await browser.close()}
