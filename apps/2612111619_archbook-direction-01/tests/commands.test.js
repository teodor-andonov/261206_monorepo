import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommands } from '../src/core/commands.js';
import { headerCandidates, normalizeHeaderCommands } from '../src/core/header-commands.js';
import { requestModelRebuild, requestModelExport, requestCanvasExport, requestCanvasPdf } from '../src/app/project-operations.js';

test('one registration defines UI, toolbar eligibility and explicitly prepared request invocation',async()=>{
  const registry=createCommands(), calls=[];
  let available=true;
  const glyph=[];
  registry.add({id:'model.rebuild',label:'Rebuild active model',icon:glyph,available:()=>available,
    execute:id=>calls.push(['ui',id]),request:requestModelRebuild});
  registry.add({id:'context',label:'Contextual',icon:glyph,contextual:true,execute:id=>calls.push(['context',id])});
  registry.add({id:'ui',label:'UI only',icon:glyph,execute:()=>calls.push(['ui-only'])});
  registry.add({id:'request',label:'Request only',request:()=>async()=>({ok:true})});
  assert.deepEqual(registry.list().map(c=>c.id),['model.rebuild','ui']);
  assert.deepEqual(headerCandidates(registry.list()).map(c=>c.id),['model.rebuild','ui']);
  assert.deepEqual(normalizeHeaderCommands(['model.rebuild','context','request'],registry.list()),['model.rebuild']);
  assert.equal(registry.get('model.rebuild').icon,glyph);
  await registry.run('context','row');
  await registry.run('model.rebuild','active');
  available=false;
  await assert.rejects(registry.run('model.rebuild'),/unavailable/);
  await assert.rejects(registry.run('request'),/Unknown UI command/);
  const requests=registry.requestCommands({rebuild:async id=>{calls.push(['request',id]);return {records:[{}]};}});
  assert.deepEqual([...requests.keys()],['model.rebuild','request']);
  assert.throws(()=>requests.get('model.rebuild')({}),/modelId/);
  const prepared=requests.get('model.rebuild')({modelId:'saved-model'});
  assert.deepEqual(calls,[['context','row'],['ui','active']]);
  assert.equal((await prepared()).count,1);
  assert.deepEqual(calls.at(-1),['request','saved-model']);
  assert.deepEqual(await requests.get('request')({})(),{ok:true});
  assert.throws(()=>registry.add({id:'ui',label:'duplicate',icon:glyph,execute(){}}),/Duplicate/);
  assert.throws(()=>registry.add({id:'bad',label:'Bad',icon:glyph,contextual:true,toolbar:true,execute(){}}),/Invalid/);
});

test('request export arguments validate before executing and retain existing defaults',async()=>{
  const calls=[];
  const context={exportModel:async(...args)=>{calls.push(args);return {path:'model.step'};},
    artwork:async(...args)=>{calls.push(args);return {path:'sheet.pdf'};}};
  assert.throws(()=>requestModelExport({modelId:'grid',format:'pdf'},context),/Choose step or 3dm/);
  assert.throws(()=>requestCanvasExport({canvasId:'sheet',dpi:0},context),/Invalid dpi/);
  const model=requestModelExport({modelId:'grid',format:'step'},context);
  const canvas=requestCanvasExport({canvasId:'sheet'},context);
  assert.deepEqual(calls,[]);
  assert.deepEqual(await model(),{modelId:'grid',path:'model.step'});
  assert.deepEqual(await canvas(),{canvasId:'sheet',path:'sheet.pdf'});
  assert.deepEqual(calls,[['grid','step'],['sheet',{format:'pdf',dpi:150}]]);
});

test('combined Canvas PDF requests preserve page order and reject invalid selections before exporting', async () => {
  const calls = [];
  const context = { artworkPdf: async (...args) => {
    calls.push(args);
    return { path: 'exports/canvas-collection.pdf', pageCount: 2 };
  } };
  assert.throws(() => requestCanvasPdf({ canvasIds: [] }, context), /at least one Canvas/);
  assert.throws(() => requestCanvasPdf({ canvasIds: ['detail', 'detail'] }, context), /only once/);
  assert.throws(() => requestCanvasPdf({ canvasIds: ['detail', ''] }, context), /canvasId/);
  const order = ['detail', 'grid'];
  const exportPdf = requestCanvasPdf({ canvasIds: order }, context);
  assert.deepEqual(calls, []);
  assert.deepEqual(await exportPdf(), { canvasIds: order, path: 'exports/canvas-collection.pdf', pageCount: 2 });
  assert.deepEqual(calls, [[order, { dpi: 150 }]]);
});
