import assert from 'node:assert/strict';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { openProject, saveDraft } from '../src/tools/project/project.js';
import { createRuntime } from '../src/tools/model/runtime.js';
import { createEvaluator } from '../src/tools/model/execute.js';
import { findCanvasElement, replaceCanvasElement, validateCanvasElements } from '../src/tools/project/canvases.js';

test('preview reuses accepted native work and cancellation or edits cannot replace it', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-lifecycle-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../projects/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const project = await openProject(files);
  let counter = 0;
  let unblock;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const runtime = createRuntime(project, () => {
    const worker = ++counter;
    return {
      run(action) {
        if (worker > 1) { markStarted(); return new Promise((resolve) => { unblock = resolve; }); }
        return Promise.resolve({ records: [{ id: action === 'build' ? 'initial' : 'preview' }], tessellationMs: 0 });
      },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('frame');
  await runtime.rebuild('frame', { tolerance: 0.1 });
  assert.equal(counter, 1);
  assert.equal(runtime.model('frame').records[0].id, 'preview');
  const pending = runtime.rebuild('frame', { force: true });
  const cancelled = assert.rejects(pending, /cancelled|superseded/);
  await started;
  runtime.cancel('frame');
  unblock({ records: [{ id: 'obsolete' }] });
  await cancelled;
  assert.equal(runtime.model('frame').records[0].id, 'preview');
  const path = 'models/frame/model.json';
  const original = await files.readText(path);
  await files.write(path, '{ "width": 8 }');
  await assert.rejects(saveDraft(files, path, original, '{ "width": 9 }'), /changed on disk/);
  await assert.rejects(runtime.exportModel('frame', 'step'), /Rebuild/);
});

test('cancelling a dependency build stops the active child before the target starts', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../projects/canopy-study/', import.meta.url)));
  const project = await openProject(files);
  let counter = 0;
  let unblock;
  let markStarted;
  const started = new Promise((resolve) => { markStarted = resolve; });
  const runtime = createRuntime(project, () => {
    counter++;
    return {
      run() { markStarted(); return new Promise((resolve) => { unblock = resolve; }); },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());
  const pending = runtime.rebuild('canopy');
  const cancelled = assert.rejects(pending, /cancelled|superseded/);
  await started;
  runtime.cancel('canopy');
  unblock({ records: [], tessellationMs: 0 });
  await cancelled;
  assert.equal(counter, 1);
  assert.equal(runtime.model('reference').status, 'cancelled');
  assert.equal(runtime.model('canopy').status, 'cancelled');
});

test('Build All and individual rebuilds use saved settings and pass scoped results downstream', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-model-settings-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../projects/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const path = 'models/canopy/model.json';
  const settings = JSON.parse(await files.readText(path));
  await files.write(path, JSON.stringify({ ...settings, buildScope: 'supports', previewTolerance: 0.15 }));
  const project = await openProject(files);
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action === 'geometry') return {};
      if (action === 'step') return { data: 'STEP fixture', keys: [] };
      if (action === 'build') {
        builds.push([payload.id, payload.scope, payload.tolerance]);
        if (payload.id === 'check') {
          assert(Object.values(payload.inputs).some(({ records }) => records.some(({ id }) => id === 'supports')));
        }
        return { records: payload.scope ? [{ id: payload.scope }] : [], tessellationMs: 0 };
      }
      return { records: [{ id: 'supports' }], tessellationMs: 0 };
    },
    close() {},
  }), async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('check');
  assert.deepEqual(builds.find(([id]) => id === 'canopy'), ['canopy', 'supports', 0.15]);
  builds.length = 0;
  const results = await runtime.buildAll();
  const ids = results.map(([id]) => id);
  assert.equal(ids.length, project.models.length);
  assert.equal(new Set(ids).size, ids.length);
  assert(ids.indexOf('reference') < ids.indexOf('canopy'));
  assert(ids.indexOf('canopy') < ids.indexOf('check'));
  assert(!builds.some(([id]) => id === 'canopy'));
  assert(!builds.some(([id]) => id === 'reference'));
  assert(results.every(([id, result]) => result.status === 'ready' && result.scope === (id === 'canopy' ? 'supports' : null)));
  await files.write('exports/MODEL-CHECK.EVALUATION.OBJECTS.JSON', 'existing sidecar');
  const { path: exported, artifacts } = await runtime.exportModel('check', 'step');
  assert.deepEqual(artifacts, ['exports/model-check.evaluation-2.step', 'exports/model-check.evaluation-2.objects.json']);
  assert.equal(exported, artifacts[0]);
  assert.equal(JSON.parse(await files.readText(artifacts[1])).geometry, 'model-check.evaluation-2.step');
  assert.equal(await files.readText('exports/MODEL-CHECK.EVALUATION.OBJECTS.JSON'), 'existing sidecar');
  await files.remove('exports');
  assert.equal((await runtime.rebuild('check', { force: true })).status, 'ready');
  assert(!(await files.list('.')).some(({ name }) => name === 'exports'));
});

