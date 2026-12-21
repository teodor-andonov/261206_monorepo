import assert from 'node:assert/strict';
import {withStudioBrowser} from './studio-browser-session.mjs';

await withStudioBrowser(async({evaluate,command,capture})=>{
 const review=process.argv.includes('--capture')?capture:async()=>{};
 const click=s=>evaluate(`document.querySelector(${JSON.stringify(s)}).click();true`);
 const settled=()=>evaluate(`new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`);
 await evaluate(`window.__TA_STUDIO__.navigate('page','home');document.fonts.ready`);
 await click('[data-view="fit"]');await settled();
 const root=await evaluate(`window.__TA_STUDIO__.getData().pages.find(p=>p.id==='home').composition.id`);
 const design=await evaluate(`document.querySelector('.canvas-stage main').innerHTML`);
 assert.equal(await evaluate(`document.querySelectorAll('.canvas-stage [data-node-id="${root}"]').length`),1);
 assert.equal(await evaluate(`getComputedStyle(document.querySelector('.canvas-stage main')).padding`),'0px');
 const outlines=()=>evaluate(`Array.from(document.querySelectorAll('.canvas-stage .card')).map(n=>[n.dataset.nodeId,getComputedStyle(n).outlineStyle,getComputedStyle(n).outlineWidth,getComputedStyle(n).outlineColor])`);
 await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:10,y:10});
 const before=await outlines();
 const point=await evaluate(`(()=>{const r=document.querySelector('.canvas-stage .card-hero-copy').getBoundingClientRect();return {x:r.left+10,y:r.top+10}})()`);
 await command('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await settled();
 assert.deepEqual(await outlines(),before,'hover must preserve every authored outline');
 await review('home-design','content-box');
 await click('[data-mode="preview"]');await settled();
 const preview=await evaluate(`(()=>{const m=document.querySelector('.webpage main');return {boxes:m.querySelectorAll(':scope > .card').length,neutral:!m.classList.contains('card'),padding:getComputedStyle(m).padding,html:m.innerHTML}})()`);
 assert.equal(preview.boxes,1);assert.equal(preview.neutral,true);assert.equal(preview.padding,'0px');
 // Editor-only data attributes and chosen state differ, but authored Box count must match.
 assert.equal((preview.html.match(/class="card /g)||[]).length,(design.match(/class="card /g)||[]).length);
 await review('home-preview','content-box');
 await evaluate(`window.__TA_STUDIO__.navigate('record',{collection:'projects',record:'p-balkan'});true`);
 await click('[data-mode="preview"]');await settled();await review('project-preview','content-box');
 await evaluate(`window.__TA_STUDIO__.navigate('template','page-general');true`);
 await click('[data-mode="design"]');await settled();
 const slot=await evaluate(`window.__TA_STUDIO__.getData().templates.find(t=>t.id==='page-general').blocks[0].id`);
 await click(`[data-act="select-node"][data-id="${slot}"]`);
 assert.equal(await evaluate(`document.querySelector('#inspectBody .property-heading strong').textContent`),'Content Box');
 assert.equal(await evaluate(`document.querySelectorAll('#inspectBody [data-node-style-ref],#inspectBody [data-node-field="columns"]').length`),0);
 // Adding a shared section creates a useful parent with siblings, never fills the placeholder.
 await click('[data-act="show-blocks"]');await click('[data-act="insert-block"][data-type="heading"]');await settled();
 const template=await evaluate(`window.__TA_STUDIO__.getData().templates.find(t=>t.id==='page-general')`);
 assert.equal(template.blocks.length,1);assert.equal(template.blocks[0].children.length,2);
 assert.equal(template.blocks[0].padding,'x0');assert.equal(template.blocks[0].children[0].slot,'main');
 assert.equal(template.blocks[0].children[0].children.length,0);
 console.log('CONTENT_BOX_BROWSER_OK: single rendered Box, neutral main, stable hover outlines, ownership controls, shared-section authoring');
});
