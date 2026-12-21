import assert from 'node:assert/strict';
import {withStudioBrowser} from './studio-browser-session.mjs';

await withStudioBrowser(async({evaluate,waitFor,command,capture})=>{
 const click=s=>evaluate(`document.querySelector(${JSON.stringify(s)}).click();true`);
 const frame=()=>evaluate(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
 const save=()=>waitFor(`document.querySelector('#saved').textContent==='JSON FILE · SAVED'`,'saved file');
 const mouse=(type,p,more={})=>command('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',...more});
 const rect=s=>evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(s)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,left:r.left,top:r.top,width:r.width,height:r.height}})()`);
 const screenshot=async name=>{if(process.argv.includes('--capture')){await evaluate(`new Promise(r=>setTimeout(r,160))`);await capture(name,'v5-studio')}};
 const scenario=async(name,fn)=>{try{await fn();console.log('V5_'+name+'_OK')}catch(error){await capture('failure-'+name,'v5-studio');throw Error(name+': '+error.message)}};
 const home=()=>evaluate(`window.__TA_STUDIO__.navigate('page','home');true`);
 let imageId,titleId,parentId;
 const image=()=>evaluate(`(()=>{const root=window.__TA_STUDIO__.getData().pages.find(p=>p.id==='home').composition;const walk=n=>n.id===${JSON.stringify(imageId)}?n:(n.children||[]).map(walk).find(Boolean);return walk(root)})()`);
 const select=id=>click(`[data-act="select-node"][data-id="${id}"]`);
 await scenario('COMPONENT_ISOLATION',async()=>{
  await evaluate(`window.__TA_STUDIO__.navigate('component','contact-cta');true`);
  for(const mode of ['design','preview']){await click(`[data-mode="${mode}"]`);assert.equal(await evaluate(`document.querySelectorAll('.editor-shell .webpage nav,.editor-shell .webpage footer').length`),0)}
  await screenshot('component-preview');
  await evaluate(`window.__TA_STUDIO__.navigate('component','site-navbar');true`);
  assert.equal(await evaluate(`document.querySelectorAll('.editor-shell nav').length`),1);assert.equal(await evaluate(`document.querySelectorAll('.editor-shell footer').length`),0);
 });
 await scenario('HOVER_SELECTION_AND_LAYERS',async()=>{
  await home();await click('#layersTab');await click('[data-view="fit"]');await frame();
  assert.equal(await evaluate(`document.querySelectorAll('.structure-row.is-multi,.structure-row.is-active').length`),0,'opening Layers must not mark every row as selected');
  [imageId,titleId,parentId]=await evaluate(`(()=>{const root=window.__TA_STUDIO__.getData().pages.find(p=>p.id==='home').composition,copy=root.children[0].children[0],graphic=root.children[0].children[1];return [graphic.children.find(n=>n.type==='image').id,copy.children.find(n=>n.style==='display').id,graphic.id]})()`);
  const selector=`.canvas-stage [data-node-id="${imageId}"]`,p=await rect(selector);
  const outlines=()=>evaluate(`Array.from(document.querySelectorAll('.canvas-stage .card')).map(n=>[getComputedStyle(n).outlineWidth,getComputedStyle(n).outlineColor])`);
  const before=await outlines();await mouse('mouseMoved',p);await frame();
  assert.equal(await evaluate(`document.querySelector('.canvas-hover')?.dataset.hoverId`),imageId);assert.equal(await evaluate(`document.querySelectorAll('.structure-row.is-hovered').length`),1);assert.equal(await evaluate(`document.querySelector('.structure-row.is-hovered')?.dataset.rowId`),imageId);assert.deepEqual(await outlines(),before);
  await screenshot('canvas-hover');
  await mouse('mousePressed',p,{buttons:1});await mouse('mouseReleased',p);await frame();
  assert.equal(await evaluate(`document.querySelector('.canvas-selection')?.dataset.selectedId`),imageId);assert.equal(await evaluate(`document.querySelectorAll('.canvas-hover').length`),0);
  await click('[data-selection-menu]');await click('[data-select-parent]');await frame();assert.equal(await evaluate(`document.querySelector('.canvas-selection')?.dataset.selectedId`),parentId);
  const row=await rect(`#structureTree [data-row-id="${imageId}"]`);await mouse('mouseMoved',row);await frame();assert.equal(await evaluate(`document.querySelector('.canvas-hover')?.dataset.hoverId`),imageId);
  await mouse('mouseMoved',{x:20,y:20});assert.equal(await evaluate(`document.querySelectorAll('.canvas-hover').length`),0);
 });
 await scenario('TEXT_CONTINUITY_AND_HISTORY',async()=>{
  await select(titleId);await frame();await click('[data-view="actual"]');
  const camera=await evaluate(`document.querySelector('.canvas-stage').style.transform`);
  const result=await evaluate(`(()=>{const el=document.querySelector('[data-node-prop="text"]');window.v5TextControl=el;el.focus();el.value+=' V5';el.setSelectionRange(3,7);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return {same:window.v5TextControl===document.querySelector('[data-node-prop="text"]'),start:document.activeElement.selectionStart,end:document.activeElement.selectionEnd}})()`);
  assert.deepEqual(result,{same:true,start:3,end:7});await save();assert.equal(await evaluate(`document.querySelector('.canvas-stage').style.transform`),camera);
  assert.equal(await evaluate(`document.querySelector('#globalUndo').getAttribute('aria-label')`),'Undo edit text');
  await click('#globalUndo');await save();assert.equal(await evaluate(`document.querySelector('#globalRedo').getAttribute('aria-label')`),'Redo edit text');
  assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),titleId);
 });
 await scenario('IMAGE_POSITION_COMMIT_AND_CANCEL',async()=>{
  await click('[data-view="fit"]');await select(imageId);await frame();
  await waitFor(`document.querySelector('.focal-preview img')?.complete`,'sidebar image');
  let p=await rect('[data-focal-preview]');p={x:p.left+p.width*.25,y:p.top+p.height*.75};
  const original=await image();await mouse('mousePressed',p,{buttons:1});await mouse('mouseMoved',{x:p.x+20,y:p.y-10},{buttons:1});await mouse('mouseMoved',p,{buttons:1});assert.deepEqual(await image(),original,'gesture preview must not edit canonical data');await mouse('mouseReleased',p);await save();
  assert.deepEqual((await image()).focalPoint,{x:25,y:75});assert.equal((await image()).source,original.source);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.canvas-stage [data-node-id="${imageId}"] img')).objectPosition`),'25% 75%');
  assert.equal(await evaluate(`document.querySelector('#globalUndo').getAttribute('aria-label')`),'Undo position image');
  await screenshot('image-position');
  await click('#globalUndo');await save();assert.deepEqual(await image(),original,'one undo removes the complete gesture');await click('#globalRedo');await save();assert.deepEqual((await image()).focalPoint,{x:25,y:75});
  p=await rect('[data-focal-preview]');await mouse('mousePressed',{x:p.left+p.width*.8,y:p.top+p.height*.2},{buttons:1});
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await mouse('mouseReleased',{x:p.left+p.width*.8,y:p.top+p.height*.2});await frame();
  assert.deepEqual((await image()).focalPoint,{x:25,y:75});assert.equal(await evaluate(`document.querySelector('[data-focal-axis="x"]').value`),'25');
  await evaluate(`document.querySelector('[data-focal-preview]').focus();true`);await command('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});await save();assert.deepEqual((await image()).focalPoint,{x:26,y:75});
  await click('#globalUndo');await save();assert.deepEqual((await image()).focalPoint,{x:25,y:75});
  p=await rect('[data-focal-preview]');await mouse('mousePressed',{x:p.left+10,y:p.top+10},{buttons:1});
  await evaluate(`window.__TA_STUDIO__.navigate('component','contact-cta');window.__TA_STUDIO__.navigate('page','home');true`);await mouse('mouseReleased',{x:p.left+10,y:p.top+10});assert.deepEqual((await image()).focalPoint,{x:25,y:75});
 });
 await scenario('POSITION_CONTROLS_AND_VIEW_CONTINUITY',async()=>{
  await evaluate(`(()=>{const field=document.querySelector('[data-focal-axis="x"]');field.value=35;field.dispatchEvent(new Event('input',{bubbles:true}));field.dispatchEvent(new Event('change',{bubbles:true}))})()`);await save();assert.equal((await image()).focalPoint.x,35);
  await evaluate(`(()=>{const f=document.querySelector('[data-node-prop="fit"]');f.value='contain';f.focus();f.dispatchEvent(new Event('change',{bubbles:true}))})()`);await save();
  assert.equal(await evaluate(`document.querySelector('[data-focal-preview]').disabled`),true);assert.equal((await image()).focalPoint.x,35);
  assert.equal(await evaluate(`document.activeElement.dataset.nodeProp`),'fit');
  await evaluate(`(()=>{const f=document.querySelector('[data-node-prop="fit"]');f.value='cover';f.dispatchEvent(new Event('change',{bubbles:true}))})()`);await save();
  const invalid=await image();await evaluate(`(()=>{const f=document.querySelector('[data-focal-axis="x"]');f.value=101;f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))})()`);await frame();
  assert.deepEqual(await image(),invalid);assert.equal(await evaluate(`document.querySelector('.save-state').dataset.state`),'invalid');
  await evaluate(`window.__TA_STUDIO__.navigate('component','contact-cta');true`);assert.equal(await evaluate(`document.querySelector('.canvas-selection')?.dataset.selectedId`),imageId,'blocked navigation must leave the canvas mounted');
  await evaluate(`(()=>{const f=document.querySelector('[data-focal-axis="x"]');f.value=40;f.dispatchEvent(new Event('change',{bubbles:true}))})()`);await save();assert.equal((await image()).focalPoint.x,40);
  await click('[data-focal-reset]');await save();assert.deepEqual((await image()).focalPoint,{x:50,y:50});
  await click('[data-mode="preview"]');assert.equal(await evaluate(`document.querySelector('.editor-shell img[style*="object-position"]').style.objectPosition`),'50% 50%');
  assert.equal(await evaluate(`document.querySelectorAll('.editor-shell nav,.editor-shell footer').length`),2);
  await click('[data-mode="design"]');await frame();assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),imageId);
 });
 await scenario('REDUCED_MOTION_AND_QUIET_STATUS',async()=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await click('[data-selection-menu]');assert.equal(await evaluate(`getComputedStyle(document.querySelector('.canvas-menu')).animationName`),'none');
  assert.equal(await evaluate(`document.querySelector('.save-state').getAttribute('aria-label')`),'Saved locally');
  assert.equal(await evaluate(`document.querySelector('#saved').getAttribute('aria-live')`),'polite');
  await command('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});
 });
 await scenario('PENDING_SAVE_KEEPS_CORRECTION_VISIBLE',async()=>{
  await evaluate(`(()=>{window.v5Fetch=window.fetch;window.fetch=async(input,options)=>{if(input==='/api/data'&&options?.method==='PUT')await new Promise(r=>setTimeout(r,120));return window.v5Fetch(input,options)};let f=document.querySelector('[data-focal-axis="x"]');f.value=41;f.dispatchEvent(new Event('change',{bubbles:true}));f=document.querySelector('[data-focal-axis="x"]');f.value=101;f.dispatchEvent(new Event('input',{bubbles:true}));f.dispatchEvent(new Event('change',{bubbles:true}))})()`);
  await evaluate(`new Promise(r=>setTimeout(r,250))`);
  assert.equal(await evaluate(`document.querySelector('.save-state').dataset.state`),'invalid');assert.equal((await image()).focalPoint.x,41);
  await evaluate(`window.fetch=window.v5Fetch;const f=document.querySelector('[data-focal-axis="x"]');f.value=50;f.dispatchEvent(new Event('change',{bubbles:true}));true`);await save();
 });
 await scenario('EXTERNAL_REVISION_CANCELS_POSITION_PREVIEW',async()=>{
  const before=await image(),r=await rect('[data-focal-preview]'),p={x:r.left+r.width*.1,y:r.top+r.height*.2};await mouse('mousePressed',p,{buttons:1});
  await evaluate(`(async()=>{const response=await fetch('/api/data'),d=await response.json();d.site.name='V5 external edit';const saved=await fetch('/api/data',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':response.headers.get('etag')},body:JSON.stringify(d)});if(!saved.ok)throw Error('External write failed');window.dispatchEvent(new Event('focus'))})()`);
  await waitFor(`document.querySelector('.save-state').dataset.state==='external'`,'external change notice');assert.equal(await evaluate(`document.querySelector('[data-focal-axis="x"]').value`),'50','external revision cancels preview immediately');await mouse('mouseReleased',p);assert.deepEqual(await image(),before);
  assert.equal(await evaluate(`document.querySelector('[data-focal-axis="x"]').value`),'50');
 });
 console.log('V5_STUDIO_OK');
});