test('incremental rebuilds skip unchanged work and invalidate only affected Models', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-incremental-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../projects/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const calls = [];
  let failPreview = false;
  const runtime = createRuntime(await openProject(files), () => {
    let id;
    return {
      async run(action, payload) {
        if (action === 'build') id = payload.id;
        calls.push([action, id]);
        if (action === 'geometry') return {};
        if (action === 'preview' && failPreview) throw new Error('preview failed');
        return { records: [{ id }], tessellationMs: 0 };
      },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());

  await runtime.buildAll();
  calls.length = 0;
  await runtime.buildAll();
  await runtime.rebuild('check');
  assert.deepEqual(calls, []);

  const path = 'models/canopy/model.json';
  const descriptor = JSON.parse(await files.readText(path));
  const accepted = runtime.model('canopy');
  const { records, version } = accepted;
  await files.write(path, JSON.stringify({ ...descriptor, previewTolerance: 0.25 }));
  failPreview = true;
  await assert.rejects(runtime.buildAll(), /preview failed/);
  assert.equal(runtime.model('canopy').records, records);
  assert.equal(runtime.model('canopy').version, version);
  assert.equal(runtime.model('canopy').status, 'failed');
  assert.deepEqual(calls.splice(0), [['preview', 'canopy']]);

  failPreview = false;
  await runtime.buildAll();
  assert.deepEqual(calls.splice(0), [['preview', 'canopy']]);
  assert.equal(runtime.model('canopy').version, version);
  await runtime.rebuild('canopy', { tolerance: 0.1 });
  assert.deepEqual(calls.splice(0), [['preview', 'canopy']]);
  await runtime.buildAll();
  assert.deepEqual(calls.splice(0), [['preview', 'canopy']]);

  const source = 'models/canopy/main.js';
  await files.write(source, (await files.readText(source)) + '\n// Changed source\n');
  await runtime.buildAll();
  assert.deepEqual(calls.splice(0), [
    ['geometry', 'reference'], ['build', 'canopy'],
    ['geometry', 'canopy'], ['build', 'check'],
  ]);
  await runtime.rebuild('canopy', { force: true });
  assert.deepEqual(calls.splice(0), [['geometry', 'reference'], ['build', 'canopy']]);
  await runtime.buildAll();
  assert.deepEqual(calls, [['geometry', 'canopy'], ['build', 'check']]);
});

test('Build All preflights invalid inputs and stops on failure or cancellation', async (t) => {
  const files = nodeProjectFiles(fileURLToPath(new URL('../projects/canopy-study/', import.meta.url)));
  const project = await openProject(files);
  const reference = project.models.find(({ descriptor }) => descriptor.id === 'reference').descriptor;
  let behavior = 'fail';
  let start;
  let settle;
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action !== 'build') return [];
      builds.push(payload.id);
      if (payload.id === 'canopy') {
        if (behavior === 'fail') throw new Error('model failed');
        start();
        await new Promise((resolve) => { settle = resolve; });
      }
      return { records: [], tessellationMs: 0 };
    },
    close() {},
  }), async () => '');
  t.after(() => runtime.close());
  reference.inputs = { loop: 'canopy' };
  await assert.rejects(runtime.buildAll(), /cycle/);
  reference.inputs = { missing: 'nowhere' };
  await assert.rejects(runtime.buildAll(), /nowhere is missing/);
  assert.deepEqual(builds, []);
  delete reference.inputs;
  await assert.rejects(runtime.buildAll(), /model failed/);
  assert.deepEqual(builds.splice(0), ['reference', 'canopy']);
  assert.equal(runtime.model('reference').status, 'ready');
  behavior = 'block';
  const started = new Promise((resolve) => { start = resolve; });
  const cancelled = assert.rejects(runtime.buildAll(), /cancelled/);
  await started;
  runtime.cancelAll();
  settle();
  await cancelled;
  assert.deepEqual(builds, ['canopy']);
  assert.equal(runtime.model('canopy').status, 'cancelled');
  assert.equal(runtime.model('reference').status, 'ready');
});

