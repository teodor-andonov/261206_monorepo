import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from 'playwright';
const edge=process.platform==='win32'?process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe':'';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:850}});page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(new URL('portable.html',process.argv[2]||'http://127.0.0.1:4382/').href);
 await page.getByRole('status').filter({hasText:'Valid executable project'}).waitFor();
 await page.getByRole('option',{name:'panels collection',exact:true}).click();
 await page.getByRole('button',{name:'middle/right',exact:true}).click();
 assert((await page.locator('#inspect').innerText()).includes('depthMm 200'));
 await page.getByRole('option',{name:'analysis table',exact:true}).click();
 assert((await page.locator('#inspect').innerText()).includes('totalDepthMm 400'));
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('Portable project browser opened actual worker-evaluated geometry and analysis.');
}finally{await browser.close()}

