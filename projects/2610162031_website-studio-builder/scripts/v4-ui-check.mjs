import assert from 'node:assert/strict';
import {withStudioBrowser} from './studio-browser-session.mjs';
const shots=process.argv.includes('--screenshots');
await withStudioBrowser(async({evaluate,waitFor,command,capture})=>{
 const snap=async name=>{await evaluate('document.activeElement.blur();new Promise(resolve=>setTimeout(resolve,180))');await capture(name,'v4-ui')};
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click();true`);
 const nextFrame=()=>evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
 const scenario=async(name,fn)=>{try{await fn();console.log('V4_UI_'+name+'_OK')}catch(error){await capture('ui-failure','v4-ui');throw Error(name+': '+error.message)}};
 const rect=selector=>evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}})()`);
 const press=key=>command('Input.dispatchKeyEvent',{type:'keyDown',key,code:key});
 const home=()=>evaluate(`window.__TA_STUDIO__.navigate('page','home');true`);
 let original;
 await scenario('SHELL_AND_CANVAS_BOUNDS',async()=>{
  await home();original=await evaluate(`window.__TA_STUDIO__.getData()`);
  for(const [width,height] of [[1280,800],[1440,900],[1600,1000]]){
   await command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await nextFrame();
   const top=await rect('.topbar'),doc=await rect('.worktop'),canvas=await rect('.canvas-viewport'),bottom=await rect('#canvasBottom'),left=await rect('#sidebar'),props=await rect('#inspector');
   assert.equal(top.h,48);assert.equal(top.w,width);assert.equal(doc.h,44);assert.equal(canvas.y,doc.bottom);assert.equal(canvas.bottom,bottom.y);assert.equal(bottom.h,28);assert.equal(bottom.bottom,height);
   assert.equal(canvas.x,left.right);assert.equal(canvas.right,props.x);
   assert.equal(await evaluate(`getComputedStyle(document.querySelector('.canvas-viewport')).borderWidth`),'0px');
   assert.equal(await evaluate(`document.querySelectorAll('.editor-meta,.canvas-toolbar,.side-bottom').length`),0);
   assert.equal(await evaluate(`getComputedStyle(document.querySelector('#studioApp')).gridTemplateColumns.split(' ').length`),3);
  }
  await command('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await nextFrame();
 });
 await scenario('TABS_AND_LAYERS',async()=>{
  await click('#layersTab');assert.equal(await evaluate(`document.querySelector('#sidebar').dataset.tab`),'layers');
  assert.equal(await evaluate(`document.querySelector('#structurePane').hidden`),false);assert.equal(await evaluate(`document.querySelector('#sidebarContent').hidden`),true);
  assert.ok(await evaluate(`document.querySelectorAll('#structureTree [role="treeitem"]').length>20`));
  await evaluate(`document.querySelector('#layersTab').focus();true`);await press('ArrowRight');
  assert.equal(await evaluate(`document.activeElement.id`),'imagesTab');assert.equal(await evaluate(`document.querySelector('#imagesPane').hidden`),false);
  await click('#workspaceTab');assert.ok(await evaluate(`Boolean(document.querySelector('#sidebarContent [data-section="page"]'))`));
  await click('#layersTab');await click('#modeTabs [data-mode="preview"]');assert.equal(await evaluate(`document.querySelector('#sidebar').dataset.tab`),'workspace');await click('#modeTabs [data-mode="design"]');assert.equal(await evaluate(`document.querySelector('#sidebar').dataset.tab`),'layers');
  await evaluate(`window.__TA_STUDIO__.navigate('collection','projects');true`);assert.equal(await evaluate(`document.querySelector('#layersTab').disabled`),true);
  await home();
 });
 await scenario('ICON_NAMES_AND_TOOLTIPS',async()=>{
  assert.equal(await evaluate(`document.querySelectorAll('.topbar .ui-button:not([aria-label]),#leftTabs .ui-button:not([aria-label]),#modeTabs .ui-button:not([aria-label])').length`),0);
  assert.equal(await evaluate(`document.querySelector('#modeTabs [data-mode="design"]').textContent.trim()`),'');
  await evaluate(`document.querySelector('#imagesTab').focus();true`);await waitFor(`!document.querySelector('#studioTooltip').hidden`,'focus tooltip');
  assert.equal(await evaluate(`document.querySelector('#studioTooltip').textContent`),'Images');await press('Escape');assert.equal(await evaluate(`document.querySelector('#studioTooltip').hidden`),true);
 });
 await scenario('PROJECT_MENU_AND_JSON_RELOCATION',async()=>{
  assert.equal(await evaluate(`document.querySelector('#exportBtn').getBoundingClientRect().width`),0);
  await click('[data-menu-target="projectMenu"]');assert.equal(await evaluate(`document.querySelector('#projectMenu').hidden`),false);
  assert.ok(await evaluate(`document.querySelector('#exportBtn').getBoundingClientRect().width>0`));
  await press('End');await press('Escape');assert.equal(await evaluate(`document.querySelector('#projectMenu').hidden`),true);assert.equal(await evaluate(`document.activeElement.dataset.menuTarget`),'projectMenu');
  if(shots){await click('[data-menu-target="projectMenu"]');await snap('project-menu');await press('Escape')}
  await click('[data-menu-target="documentMenu"]');await click('#documentMenu [data-mode="json"]');assert.ok(await evaluate(`Boolean(document.querySelector('#jsonEditor'))`));
  assert.equal(await evaluate(`document.querySelector('#documentMenu').hidden`),true);await home();
 });
 await scenario('PROPERTY_HIERARCHY_AND_ADVANCED',async()=>{
  await click('[data-act="select-node"][data-id="m6-hero-image"]');
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('#inspectBody>.property-section>summary')].map(el=>el.textContent)`),['Content','Layout','Appearance','Advanced']);
  assert.equal(await evaluate(`document.querySelector('#inspectBody>.advanced').open`),false);
  assert.equal(await evaluate(`Boolean(document.querySelector('#inspectBody .info-sub'))`),false);
  await click('[data-act="pick-image"]');assert.equal(await evaluate(`document.querySelector('#sidebar').dataset.tab`),'images');
  assert.equal(await evaluate(`document.querySelector('#imagesTab').getAttribute('aria-selected')`),'true');
  assert.equal(await evaluate(`document.querySelectorAll('.image-browser').length`),1);
  if(shots){await evaluate(`document.activeElement.blur();true`);await snap('images-properties')}
  await click('.grid-preview>summary');assert.equal(await evaluate(`document.querySelector('.grid-preview').open`),true);await press('Escape');assert.equal(await evaluate(`document.querySelector('.grid-preview').open`),false);
  await click('#layersTab');if(shots)await snap('layers-properties');
  await click('.topbar [data-act="focus-canvas"]');await nextFrame();await click('[data-view="fit"]');
  if(shots)await snap('focus-canvas');await click('.topbar [data-act="focus-canvas"]');
 });
 await scenario('ZOOM_AND_PANEL_RECOVERY',async()=>{
  await click('[data-menu-target="zoomMenu"]');await click('[data-view="actual"]');assert.equal(await evaluate(`document.querySelector('.canvas-zoom').textContent`),'100%');
  assert.equal(await evaluate(`document.querySelector('#zoomMenu').hidden`),true);
  await click('.topbar [data-act="toggle-workspace"]');assert.equal((await rect('.canvas-viewport')).x,0);await click('.topbar [data-act="toggle-workspace"]');
  await click('#inspectClose');assert.equal(await evaluate(`getComputedStyle(document.querySelector('#inspector')).display`),'none');await click('.topbar [data-act="toggle-properties"]');
  await evaluate(`document.querySelector('#sidebar>.panel-resize').focus();true`);const before=await rect('#sidebar');await press('ArrowRight');assert.equal((await rect('#sidebar')).w,before.w+10);
  assert.deepEqual(await evaluate(`window.__TA_STUDIO__.getData()`),original);
 });
 console.log('V4_UI_OK editor shell, icons, menus, panels and website immutability');
});