test('authored properties update effective records without native work and invalidate consumers', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-authored-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../projects/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  const calls = [];
  const consumed = [];
  const runtime = createRuntime(await openProject(files), () => {
    let id;
    return {
      async run(action, payload) {
        if (action === 'build') id = payload.id;
        calls.push([action, id]);
        if (action === 'geometry') return {};
        if (id === 'check') consumed.push(Object.values(payload.inputs).flatMap(({ records }) => records));
        return { records: [{ id, modelId: id, generated: id }], tessellationMs: 0 };
      },
      close() {},
    };
  }, async () => '');
  t.after(() => runtime.close());
  await runtime.rebuild('check');
  const grid = () => runtime.model('canopy');
  const generated = grid().generatedRecords;
  const version = grid().version;
  const path = 'models/canopy/properties.json';
  calls.length = 0;
  const data = { canopy: { tags: ['A', 'B'], count: 3,
    links: [{ target: { $ref: 'reference/reference' }, missing: { $ref: 'reference/missing' } }],
  }, missing: { note: 'keep' } };
  await files.write(path, JSON.stringify(data));
  await runtime.refresh(await openProject(files));
  assert.equal(grid().status, 'ready');
  assert.equal(grid().generatedRecords, generated);
  assert.equal(grid().version, version + 1);
  assert.deepEqual(grid().records[0], { id: 'canopy', modelId: 'canopy', generated: 'canopy', ...data.canopy });
  assert.deepEqual(generated[0], { id: 'canopy', modelId: 'canopy', generated: 'canopy' });
  assert.deepEqual(grid().authoredProperties, data);
  assert(grid().diagnostics.some(diagnostic => diagnostic.code === 'unresolved-reference' &&
    diagnostic.reference === 'reference/missing' && diagnostic.path.join('.') === 'links.0.missing'));
  assert(!grid().diagnostics.some(diagnostic => diagnostic.reference === 'reference/reference'));
  assert(grid().diagnostics.some(diagnostic => diagnostic.code === 'unresolved-authored-object' && diagnostic.id === 'missing'));
  assert.deepEqual(calls, []);
  assert.equal(runtime.model('check').status, 'stale');
  await runtime.rebuild('check');
  assert(consumed.at(-1).some((record) => record.id === 'canopy' && record.tags?.length === 2));
  assert(!calls.some(([action, id]) => action === 'build' && id === 'canopy'));
  const effective = grid().records;
  await files.write(path, JSON.stringify({ canopy: { generated: 'overwrite' } }));
  await runtime.refresh(await openProject(files));
  assert.equal(grid().status, 'stale');
  assert.match(grid().error, /collides with generated/);
  assert.equal(grid().records, effective);
  await files.write(path, JSON.stringify({ canopy: { tags: ['C'] }, missing: data.missing }));
  calls.length = 0;
  await runtime.refresh(await openProject(files));
  assert.equal(grid().status, 'ready');
  assert.deepEqual(grid().records[0], { id: 'canopy', modelId: 'canopy', generated: 'canopy', tags: ['C'] });
  assert.deepEqual(calls, []);
  assert.deepEqual(JSON.parse(await files.readText(path)).missing, data.missing);
});


test('Canvas evaluation uses saved dependencies and skips layout-only changes', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-canvas-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../projects/canopy-study/', import.meta.url), root, { recursive: true });
  const files = nodeProjectFiles(root);
  let project = await openProject(files);
  const path = 'canvases/frame-analysis/canvas.json';
  const builds = [];
  const runtime = createRuntime(project, () => ({
    async run(action, payload) {
      if (action === 'geometry') return {};
      if (action === 'build') builds.push(payload.id);
      return { records: [], graphics: [], tessellationMs: 0 };
    }, close() {},
  }), async () => '');
  t.after(() => runtime.close());
  assert(runtime.needsCanvasEvaluation('frame-analysis'));
  await runtime.rebuildCanvas('frame-analysis');
  assert(builds.includes('frame'));
  assert.equal(builds.at(-1),'frame-analysis');
  assert(!runtime.needsCanvasEvaluation('frame-analysis'));
  builds.length = 0;
  let descriptor = JSON.parse(await files.readText(path));
  descriptor.views[0].rect.x += 1;
  descriptor.elements[0].x += 1;
  await files.write(path, JSON.stringify(descriptor));
  project = await openProject(files);
  await runtime.refresh(project);
  assert(!runtime.needsCanvasEvaluation('frame-analysis'));
  await runtime.rebuildCanvas('frame-analysis');
  assert.deepEqual(builds, []);
  descriptor.computation.parameters.clearance += 1;
  await files.write(path, JSON.stringify(descriptor));
  project = await openProject(files);
  await runtime.refresh(project);
  assert(runtime.needsCanvasEvaluation('frame-analysis'));
  await runtime.rebuildCanvas('frame-analysis');
  assert.deepEqual(builds, ['frame-analysis']);
  assert(!runtime.needsCanvasEvaluation('frame-analysis'));
});
test('authored and generated groups share recursive validation and stable identity', () => {
  const child = { id:'label', name:'Label', type:'text', x:0,y:0,width:10,height:5,size:3,text:'before' };
  const group = { id:'group', name:'Group', type:'group', x:0,y:0,width:20,height:10,children:[child] };
  validateCanvasElements([group]);
  assert.equal(findCanvasElement([group],'label'),child);
  const updated = replaceCanvasElement([group],'label',{...child,text:'after'});
  assert.equal(findCanvasElement(updated,'label').text,'after');
  assert.equal(child.text,'before');
  assert.throws(() => validateCanvasElements([group,child]), /duplicate/);
});


