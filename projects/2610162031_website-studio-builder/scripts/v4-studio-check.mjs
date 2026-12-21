import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {withStudioBrowser} from './studio-browser-session.mjs';

const screenshots=process.argv.includes('--screenshots');
await withStudioBrowser(async({evaluate,waitFor,command,capture,dataRoot,url})=>{
 const settled=()=>waitFor(`/^(JSON FILE · SAVED|UPLOAD COMPLETED WITH NOTES)$/.test(document.querySelector('#saved').textContent)`,'saved transaction');
 const click=selector=>evaluate(`document.querySelector(${JSON.stringify(selector)}).click();true`);
 const read=expression=>evaluate(`(()=>{const d=window.__TA_STUDIO__.getData(),root=d.pages.find(p=>p.id==='v4-test').composition;${expression}})()`);
 const rect=selector=>evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}})()`);
 const nodeRect=id=>rect(`.canvas-stage [data-node-id="${id}"]`);
 const center=r=>({x:r.x+r.width/2,y:r.y+r.height/2});
 const mouse=async(type,p,extra={})=>{await command('Input.dispatchMouseEvent',{type,x:p.x,y:p.y,button:'left',...extra});if(type==='mouseWheel')await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`)};
 const tap=async(p,modifiers=0)=>{await mouse('mousePressed',p,{clickCount:1,modifiers});await mouse('mouseReleased',p,{clickCount:1,modifiers})};
 const drag=async(from,to,modifiers=0)=>{await mouse('mousePressed',from,{buttons:1,modifiers});await mouse('mouseMoved',{x:(from.x+to.x)/2,y:(from.y+to.y)/2},{buttons:1,modifiers});await mouse('mouseMoved',to,{buttons:1,modifiers});await mouse('mouseReleased',to,{modifiers})};
 const key=(key,modifiers=0)=>command('Input.dispatchKeyEvent',{type:'keyDown',key,code:key===' '?'Space':key,modifiers});
 const up=key=>command('Input.dispatchKeyEvent',{type:'keyUp',key,code:key===' '?'Space':key});
 const select=async id=>{await click(`[data-act="select-node"][data-id="${id}"]`);await waitFor(`Boolean(document.querySelector('.canvas-selection[data-selected-id="${id}"]'))`,'selection '+id)};
 const undo=async()=>{await click('#globalUndo');await settled()};
 const scenario=async(name,fn)=>{try{await fn();console.log('V4_'+name+'_OK')}catch(error){if(screenshots)await capture('failure','v4-studio');throw Error(name+': '+error.message)}};
 await scenario('FIXTURE',async()=>{
  await evaluate(`(()=>{
   const d=window.__TA_STUDIO__.getData(),area=(x1,y1,x2=x1+1,y2=y1+1)=>({x1,y1,x2,y2});
   const item=(id,x,y,text=id)=>({id,type:'text',text,style:'body',area:area(x,y)});
   const box=(id,columns,rows,children,extra={})=>({id,type:'card',columns,rows,children,padding:'x1',gap:'x1',background:'white',border:true,constrainHeight:true,heightFactor:.65,...extra});
   d.pages.push({id:'v4-test',title:'V4 interaction test',slug:'/v4-test',template:'page-general',publicationStatus:'Draft',cover:'field',composition:box('v4-root',2,2,[
    box('v4-a',4,3,[item('v4-one',1,1),item('v4-two',2,1),{id:'v4-image',type:'image',source:'{{cover}}',fit:'cover',caption:false,area:area(1,2,3,4)},item('v4-under',3,1),item('v4-over',3,1)],{area:area(1,1)}),
    box('v4-b',2,2,[item('v4-bchild',2,2)],{area:area(2,1)}),
    box('v4-intrinsic',2,3,[item('v4-short',1,1),item('v4-tall',1,2,'Long text '.repeat(25)),item('v4-last',1,3)],{constrainHeight:false,area:area(1,2)}),
    box('v4-generated',1,1,[],{reference:'contact-cta',area:area(2,2)})
   ],{heightFactor:1.1})});
   window.__TA_STUDIO__.navigate('data');document.querySelector('#jsonEditor').value=JSON.stringify(d);document.querySelector('[data-act="apply-json"]').click();
  })()`);await settled();
  await evaluate(`window.__TA_STUDIO__.navigate('page','v4-test');true`);
  await waitFor(`Boolean(document.querySelector('.canvas-viewport'))`,'canvas mount');
 });
 await scenario('CAMERA_ANCHOR_PAN_MEMORY',async()=>{
  const before=await nodeRect('v4-one'),vp=await rect('.canvas-viewport'),p={x:vp.x+vp.width*.4,y:vp.y+100};
  const stage=()=>evaluate(`(()=>{const s=document.querySelector('.canvas-stage');return {width:s.offsetWidth,transform:s.style.transform}})()`);
  assert.equal((await stage()).width,1600);
  const x=(before.x-p.x)/before.width;
  await mouse('mouseWheel',p,{deltaY:-180,deltaX:0,modifiers:2});
  const after=await nodeRect('v4-one');assert.ok(Math.abs((after.x-p.x)/after.width-x)<.02,'cursor stays anchored');
  const initial=await stage();await mouse('mouseWheel',p,{deltaY:50,deltaX:30});
  const moved=await nodeRect('v4-one');assert.ok(Math.abs(after.x-moved.x-30)<1);
  await tap({x:vp.x+8,y:vp.y+8});await key(' ');await drag({x:vp.x+20,y:vp.y+20},{x:vp.x+40,y:vp.y+45});await up(' ');
  const memory=await stage();assert.notEqual(memory.transform,initial.transform);
  await evaluate(`window.__TA_STUDIO__.navigate('page','home');window.__TA_STUDIO__.navigate('page','v4-test');true`);
  assert.deepEqual(await stage(),memory);await click('[data-view="fit"]');
 });
 await scenario('SPECIFIC_SELECTION_CYCLING_AND_TEXT',async()=>{
  await tap(center(await nodeRect('v4-over')));assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),'v4-over');
  const p=center(await nodeRect('v4-over'));await tap(p,1);await tap(p,1);
  assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),'v4-under');
  await mouse('mousePressed',center(await nodeRect('v4-one')),{clickCount:2});await mouse('mouseReleased',center(await nodeRect('v4-one')),{clickCount:2});
  await waitFor(`document.activeElement.dataset.nodeProp==='text'`,'double-click property focus');
  assert.equal(await evaluate(`document.activeElement.dataset.nodeProp`),'text');
 });
 await scenario('MOVE_OVERLAP_CLAMP_UNDO',async()=>{
  await select('v4-one');const before=await read(`return root.children[0]`),from=center(await nodeRect('v4-one')),to=center(await nodeRect('v4-two'));
  await drag(from,to);await settled();
  assert.deepEqual(await read(`return root.children[0].children[0].area`),{x1:2,y1:1,x2:3,y2:2});
  assert.equal(await read(`return root.children[0].rows`),3);await undo();assert.deepEqual(await read(`return root.children[0]`),before);
  await select('v4-one');const r=await nodeRect('v4-a');await drag(center(await nodeRect('v4-one')),{x:r.x+r.width-2,y:r.y+r.height-2});await settled();
  assert.deepEqual(await read(`return root.children[0].children[0].area`),{x1:4,y1:3,x2:5,y2:4});await undo();
 });
 await scenario('RESIZE_AND_CANCEL',async()=>{
  await select('v4-one');const from=center(await rect('.canvas-handle.se')),target=await nodeRect('v4-two');
  await drag(from,{x:target.x+target.width,y:target.y+target.height});await settled();
  assert.equal(await read(`return root.children[0].children[0].area.x2`),3);await undo();
  await select('v4-one');const before=await read('return root'),p=center(await nodeRect('v4-one')),q=center(await nodeRect('v4-two'));
  await mouse('mousePressed',p,{buttons:1});await mouse('mouseMoved',q,{buttons:1});await key('Escape');await mouse('mouseReleased',q);
  assert.deepEqual(await read('return root'),before);
 });
 await scenario('MULTI_MOVE_DUPLICATE_DELETE_KEYBOARD',async()=>{
  await select('v4-one');await tap(center(await nodeRect('v4-two')),8);
  assert.equal(await evaluate(`document.querySelectorAll('.canvas-selection').length`),2);
  const area=await read('return root.children[0].children.slice(0,2).map(n=>n.area)');
  const from=center(await nodeRect('v4-two')),parent=await nodeRect('v4-a');await drag(from,{x:from.x,y:parent.y+parent.height-5});await settled();
  const moved=await read('return root.children[0].children.slice(0,2).map(n=>n.area)');assert.equal(moved[0].y1,3);assert.equal(moved[1].y1,3);await undo();
  await select('v4-one');await tap(center(await nodeRect('v4-two')),8);await key('d',2);await settled();
  assert.equal(await read('return root.children[0].children.length'),7);
  assert.deepEqual(await read('return root.children[0].children.slice(-2).map(n=>n.area)'),area);
  await key('Delete');await settled();assert.equal(await read('return root.children[0].children.length'),5);await undo();await undo();
  await select('v4-one');await evaluate(`document.querySelector('.canvas-viewport').focus();true`);await key('ArrowRight');await settled();assert.equal(await read('return root.children[0].children[0].area.x1'),2);await undo();
 });
 await scenario('REPARENT_EXISTING_GRID',async()=>{
  await select('v4-image');const before=await read('return root.children[1]');const target=await nodeRect('v4-b');
  await drag(center(await nodeRect('v4-image')),{x:target.x+target.width*.25,y:target.y+target.height*.25},2);await settled();
  assert.equal(await read(`return root.children[1].children.at(-1).id`),'v4-image');
  assert.deepEqual(await read(`return root.children[1].children.at(-1).area`),{x1:1,y1:1,x2:3,y2:3});
  assert.equal(await read(`return root.children[1].rows`),before.rows);await undo();
 });
 await scenario('INTRINSIC_TRACKS_AND_MARQUEE',async()=>{
  // Pan into the lower half, then use actual rendered row heights.
  const p=center(await rect('.canvas-viewport'));await mouse('mouseWheel',p,{deltaY:320,deltaX:0});
  await select('v4-short');const short=await nodeRect('v4-short'),from={x:short.x+short.width*.25,y:short.y+short.height/2},target=await nodeRect('v4-tall');await drag(from,{x:from.x,y:target.y+target.height/2});await settled();
  assert.equal(await read('return root.children[2].children[0].area.y1'),2,'intrinsic row move');await undo();
  await click('[data-view="fit"]');await select('v4-one');
  const a=await nodeRect('v4-one'),b=await nodeRect('v4-two');await drag({x:a.x-3,y:a.y-3},{x:b.x+b.width+2,y:b.y+b.height+2},8);
  assert.equal(await evaluate(`document.querySelectorAll('.canvas-selection').length`),2,'marquee selection');
  if(screenshots)await capture('canvas-selection','v4-studio');
 });
 const dropAsset=async(p,id='facade')=>{
  const data={items:[{mimeType:'application/x-ta-asset',data:id}],dragOperationsMask:1};
  await command('Input.dispatchDragEvent',{type:'dragEnter',...p,data});await command('Input.dispatchDragEvent',{type:'dragOver',...p,data});
  await command('Input.dispatchDragEvent',{type:'drop',...p,data});await settled();
 };
 await scenario('UNIFIED_LIBRARY_BOUND_REPLACEMENT',async()=>{
  await select('v4-image');await click('[data-act="pick-image"]');
  assert.ok(await evaluate(`Boolean(document.querySelector('.image-browser'))&&!document.querySelector('[role="dialog"]')`));
  await click('[data-act="choose-image"][data-id="house"]');await settled();assert.equal(await read('return d.pages.find(p=>p.id===\'v4-test\').cover'),'house');
  assert.equal(await read('return root.children[0].children.find(n=>n.id===\'v4-image\').source'),'{{cover}}');await undo();
  await dropAsset(center(await nodeRect('v4-image')));assert.equal(await read('return d.pages.find(p=>p.id===\'v4-test\').cover'),'facade');
  assert.equal(await read('return root.children[0].children.find(n=>n.id===\'v4-image\').fit'),'cover');await undo();
  await select('v4-image');await click('[data-act="clear-image"]');await settled();assert.equal(await read('return d.pages.find(p=>p.id===\'v4-test\').cover'),'');assert.equal(await read('return root.children[0].children.find(n=>n.id===\'v4-image\').source'),'{{cover}}');await undo();
  if(screenshots)await capture('images-browser','v4-studio');
 });
 await scenario('LIBRARY_INSERT_AND_GENERATED_REJECTION',async()=>{
  const before=await read('return root.children[1].children.length'),target=await nodeRect('v4-b');
  await dropAsset({x:target.x+target.width*.3,y:target.y+target.height*.3});
  assert.equal(await read('return root.children[1].children.length'),before+1);assert.equal(await read('return root.children[1].children.at(-1).fit'),'contain');await undo();
  const all=await read('return d');const p=center(await rect('.canvas-viewport'));await mouse('mouseWheel',p,{deltaY:320,deltaX:0});
  await dropAsset(center(await nodeRect('v4-generated')));assert.deepEqual(await read('return d'),all);await click('[data-view="fit"]');
 });
 const png=path.join(dataRoot,'one.png'),bad=path.join(dataRoot,'bad.txt'),badPng=path.join(dataRoot,'broken.png');
 await writeFile(png,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
 await writeFile(bad,'not an image');await writeFile(badPng,'invalid raster');
 const dropFiles=async(p,files)=>{const data={items:[],files,dragOperationsMask:1};await command('Input.dispatchDragEvent',{type:'dragEnter',...p,data});await command('Input.dispatchDragEvent',{type:'dragOver',...p,data});if(screenshots)await capture('drop-preview','v4-studio');await command('Input.dispatchDragEvent',{type:'drop',...p,data});await settled()};
 await scenario('FILES_MULTIPLE_PARTIAL_AND_ONE_UNDO',async()=>{
  const before=await read('return d'),b=await nodeRect('v4-b');await dropFiles({x:b.x+b.width*.2,y:b.y+b.height*.2},[png,png,bad,badPng]);
  assert.equal(await read('return root.children[1].children.length'),3);
  const placed=await read('return root.children[1].children.slice(-2)');assert.deepEqual(placed[0].area,placed[1].area);
  assert.ok(await evaluate(`document.querySelector('.image-browser-progress').textContent.includes('bad.txt')&&document.querySelector('.image-browser-progress').textContent.includes('broken.png')`));
  const uploaded=(await read('return d.assets')).slice(-2);await undo();assert.deepEqual(await read('return d'),before);
  for(const a of uploaded)assert.ok((await readFile(path.join(dataRoot,a.src))).length>0,'undo retains binary');
 });
 await scenario('FILES_BOUND_REPLACEMENT_AND_INVALID_DESTINATION',async()=>{
  const before=await read('return d');await dropFiles(center(await nodeRect('v4-image')),[png]);
  assert.notEqual(await read('return d.pages.find(p=>p.id===\'v4-test\').cover'),before.pages.find(p=>p.id==='v4-test').cover);await undo();assert.deepEqual(await read('return d'),before);
  const p=center(await rect('.canvas-viewport'));await mouse('mouseWheel',p,{deltaY:320,deltaX:0});await dropFiles(center(await nodeRect('v4-generated')),[png]);assert.deepEqual(await read('return d'),before);await click('[data-view="fit"]');
 });
 await scenario('REDUCED_MOTION_AND_ROOT',async()=>{
  await command('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-view="fit"]')).transitionDuration`),'0s');
  await select('v4-root');assert.equal(await evaluate(`document.querySelectorAll('.canvas-handle').length`),0);
  const before=await read('return d');await evaluate(`document.querySelector('.canvas-viewport').focus();true`);await key('Delete');assert.deepEqual(await read('return d'),before);
 });
 await scenario('CONTEXT_MENU_AND_READING_ORDER',async()=>{
  const p=center(await nodeRect('v4-over'));
  await mouse('mousePressed',p,{button:'right',clickCount:1});await mouse('mouseReleased',p,{button:'right',clickCount:1});
  await evaluate(`[...document.querySelectorAll('.canvas-menu button')].find(b=>b.textContent==='v4-under').click();true`);
  assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),'v4-under');
  await click('[data-selection-menu]');await evaluate(`[...document.querySelectorAll('.canvas-menu button')].find(b=>b.textContent==='Bring forward').click();true`);await settled();
  assert.equal(await read('return root.children[0].children.at(-1).id'),'v4-under');await tap(p);
  assert.equal(await evaluate(`document.querySelector('.canvas-selection').dataset.selectedId`),'v4-under');await undo();
 });
 await scenario('SCOPE_CANCEL_AND_PROTECTED_OBJECTS',async()=>{
  await select('v4-one');const before=await read('return d'),from=center(await nodeRect('v4-one')),to=center(await nodeRect('v4-two'));
  await mouse('mousePressed',from,{buttons:1});await mouse('mouseMoved',to,{buttons:1});
  await evaluate(`window.__TA_STUDIO__.navigate('page','home');true`);await mouse('mouseReleased',to);assert.deepEqual(await read('return d'),before);
  const logo=await evaluate(`(()=>{const d=window.__TA_STUDIO__.getData(),c=d.components.find(c=>c.id===d.site.chrome.navigation);window.__TA_STUDIO__.navigate('component',c.id);return c.blocks[0].children.find(n=>n.variant==='site-logo').id})()`);
  await select(logo);await evaluate(`document.querySelector('.canvas-viewport').focus();true`);await key('d',2);await key('Delete');assert.deepEqual(await read('return d'),before);
  const slot=await evaluate(`(()=>{const d=window.__TA_STUDIO__.getData(),t=d.templates.find(t=>t.id==='page-general');window.__TA_STUDIO__.navigate('template',t.id);return t.blocks[0].id})()`);
  await select(slot);await evaluate(`document.querySelector('.canvas-viewport').focus();true`);await key('d',2);await key('Delete');assert.deepEqual(await read('return d'),before);
  await evaluate(`window.__TA_STUDIO__.navigate('page','v4-test');true`);
 });
 await scenario('LARGE_COMPOSITION_POINTER',async()=>{
  await evaluate(`(()=>{const d=window.__TA_STUDIO__.getData(),b=d.pages.find(p=>p.id==='v4-test').composition.children[1];for(let i=0;i<320;i++)b.children.push({id:'v4-stress-'+i,type:'text',text:'Stack '+i,style:'caption',area:{x1:2,y1:1,x2:3,y2:2}});window.__TA_STUDIO__.navigate('data');document.querySelector('#jsonEditor').value=JSON.stringify(d);document.querySelector('[data-act="apply-json"]').click()})()`);await settled();
  await evaluate(`window.__TA_STUDIO__.navigate('page','v4-test');true`);await select('v4-stress-319');
  const b=await nodeRect('v4-b'),start=center(await nodeRect('v4-stress-319'));
  await drag(start,{x:b.x+b.width*.25,y:b.y+b.height*.75});await settled();
  assert.deepEqual(await read(`return root.children[1].children.at(-1).area`),{x1:1,y1:2,x2:2,y2:3});
  assert.equal(await read('return root.children[1].rows'),2);
 });
 await scenario('REVISION_CANCEL_AND_UPLOAD_CONFLICT',async()=>{
  await select('v4-one');const before=await read('return d'),from=center(await nodeRect('v4-one')),to=center(await nodeRect('v4-two'));
  await mouse('mousePressed',from,{buttons:1});await mouse('mouseMoved',to,{buttons:1});
  await evaluate(`(async()=>{const r=await fetch('/api/data'),d=await r.json();d.site.name='V4 external revision';const saved=await fetch('/api/data',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':r.headers.get('etag')},body:JSON.stringify(d)});if(!saved.ok)throw Error('External save failed');window.dispatchEvent(new Event('focus'))})()`);
  await waitFor(`document.querySelector('#saved').textContent==='NEW FILE CHANGES'`,'external revision notice');
  await mouse('mouseReleased',to);assert.deepEqual(await read('return d'),before);
  await evaluate(`window.confirm=()=>true;document.querySelector('#reloadBtn').click();true`);
  await waitFor(`window.__TA_STUDIO__.getData().site.name==='V4 external revision'`,'explicit reload');
  await evaluate(`window.__TA_STUDIO__.navigate('page','v4-test');true`);
  const assetsBefore=await read('return d.assets.length');
  // A second edit is deliberately not announced, so the upload's If-Match must reject it.
  await evaluate(`(async()=>{const r=await fetch('/api/data'),d=await r.json();d.site.name='V4 protected disk revision';await fetch('/api/data',{method:'PUT',headers:{'Content-Type':'application/json','If-Match':r.headers.get('etag')},body:JSON.stringify(d)})})()`);
  const p=center(await nodeRect('v4-image')),data={items:[],files:[png],dragOperationsMask:1};
  await command('Input.dispatchDragEvent',{type:'dragEnter',...p,data});await command('Input.dispatchDragEvent',{type:'dragOver',...p,data});await command('Input.dispatchDragEvent',{type:'drop',...p,data});
  await waitFor(`document.querySelector('#saved').textContent.includes('UNSAVED CHANGES')`,'upload conflict');
  assert.equal(await read('return d.assets.length'),assetsBefore);
  const disk=await (await fetch(url+'/api/data')).json();assert.equal(disk.site.name,'V4 protected disk revision');assert.equal(disk.assets.length,assetsBefore);
 });
 console.log('V4_STUDIO_OK real Chromium canvas and file-drop journeys');
});
