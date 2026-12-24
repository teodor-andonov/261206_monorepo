import {targetOnly} from './mode-helpers.mjs';
import {chooseOutput} from './output-tree-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(10000);
const row=n=>p.locator('[data-name="'+n+'"] .entry'),inspect=p.locator('#inspect'),click=n=>p.getByRole('button',{name:n,exact:true}).click();
const child=async n=>{await chooseOutput(p,n)};
try{
await p.goto('http://127.0.0.1:4383/');await p.getByRole('status').filter({hasText:/Valid executable project/}).waitFor();
await row('buildingSheet').click();await inspect.getByRole('button',{name:'Open page',exact:true}).click();
await p.locator('#review').getByRole('row',{name:'Inspect bay.fills["W-02"]',exact:true}).click();
assert.equal(await inspect.locator('.output-address').innerText(),'bay.fills["W-02"]');
await p.screenshot({path:process.env.TEMP+'/bobi-building-demo-schedule.png'});
await row('buildingView').click();await inspect.getByRole('button',{name:'Open view',exact:true}).click();
await row('bay').click();await child('fills');await child('W-02');await targetOnly(p);await click('Zoom');await p.waitForTimeout(350);
await p.keyboard.down('Alt');const box=await p.locator('#viewport canvas').boundingBox();await p.mouse.click(box.x+box.width/2,box.y+box.height/2);await p.keyboard.up('Alt');
assert.equal(await inspect.locator('.output-address').innerText(),'bay.fills["W-02"]');
await click('Exit Edit (Tab)');console.log('Demo page schedule exact pick and isolated live viewport verified');
}finally{await b.close()}
