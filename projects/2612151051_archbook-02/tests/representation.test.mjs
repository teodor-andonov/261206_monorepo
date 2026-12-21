import assert from 'node:assert/strict';
import test from 'node:test';
import rhinoFactory from 'rhino3dm';
import { createCad, nativeGeometry } from '../src/cad-core.js';
import { evaluateStages } from '../src/evaluate.js';
import { createWorkspaceRepresentations } from '../src/workspace-representations.js';

const ref = (key, objectType, intent, required = true) => ({ key, type: 'object', objectType, intent, required });
const moduleWith = (controls, run) => ({ controls, run });
const model = (cad, x, color) => ({
  schema: { shape: 'geometry', status: 'text' },
  elements: [{ id: 'line', values: { shape: [cad.curve([[0, 0, 0], [x, 0, 0]])], status: color } }],
});
const viewData = modelId => ({ projection: 'orthographic', direction: [0, -1, 0], models: [modelId], scale: 10,
  colorBy: 'status', colors: { early: '#aa0000', late: '#0000aa' } });
const drawing = (type, ref) => ({ width: 80, height: 60,
  items: [{ id: 'placement', type, ref, width: 80, height: 60, x: 0, y: 0 }] });

test('View, nested Canvas and SVG resolve the actual stage and preserve earlier native geometry', async () => {
  const modules = new Map(Object.entries({
    build: moduleWith([ref('model', 'Model', 'write')], ({ config, cad }) => ({ [config.model]: model(cad, 3, 'early') })),
    finish: moduleWith([ref('model', 'Model', 'write')], ({ config, cad }) => ({ [config.model]: model(cad, config.length, 'late') })),
    view: moduleWith([ref('view', 'View', 'write'), ref('model', 'Model', 'read')],
      ({ config }) => ({ [config.view]: viewData(config.model) })),
    restyle: moduleWith([ref('view', 'View', 'write'), ref('model', 'Model', 'read', false)],
      ({ config, input }) => ({ [config.view]: {
        ...input[config.view], models: config.model ? [config.model] : input[config.view].models, scale: 12,
      } })),
    detail: moduleWith([ref('canvas', 'Canvas', 'write'), ref('view', 'View', 'read')],
      ({ config }) => ({ [config.canvas]: drawing('view', config.view) })),
    sheet: moduleWith([ref('canvas', 'Canvas', 'write'), ref('detail', 'Canvas', 'read')],
      ({ config }) => ({ [config.canvas]: drawing('canvas', config.detail) })),
  }).map(([name, module]) => ['src/' + name + '.js', module]));
  const registered = (type, id, stack) => ({ id, type, name: id, stack });
  const compute = (id, config) => ({ id, type: 'Compute', name: id, source: 'src/' + id + '.js', config });
  const geometry = registered('Model', 'geometry', ['build', 'view', 'finish']);
  const finisher = compute('finish', { model: 'geometry', length: 6 });
  const restyle = compute('restyle', { view: 'view-object' });
  const project = { name: 'Stage example', objects: [
    geometry, registered('View', 'view-object', ['view', 'restyle', 'detail']), registered('Canvas', 'detail-canvas', ['detail', 'sheet']),
    registered('Canvas', 'sheet-canvas', ['sheet']), compute('build', { model: 'geometry' }), finisher,
    compute('view', { view: 'view-object', model: 'geometry' }), restyle,
    compute('detail', { canvas: 'detail-canvas', view: 'view-object' }),
    compute('sheet', { canvas: 'sheet-canvas', detail: 'detail-canvas' }),
  ] };
  const files = new Map([...modules.keys()].map(source => [source, 'source']));
  const rhino = await rhinoFactory();
  const cad = createCad(rhino);
  let prior;
  let active, preview;
  const representations = createWorkspaceRepresentations(() => ({ ...active, objects: project.objects, files, preview }));
  async function run() {
    const result = await evaluateStages(project, { prior, load: source => modules.get(source), files, cad: cad.api });
    prior = result.stages;
    cad.prune([result.snapshots, result.stages]);
    active = result;
    return { ...result, view: representations.view('view-object'), sheet: representations.canvas('sheet-canvas') };
  }
  try {
    let result = await run();
    const early = result.view.models[0][1];
    assert.strictEqual(early, result.stages.get('build').values.get('geometry'));
    assert.equal(result.view.settings.scale, 12);
    assert.equal(result.contents.get('geometry').elements[0].values.status, 'late');
    const earlyBody = early.elements[0].values.shape[0];
    const oldLateBody = result.contents.get('geometry').elements[0].values.shape[0];
    assert.ok(nativeGeometry(earlyBody) instanceof rhino.Curve);
    assert.deepEqual(result.sheet.issues, []);
    assert.match(result.sheet.svg, /#aa0000/);
    assert.doesNotMatch(result.sheet.svg, /#0000aa/);
    const earlySvg = result.sheet.svg;
    assert.strictEqual(representations.canvas('sheet-canvas'), result.sheet);
    preview = { objectId: 'sheet-canvas', computeId: 'sheet' };
    assert.notStrictEqual(representations.canvas('sheet-canvas'), result.sheet);
    assert.strictEqual(representations.canvas('sheet-canvas', false), result.sheet);
    preview = undefined;

    finisher.paused = true;
    finisher.config.length = 7;
    result = await run();
    assert.ok(result.staleObjects.has('geometry'));
    assert.deepEqual(result.sheet.issues, []);
    assert.equal(result.sheet.svg, earlySvg);

    finisher.paused = false;
    geometry.stack = ['build', 'finish', 'view'];
    result = await run();
    assert.strictEqual(result.view.models[0][1], result.contents.get('geometry'));
    assert.match(result.sheet.svg, /#0000aa/);
    assert.notEqual(result.sheet.svg, earlySvg);

    finisher.paused = true;
    finisher.config.length = 9;
    result = await run();
    assert.match(result.sheet.issues[0], /Canvas is stale/);
    assert.match(result.sheet.svg, /#0000aa/);

    finisher.paused = false;
    geometry.stack = ['build', 'view', 'finish', 'restyle'];
    restyle.config.model = 'geometry';
    result = await run();
    assert.match(result.sheet.svg, /#0000aa/);
    assert.equal(result.view.models[0][1].elements[0].values.shape[0].lines[0].at(-1)[0], 9);
    assert.ok(nativeGeometry(earlyBody) instanceof rhino.Curve);
    assert.equal(nativeGeometry(oldLateBody), undefined);
  } finally { cad.prune([]); }
});
