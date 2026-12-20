import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import factory from 'rhino3dm';
import { createCad, nativeGeometry } from '../src/cad-core.js';
import { evaluateStages, loadComputes } from '../src/evaluate.js';
import { reconcileProject } from '../src/relationships.js';
import { parseProject } from '../src/project.js';
import { packProject, unpackProject } from '../src/files.js';
import { geometryOf, referenceState, validateDataset } from '../src/dataset.js';
import { composeCanvas } from '../src/canvas.js';
import { createRepresentationResolver } from '../src/representation.js';
import { encodeRhino } from '../src/rhino-export.js';

test('facade stacks preserve stage inputs and recover from pause, error and reorder', async () => {
  const base = new URL('../public/examples/facade/', import.meta.url);
  const paths = JSON.parse(await readFile(new URL('files.json', base), 'utf8'));
  const files = new Map(await Promise.all(paths.map(async path => [path,
    await readFile(new URL(path, base), path.endsWith('.3dm') ? undefined : 'utf8')])));
  const project = parseProject(files);
  const calls = [];
  const load = async source => {
    if (files.get(source) === 'broken') throw new Error('Source error');
    const module = await import(new URL(source, base));
    return { ...module, run: context => { calls.push(source); return module.run(context); } };
  };
  const rhino = await factory();
  const cad = createCad(rhino);
  let prior;
  async function run(force = []) {
    const result = await evaluateStages(project, { prior, load, files, cad: cad.api, force: new Set(force) });
    prior = result.stages;
    cad.prune([result.contents, result.stages]);
    return result;
  }
  const item = id => project.objects.find(object => object.id === id);
  const value = result => result.contents.get('cells').elements.length;
  const resolver = result => createRepresentationResolver(project.objects, result.snapshots, result.staleObjects);
  const draw = result => composeCanvas('sheet', resolver(result), files);
  try {
    let result = await run();
    assert.deepEqual([...result.stages.values()].filter(s => s.message).map(s => s.message), []);
    assert.equal(value(result), 60);
    assert.ok(nativeGeometry(result.contents.get('host').elements[0].values.shape[0]) instanceof rhino.Brep);
    const gridShape = result.stages.get('grid').values.get('cells').elements[0].values.shape;
    assert.strictEqual(result.stages.get('analyse-area').values.get('cells').elements[0].values.shape, gridShape);
    const area = result.contents.get('cells').elements[0].values.area;
    assert.ok(area > 0);
    const cellView = resolver(result).view(result.snapshots.get('area-view'));
    assert.equal(cellView.models[0][1].elements[0].values.area, area);
    assert.equal(cellView.models[0][1].elements[0].values.classification, undefined);
    assert.equal(result.contents.get('cells').elements[0].values.classification, 'Base');
    const sheet = draw(result);
    assert.deepEqual(sheet.issues, []);
    assert.match(sheet.svg, /<path d=/);
    assert.match(sheet.svg, /<text[^>]*>Cell schedule/);
    assert.match(sheet.svg, /#8c653f/);
    assert.match(sheet.svg, /#477c59/);
    assert.match(sheet.svg, /Cell area before classification/);
    assert.match(sheet.svg, /<text[^>]*>12<\/text>/);
    const archive = encodeRhino(rhino,project.objects,result.contents);
    assert.equal(archive.count, 3 + 60 * (1 + 8 + 4));
    const doc = rhino.File3dm.fromByteArray(archive.bytes);
    const table = doc.objects();
    try {
      assert.equal(table.count, archive.count);
      let curves = 0;
      let closed = 0;
      for (let i = 0; i < table.count; i++) {
        const entry = table.get(i);
        const geometry = entry.geometry();
        const attrs = entry.attributes();
        try {
          if (geometry instanceof rhino.Curve) {
            curves++;
            if (attrs.getUserString('Archbook.ObjectId') === 'boundaries') assert.ok(geometry instanceof rhino.NurbsCurve);
          }
          else {
            assert.ok(geometry instanceof rhino.Brep);
            if (geometry.isSolid) closed++;
          }
          assert.ok(attrs.getUserString('Archbook.ObjectId'));
          assert.ok(attrs.getUserString('Archbook.ElementId'));
          if (attrs.getUserString('Archbook.ObjectId') === 'panels') {
            assert.ok(Number(attrs.getUserString('Property.thickness')) > 0);
            assert.match(attrs.getUserString('Property.cell'), /"objectId":"cells"/);
          }
        } finally { attrs.delete(); geometry.delete(); entry.delete(); }
      }
      assert.equal(curves, 62);
      assert.equal(closed, 720);
    } finally {
      Object.getPrototypeOf(rhino.File3dmObjectTable.prototype).delete.call(table);
      doc.delete();
    }
    assert.equal(typeof result.contents.get('cells').elements[0].values.planarity, 'number');
    const frames = result.contents.get('framing');
    const frame = frames.elements[0];
    assert.equal([...geometryOf(frames, frame)].length, 4);
    assert.ok([...geometryOf(frames, frame)].every(body => nativeGeometry(body).isSolid));
    assert.ok([...geometryOf(result.contents.get('panels'), result.contents.get('panels').elements[0])]
      .every(body => nativeGeometry(body).isSolid));
    const objects = new Map(project.objects.map(o => [o.id, o]));
    assert.equal(referenceState(frame.values.panel, objects, result.contents), '');
    assert.match(referenceState({ objectId: 'panels', elementId: 'missing' }, objects, result.contents), /Missing Element/);
    assert.throws(() => validateDataset({ ...frames, elements: [frame, frame] }), /duplicate/);
    assert.throws(() => validateDataset({ ...frames, schema: { ...frames.schema, cell: 'text' } }), /invalid value/);

    calls.length = 0;
    item('grid').paused = true;
    item('grid').config.bays = 10;
    result = await run();
    assert.deepEqual(calls, []);
    assert.equal(result.stages.get('grid').state, 'stale');
    assert.equal(result.stages.get('classify').state, 'blocked');
    assert.equal(value(result), 60);
    result = await run(['grid']);
    assert.deepEqual(calls.filter(source => !['src/elevation.js','src/sheet.js','src/schedule.js'].includes(source)),
      ['src/grid.js', 'src/area.js', 'src/planarity.js', 'src/classify.js', 'src/gradient.js', 'src/assign.js', 'src/panels.js']);
    assert.equal(result.stages.get('grid').state, 'paused');
    assert.equal(value(result), 50);
    assert.match(draw(result).svg, /<text[^>]*>10<\/text>/);

    item('grid').paused = false;
    files.set('src/classify.js', 'broken');
    result = await run();
    assert.equal(result.stages.get('classify').state, 'error');
    assert.equal(result.contents.get('cells').elements[0].values.classification, 'Base');
    assert.equal(result.stages.get('analyse-area').state, 'current');

    files.set('src/classify.js', 'restored');
    const stack = item('cells').stack;
    const [measure] = stack.splice(stack.indexOf('analyse-area'), 1);
    stack.splice(stack.indexOf('classify') + 1, 0, measure);
    result = await run();
    assert.equal(value(result), 50);
    assert.equal(result.stages.get('make-area-view').values.get('cells').elements[0].values.area, undefined);
    assert.ok(result.contents.get('cells').elements[0].values.area > 0);
    item('analyse-area').config.minimum = 100;
    item('analyse-area').config.maximum = 200;
    result = await run();
    assert.equal(result.contents.get('cells').elements[0].values.areaStatus, 'Below range');
    item('classify').enabled = false;
    result = await run();
    assert.equal(value(result), 50);
    assert.equal(result.contents.get('cells').elements[0].values.classification, undefined);

    const manual = item('assign');
    const author = await import(new URL(manual.source, base));
    const capture = [{ objectId: 'cells', elementId: 'r2c9' }];
    manual.config = author.actions.apply({
      config: { ...manual.config, capture },
      input: Object.fromEntries(result.stages.get(manual.id).good.inputs),
    }).parameters;
    result = await run();
    const opening = (state, id) => state.contents.get('cells').elements.find(e => e.id === id)?.values.opening;
    assert.equal(opening(result, 'r2c9'), .75);
    assert.deepEqual(parseProject(unpackProject(packProject(project, files))), project);
    item('grid').config.bays = 5;
    result = await run();
    assert.notEqual(opening(result, 'r2c5'), .75);
    assert.match(author.feedback.count({ config: manual.config, stage: 'current',
      input: Object.fromEntries(result.stages.get(manual.id).good.inputs) }), /1 unmatched/);
    manual.config.mapping = 'uv';
    result = await run();
    assert.equal(opening(result, 'r2c5'), .75);

    item('import').enabled = false;
    item('draw').enabled = true;
    result = await run();
    assert.equal(result.stages.get('draw').state, 'current');
    assert.equal(result.contents.get('cells').elements.length, 25);

    item('host').stack.reverse();
    const { modules } = await loadComputes(project, load);
    assert.throws(() => reconcileProject(project, modules, files), /Contradictory/);
  } finally { cad.prune([]); }
});
