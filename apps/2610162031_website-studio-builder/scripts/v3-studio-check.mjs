import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {withStudioBrowser} from './studio-browser-session.mjs';
const screenshots=process.argv.includes('--screenshots');
await withStudioBrowser(async({evaluate,waitFor,capture,dataRoot,url})=>{
 const scenario=async(name,task)=>{try{await task();console.log('V3_'+name+'_OK')}catch(error){throw Error(name+': '+error.message)}};
 const settled=()=>waitFor('document.querySelector("#saved").textContent.includes("SAVED")','local save');
 const set=(selector,value)=>evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)throw Error('Missing control: '+${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`);
 await scenario('SIDEBAR_BOUND_VALUE',async()=>{
  await evaluate(`window.__TA_STUDIO__.navigate('record',{collection:'projects',record:'p-balkan'});document.querySelector('[data-act="mode"][data-mode="design"]').click();true`);
  const titleId=await evaluate(`(()=>{const r=window.__TA_STUDIO__.getData().collections[0].records[0];let found;const walk=n=>{if(n.type==='text'&&n.text==='{{title}}')found=n.id;(n.children||[]).forEach(walk)};walk(r.composition);return found})()`);
  await evaluate(`document.querySelector('[data-act="select-node"][data-id="${titleId}"]').click();true`);
  assert.ok(await evaluate(`Boolean(document.querySelector('#inspector [data-bound-field="title"]'))`));
  if(screenshots)await capture('project-sidebar');
  await set('[data-bound-field="title"]','V3 bound title');await settled();
  assert.equal(await evaluate(`window.__TA_STUDIO__.getData().collections[0].records[0].title`),'V3 bound title');
  assert.equal(await evaluate(`(()=>{const n=document.querySelector('[data-node-id="${titleId}"]');return n.textContent})()`),'V3 bound title');
  await evaluate(`document.querySelector('#globalUndo').click();true`);await settled();
  assert.equal(await evaluate(`window.__TA_STUDIO__.getData().collections[0].records[0].title`),'Balkan House');
 });
 let pageId;
 await scenario('PAGE_CREATE_AND_INVALID_CORRECTION',async()=>{
  await evaluate(`window.__TA_STUDIO__.navigate('dashboard');document.querySelector('[data-act="new-page"]').click();document.querySelector('#modalName').value='V3 QA';document.querySelector('[data-act="confirm-create"]').click();true`);await settled();
  pageId=await evaluate(`window.__TA_STUDIO__.getData().pages.find(p=>p.title==='V3 QA').id`);
  await set('[data-edit="page"][data-key="slug"]','/work/');
  assert.equal(await evaluate(`Boolean(document.querySelector('[aria-invalid="true"]')&&document.querySelector('.field-error'))`),true);
  assert.equal(await evaluate(`document.querySelector('[data-edit="page"][data-key="slug"]').value`),'/work/');
  assert.equal(await evaluate(`window.__TA_STUDIO__.getData().pages.find(p=>p.id==='${pageId}').slug`),'/v3-qa');
  assert.equal(await evaluate(`document.querySelector('#saved').textContent.includes('UNSAVED CHANGES')`),false);
  if(screenshots)await capture('inline-validation');
  await set('[data-edit="page"][data-key="slug"]','/v3-qa-fixed/');await settled();
  assert.equal(await evaluate(`Boolean(document.querySelector('.field-error'))`),false);
 });
 await scenario('PAGE_VISIBILITY_PREVIEW_AND_NAVIGATION',async()=>{
  await set('[data-publication-status]','Published');await settled();
  await evaluate(`window.__TA_STUDIO__.navigate('dashboard');document.querySelector('[data-act="add-nav"]').click();true`);await settled();
  const disk=JSON.parse(await readFile(path.join(dataRoot,'content/site.json'),'utf8'));
  assert.ok(disk.site.navigation.some(l=>l.href==='/v3-qa-fixed/'));
  await evaluate(`document.querySelector('[data-act="build-preview"]').click();true`);
  try{await waitFor('document.querySelector("#previewState").textContent.includes("current")','built preview')}catch(error){throw Error(error.message+' · '+await evaluate('document.querySelector("#previewState").textContent'))}
  assert.equal((await fetch(url+'/preview/v3-qa-fixed/')).status,200);
  await evaluate(`window.__TA_STUDIO__.navigate('page','work');document.querySelector('[data-act="mode"][data-mode="preview"]').click();document.querySelector('#workbody a[href="/work/balkan-house/"]').click();true`);
  assert.ok(await evaluate(`document.querySelector('#breadcrumbs').textContent.includes('Balkan House')`));
  assert.equal(await evaluate('location.pathname'),'/');
 });
 await scenario('NEUTRAL_BOX_AND_SHARED_RETURN',async()=>{
  await evaluate(`window.__TA_STUDIO__.navigate('page','work');document.querySelector('[data-act="select-node"][data-id="work-index-section"]').click();true`);
  await set('[data-node-appearance="padding"]','x0');await settled();
  await set('[data-node-appearance="border"]','false');await settled();
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-node-id="work-index-section"]')).paddingTop`),'0px');
  assert.ok(await evaluate(`document.querySelector('[data-node-id="work-index-section"]').classList.contains('no-outline')`));
  await evaluate(`document.querySelector('[data-act="focus-canvas"]').click();true`);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#sidebar')).display`),'none');
  if(screenshots)await capture('canvas-focus');
  await evaluate(`document.querySelector('[data-act="focus-canvas"]').click();window.__TA_STUDIO__.navigate('page','work');document.querySelector('[data-act="edit-template"]').click();true`);
  assert.equal(await evaluate(`document.querySelector('#returnOrigin').hidden`),false);
  assert.ok(await evaluate(`document.querySelector('.shared-uses').textContent.includes('Work')`));
  await evaluate(`document.querySelector('#returnOrigin').click();true`);
  assert.ok(await evaluate(`document.querySelector('#breadcrumbs').textContent.includes('Work')`));
 });
 await scenario('IMAGE_PICKER_AND_TEXT_FORMATTING',async()=>{
  await evaluate(`window.__TA_STUDIO__.navigate('record',{collection:'projects',record:'p-balkan'});document.querySelector('[data-act="mode"][data-mode="design"]').click();true`);
  const imageId=await evaluate(`(()=>{const r=window.__TA_STUDIO__.getData().collections[0].records[0];let found;const walk=n=>{if(n.type==='image'&&n.source==='{{cover}}')found=n.id;(n.children||[]).forEach(walk)};walk(r.composition);return found})()`);
  await evaluate(`document.querySelector('[data-act="select-node"][data-id="${imageId}"]').click();document.querySelector('[data-act="pick-image"]').click();true`);
  assert.ok(await evaluate(`Boolean(document.querySelector('#imagesPane .image-browser'))`));
  if(screenshots)await capture('image-picker');
  await evaluate(`document.querySelector('[data-act="choose-image"][data-id="facade"]').click();true`);await settled();
  assert.equal(await evaluate(`window.__TA_STUDIO__.getData().collections[0].records[0].cover`),'facade');
  await evaluate(`document.querySelector('[data-act="mode"][data-mode="fields"]').click();true`);
  assert.equal(await evaluate(`document.querySelectorAll('[data-record-field="featured"]').length`),1);
  await evaluate(`const body=document.querySelector('[data-record-field="body"]');body.setSelectionRange(0,0);document.querySelector('[data-act="format-text"][data-format="bold"]').click();true`);await settled();
  assert.ok(await evaluate(`window.__TA_STUDIO__.getData().collections[0].records[0].body.startsWith('**text**')`));
  assert.equal((await (await fetch(url+'/api/preview')).json()).current,false,'Content edits mark built preview stale');
 });
 await scenario('EXTERNAL_REVISION_NOTIFY_RELOAD',async()=>{
  const file=path.join(dataRoot,'content/site.json'),disk=JSON.parse(await readFile(file,'utf8'));disk.site.name='V3 agent edit';await writeFile(file,JSON.stringify(disk,null,2)+'\n');
  await evaluate(`window.dispatchEvent(new Event('focus'));true`);
  await waitFor('document.querySelector("#saved").textContent.includes("NEW FILE CHANGES")','external revision notice');
  assert.notEqual(await evaluate(`window.__TA_STUDIO__.getData().site.name`),'V3 agent edit');
  await evaluate(`document.querySelector('#reloadBtn').click();true`);
  await waitFor('window.__TA_STUDIO__.getData().site.name==="V3 agent edit"','explicit reload');
  assert.equal(await evaluate(`document.querySelector('#globalUndo').disabled`),true);
 });
 console.log('V3_STUDIO_OK named disposable authoring journeys');
});
