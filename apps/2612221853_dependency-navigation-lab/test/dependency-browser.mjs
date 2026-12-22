import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await browser.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(20000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
const click=name=>p.getByRole('button',{name,exact:true}).click();
const valid=()=>p.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
const source=async()=>{const pending=p.waitForEvent('download');await click('Download file');return readFileSync(await (await pending).path(),'utf8')};
try{
 await p.goto(process.argv[2]||'http://127.0.0.1:4384/');await valid();const original=await source();
 await click('Scan');await p.getByLabel('Graph scope').selectOption('02 Curves and collections');
 assert.match(await p.locator('#dep-level').innerText(),/Level 0/);
 const a=p.locator('[data-definition=A]');assert(await a.evaluate(e=>e.classList.contains('dep-active')));
 assert(await p.locator('.dep-edges path').count()>3);
 await click('Next level');assert.match(await p.locator('#dep-level').innerText(),/Level 1/);
 await p.keyboard.press('ArrowRight');assert.match(await p.locator('#dep-level').innerText(),/Level 2/);
 await click('One level');assert(await a.evaluate(e=>e.classList.contains('dep-active')));await p.locator('[data-definition=skin] button.entry').click();assert.equal(await p.locator('#inspect h2').innerText(),'skin');await p.screenshot({path:join(tmpdir(),'dependency-scan.png')});
 await click('Exit');assert.equal(await source(),original);await click('Graph');await p.getByLabel('Graph scope').selectOption('01 Points and lines');await p.locator('[data-definition=sharedLine] button.entry').click();await p.locator('#inspect').getByLabel('End',{exact:true}).selectOption('P4');await valid();assert.equal(await p.locator('[data-definition=sharedLine]').getAttribute('data-inputs'),'P1,P4');await click('Undo');await valid();assert.equal(await source(),original);
 assert.deepEqual(errors,[]);
 console.log('Scan and graph browser checks passed');
}finally{await browser.close()}
