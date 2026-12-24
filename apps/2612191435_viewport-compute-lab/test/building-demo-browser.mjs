import {targetOnly,sourceHistory} from './mode-helpers.mjs';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {existsSync,readFileSync} from 'node:fs';
import * as T from 'three';
const edge=process.env['ProgramFiles(x86)']+'\\Microsoft\\Edge\\Application\\msedge.exe';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync(edge)?edge:undefined),args:['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1440,height:900}});p.setDefaultTimeout(20000);
const row=n=>p.locator('[data-name="'+n+'"] .entry'),inspect=p.locator('#inspect'),click=n=>p.getByRole('button',{name:n,exact:true}).click(),valid=()=>p.getByRole('status').filter({hasText:/Valid executable project/}).waitFor();
const source=async()=>{const promise=p.waitForEvent('download');await click('Download file');return readFileSync(await(await promise).path(),'utf8')};
try{
await p.goto('http://127.0.0.1:4383/');await valid();
await row('W02').click();assert(await inspect.getByLabel('Sill (m)',{exact:true}).isEditable());assert(!await inspect.getByLabel('Station (m)',{exact:true}).isEditable());assert.equal(await inspect.getByLabel('Station (m)',{exact:true}).inputValue(),'bay.length-1');assert.match(await inspect.textContent(),/Computed or unsupported expression/);
assert(await inspect.getByRole('button',{name:'Move sill',exact:true}).isVisible());assert.equal(await inspect.getByRole('button',{name:'Move station',exact:true}).count(),0);
const before=await source(),sill=inspect.getByLabel('Sill (m)',{exact:true});await sill.fill('0.75');await sill.press('Tab');await valid();assert.match(await source(),/wallPlane\(bay,bay.length-1,0.75\)/);await sourceHistory(p);assert.equal(await source(),before);
await row('bay').click();assert(await inspect.getByRole('button',{name:'Move start',exact:true}).isVisible());assert(await inspect.getByRole('button',{name:'Move end',exact:true}).isVisible());assert.equal(await inspect.getByLabel('Start',{exact:true}).inputValue(),'bayStart');
await row('W01').click();assert(await inspect.getByRole('button',{name:'Move station',exact:true}).isVisible());await click('Zoom');await click('Move station');await p.waitForTimeout(250);
const beforeDrag=await source(),vp=p.locator('#viewport'),canvas=vp.locator('canvas'),box0=await canvas.boundingBox();
const camera=new T.PerspectiveCamera(43,box0.width/box0.height,.05,1200);
camera.position.fromArray((await vp.getAttribute('data-camera-position')).split(',').map(Number));camera.up.set(0,0,1);camera.lookAt(camera.position.clone().sub(new T.Vector3().fromArray((await vp.getAttribute('data-camera-direction')).split(',').map(Number))));camera.updateMatrixWorld();
const screen=p=>{const q=new T.Vector3(...p).project(camera);return [box0.x+(q.x+1)*box0.width/2,box0.y+(1-q.y)*box0.height/2]};
const origin=screen([0,13,.9]),end=screen([.2,13,.9]),axis=new T.Vector2(end[0]-origin[0],end[1]-origin[1]).normalize();
let dragged=false;for(const d of [24,36,48,58]){const x=origin[0]+axis.x*d,y=origin[1]+axis.y*d;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+axis.x*10,y+axis.y*10,{steps:8});
try{await p.getByRole('status').filter({hasText:'Live preview'}).waitFor({timeout:2300});dragged=true;assert.match(await p.locator('.handle-readout').innerText(),/Move station/)}catch(e){if(dragged)throw e}await p.mouse.up();if(dragged)break;}
assert(dragged,'inline plane station handle produces real preview');await valid();assert.notEqual(await source(),beforeDrag);assert.match(await source(),/W01=window\("W-01",wallPlane\(bay,3\.\d+,.9\)/);await sourceHistory(p);assert.equal(await source(),beforeDrag);

await row('buildingSheet').click();await inspect.getByRole('button',{name:'Open page',exact:true}).click();
await p.locator('#review').getByRole('row',{name:'Inspect W02',exact:true}).click();assert.equal(await inspect.locator('.output-address').innerText(),'W02');
await p.screenshot({path:process.env.TEMP+'/bobi-222-demo-schedule.png'});
await row('buildingView').click();await inspect.getByRole('button',{name:'Open view',exact:true}).click();
await row('W02').click();await targetOnly(p);await click('Zoom');await p.waitForTimeout(350);
const box=await p.locator('#viewport canvas').boundingBox();await p.mouse.click(box.x+box.width/2,box.y+box.height/2);assert.equal(await inspect.locator('.output-address').innerText(),'W02');
await click('Exit Edit (Tab)');assert.equal(await p.getByLabel('Show bay in view',{exact:true}).isChecked(),false);
console.log('Demo inline placement literal and expression, handles, exact schedule and live viewport identity verified');
}finally{await b.close()}