test('removed and replaced Models evict published Objects, close workers and invalidate consumers', async (t) => {
  const root=await mkdtemp(join(tmpdir(),'archbook-eviction-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await cp(new URL('../projects/canopy-study/',import.meta.url),root,{recursive:true});
  const files=nodeProjectFiles(root);
  const builds=[], closed=[], publications=[];
  const runtime=createRuntime(await openProject(files),()=>{
    let id;
    return { async run(action,payload) {
      if(action==='geometry') return {};
      if(action==='build') { id=payload.id; builds.push(id); }
      return {records:[{modelId:id,id:id+'-record'}],graphics:[],tessellationMs:0};
    },close(){closed.push(id);} };
  },async()=>'',(id,value)=>publications.push([id,value]));
  t.after(()=>runtime.close());
  await runtime.rebuild('check');
  await runtime.rebuildCanvas('frame-analysis');
  const accepted=runtime.model('canopy'), consumer=runtime.model('check'), before=runtime.records();
  assert(Object.isFrozen(accepted));
  assert(Object.isFrozen(before));
  assert.equal(accepted.worker,undefined);
  assert.equal(runtime.states,undefined);
  assert.equal(runtime.canvasStates,undefined);
  assert.equal(runtime.records(),before);
  const path='models/canopy/model.json';
  const descriptor=JSON.parse(await files.readText(path));
  await files.write('models/canopy/properties.json','{"canopy-record":{"review":"preserved"}}');
  await files.remove(path);
  await runtime.refresh(await openProject(files));
  assert.equal(runtime.model('canopy'),undefined);
  assert(!runtime.records().some(r=>r.modelId==='canopy'));
  assert.notEqual(runtime.records(),before);
  assert.equal(runtime.model('check').status,'stale');
  assert.equal(runtime.model('check').records,consumer.records);
  assert.equal(closed.filter(id=>id==='canopy').length,1);
  assert.equal(await runtime.fresh('canopy'),false);
  assert.equal(runtime.model('canopy'),undefined);
  assert.equal(JSON.parse(await files.readText('models/canopy/properties.json'))['canopy-record'].review,'preserved');
  await assert.rejects(runtime.rebuild('check'),/canopy is missing/);
  // Reintroducing the same ID must not accidentally validate old consumers
  // just because the new worker's numeric version happens to equal the old one.
  await files.write(path,JSON.stringify(descriptor));
  await runtime.refresh(await openProject(files));
  await runtime.rebuild('canopy');
  assert.equal(runtime.model('canopy').version,accepted.version);
  assert.equal(runtime.model('check').status,'stale');
  assert.equal(await runtime.fresh('check'),false);
  assert.equal(runtime.model('canopy').records[0].review,'preserved');
  builds.length=0;
  await runtime.rebuild('check');
  assert.deepEqual(builds,['check']);
  await files.write(path,JSON.stringify({...descriptor,engine:descriptor.engine==='replicad'?'smlib':'replicad'}));
  await runtime.refresh(await openProject(files));
  assert.equal(runtime.model('canopy'),undefined);
  assert.equal(closed.filter(id=>id==='canopy').length,2);
  assert.equal(runtime.model('check').status,'stale');
  // Remove the upstream used by the generated Canvas.
  const framePath='models/frame/model.json';
  const generated=runtime.canvas('frame-analysis').records;
  await files.remove(framePath);
  await runtime.refresh(await openProject(files));
  assert.equal(runtime.model('frame'),undefined);
  assert.equal(runtime.canvas('frame-analysis').status,'stale');
  assert.equal(runtime.canvas('frame-analysis').records,generated);
  assert(runtime.needsCanvasEvaluation('frame-analysis'));
  await assert.rejects(runtime.canvasExportData('frame-analysis'),/Rebuild/);
  assert(publications.some(([id,result])=>id==='frame'&&result.status==='removed'));
});

test('a deleted Model cannot publish late worker results or recreate an evicted state', async(t)=>{
  const root=await mkdtemp(join(tmpdir(),'archbook-eviction-race-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await cp(new URL('../projects/canopy-study/',import.meta.url),root,{recursive:true});
  const files=nodeProjectFiles(root);
  let started,release,calls=0,closes=0;
  const running=new Promise(resolve=>{started=resolve;});
  const runtime=createRuntime(await openProject(files),()=>{
    const worker=++calls;
    return {async run(action,payload){
      if(worker===2){started();return new Promise(resolve=>{release=resolve;});}
      return {records:[{modelId:payload.id,id:'accepted'}],tessellationMs:0};
    },close(){closes++;}};
  },async()=> '');
  t.after(()=>runtime.close());
  await runtime.rebuild('frame');
  const build=runtime.rebuild('frame',{force:true});
  const rejected=assert.rejects(build,/cancelled|superseded/);
  await running;
  await files.remove('models/frame/model.json');
  await runtime.refresh(await openProject(files));
  assert.equal(closes,2);
  assert.equal(runtime.model('frame'),undefined);
  assert.deepEqual(runtime.records(),[]);
  release({records:[{modelId:'frame',id:'obsolete'}]});
  await rejected;
  assert.equal(closes,2);
  assert.equal(runtime.model('frame'),undefined);
  assert.deepEqual(runtime.records(),[]);
  runtime.close();
  assert.equal(closes,2);
  await assert.rejects(runtime.rebuild('frame'),/closed|missing/);
});


test('adding or removing computation on a saved Canvas resets evaluation identity', async(t)=>{
  const root=await mkdtemp(join(tmpdir(),'archbook-canvas-mode-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await cp(new URL('../projects/canopy-study/',import.meta.url),root,{recursive:true});
  const files=nodeProjectFiles(root);
  const path='canvases/frame-analysis/canvas.json';
  const full=JSON.parse(await files.readText(path));
  const {computation,...layout}=full;
  await files.write(path,JSON.stringify(layout));
  const closed=[];
  const runtime=createRuntime(await openProject(files),()=>{
    let id;
    return {async run(action,payload){
      if(action==='geometry') return {};
      id=payload.id;
      return {records:[{modelId:id,id:'result'}],graphics:[],tessellationMs:0};
    },close(){closed.push(id);}};
  },async()=> '');
  t.after(()=>runtime.close());
  await runtime.rebuildCanvas('frame-analysis');
  assert.equal(runtime.canvas('frame-analysis').status,'ready');
  assert(!runtime.needsCanvasEvaluation('frame-analysis'));
  await files.write(path,JSON.stringify(full));
  await runtime.refresh(await openProject(files));
  assert.equal(runtime.canvas('frame-analysis'),undefined);
  assert(runtime.needsCanvasEvaluation('frame-analysis'));
  await runtime.rebuildCanvas('frame-analysis');
  assert.equal(runtime.canvas('frame-analysis').records.length,1);
  await files.write(path,JSON.stringify(layout));
  await runtime.refresh(await openProject(files));
  assert.equal(runtime.canvas('frame-analysis'),undefined);
  assert(closed.includes('frame-analysis'));
  assert(!runtime.needsCanvasEvaluation('frame-analysis'));
});


test('legacy SVG Canvas output normalises at the worker boundary without changing authored output', async () => {
  const legacy={id:'old',name:'Old graphic',x:0,y:0,width:20,height:10,
    svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"/>'};
  let result={graphics:[legacy]};
  const evaluate=createEvaluator(async()=>({build:()=>result}),()=>{throw new Error('Unexpected CAD export');});
  const payload={id:'legacy-sheet',canvas:true,inputs:{},parameters:{},tolerance:0.5};
  const build=()=>evaluate({action:'build',payload});
  const accepted=await build();
  assert.deepEqual(accepted.graphics,[{...legacy,type:'svg'}]);
  assert.equal(legacy.type,undefined);
  result={elements:[{...legacy,type:'svg'}]};
  assert.deepEqual((await build()).graphics,accepted.graphics);
  result={graphics:[legacy],elements:[]};
  await assert.rejects(build(),/Return elements or legacy graphics, not both/);
  assert.deepEqual((await evaluate({action:'preview',payload:{tolerance:0.5}})).graphics,accepted.graphics);
});
