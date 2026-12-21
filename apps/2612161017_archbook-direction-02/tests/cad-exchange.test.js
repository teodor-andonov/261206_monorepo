import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.js';
import { createEvaluator } from '../src/tools/model/execute.js';
import { mergeAuthoredProperties, unmatchedAuthoredProperties } from '../src/core/authored-properties.js';
import { objectKey, objectReferenceKey, queryObjects } from '../src/core/object-query.js';
import { exportRhino } from '../src/tools/model/rhino-export.js';
import { createRuntime } from '../src/tools/model/runtime.js';
import { readStepCompanion } from '../src/tools/model/step-companion.js';
import { writeJSON } from '../src/tools/project/files.js';
import { createProject, openProject } from '../src/tools/project/project.js';
import { executeComponent } from '../src/tools/project/component-execute.js';
import { queryCollection } from '../src/core/collection-query.js';

const sourceFolder = new URL('./fixtures/legacy-canopy/models/reference/', import.meta.url);
const referenceStepFile = new URL('fixtures/canopy-reference.step', import.meta.url);
const coordinates = (point) => [point.X, point.Y, point.Z];
const distance = (a, b) => Math.hypot(...coordinates(a).map((value, index) => value - coordinates(b)[index]));

test('facade cells and framing meet at shared UV boundaries after native shape passage', async () => {
  const root = new URL('../projects/curved-facade/', import.meta.url);
  const payload = { units: 'mm', upAxis: 'Z', parameters: {},
    references: { facade: await readFile(new URL('references/boundaries.3dm', root)) } };
  const run = (definition, inputs) => executeComponent(() => import(new URL('library/' + definition + '/evaluate.js', root)),
    { ...payload, inputs });
  const boundaries = structuredClone({ componentId: 'boundaries', ...await run('boundaries', {}) });
  const grid = await run('grid', { boundaries });
  const cells = queryCollection(grid, { filter: [{ path: ['type'], value: 'grid-cell' }] });
  assert.equal(cells.nativeGeometry.size, 18);
  const { cad } = await modelEngine('smlib');
  cad.scope(() => {
    const [cell] = cad.fromSmp(cells.nativeGeometry.get('cell-1-1')).faces();
    const right = cad.fromSmp(grid.nativeGeometry.get('vertical-0-1'));
    const lower = cad.fromSmp(grid.nativeGeometry.get('horizontal-0-0'));
    const corner = cell.positionAt(1, 0);
    assert(corner.sub(right.start).length < 0.01);
    assert(corner.sub(lower.end).length < 0.01);
    assert(cell.positionAt(1, 1).sub(right.end).length < 0.01);
  });
});

test('a combined STEP companion resolves exact faces and curves using Rhino object IDs', async (t) => {
  const { cad, exportStep, importStep } = await modelEngine('smlib');
  const sheet = cad.Rectangle(10, 5);
  const line = cad.Line([2, 5, 1], [8, 5, 1]);
  t.after(() => { sheet.dispose(); line.dispose(); });
  const data = await exportStep([sheet, line], ['sheet', 'line']);
  const sidecar = {
    schemaVersion: 2,
    geometry: 'reference.step',
    geometrySha256: createHash('sha256').update(data).digest('hex'),
    objects: [{ key: 'line', record: { id: 'rhino-curve' } }, { key: 'sheet', record: { id: 'rhino-sheet' } }],
  };
  const companions = await readStepCompanion({ name: 'reference.step', data, sidecar });
  const face = await importStep(companions['rhino-sheet']);
  const edge = await importStep(companions['rhino-curve']);
  t.after(() => { face.dispose(); edge.dispose(); });
  assert.equal(face.faces().length, 1);
  assert(Math.abs(face.faces()[0].area - 50) < 0.001);
  assert(edge instanceof cad.Edge);
  assert.deepEqual(edge.start.toArray(), [2, 5, 1]);
  assert.deepEqual(edge.end.toArray(), [8, 5, 1]);
  await assert.rejects(readStepCompanion({ name: 'reference.step', data: data + '\n', sidecar }), /object map differ/);
});

test('trimmed reference survives exact STEP and 3DM conversion through both engines', async () => {
  const rhino = await rhinoModule();
  const reference = rhino.File3dm.fromByteArray(await readFile(new URL('canopy.3dm', sourceFolder)));
  const original = [...reference.objects][0].geometry;
  const originalFace = original.faces.get(0);
  try {
    const step = await readFile(referenceStepFile, 'utf8');
    for (const name of ['smlib', 'replicad']) {
      const engine = await modelEngine(name);
      const body = await engine.importStep(step);
      try {
        const record = { modelId: name, id: 'curved-face', opening: true, classification: 'reference' };
        const { data: bytes, failures } = await exportRhino([{ step: await engine.exportStep([body]), record }], 'mm', 'Z');
        assert.deepEqual(failures, []);
        const file = rhino.File3dm.fromByteArray(bytes);
        try {
          assert.equal(file.settings.modelUnitSystem, rhino.UnitSystem.Millimeters);
          const object = [...file.objects][0];
          const brep = object.geometry;
          assert.equal(brep.isValid, true);
          assert.equal(brep.faces.count, 1);
          assert.equal(brep.loops.count, 2);
          assert.equal(brep.loops.get(1).loopType, rhino.BrepLoopType.Inner);
          assert.equal(object.attributes.getUserString('opening'), 'true');
          assert.equal(object.attributes.getUserString('modelId'), name);
          assert.equal(object.attributes.getUserString('id'), record.id);
          assert.equal(object.attributes.getUserString('classification'), 'reference');
          const face = brep.faces.get(0);
          assert.equal(face.orientationIsReversed, originalFace.orientationIsReversed);
          const [u, v] = [face.domain(0), face.domain(1)];
          const [originalU, originalV] = [originalFace.domain(0), originalFace.domain(1)];
          for (const i of [0, 0.25, 0.5, 0.75, 1]) {
            for (const j of [0, 0.4, 0.7, 1]) {
              const lerp = (domain, t) => domain.T0 + (domain.T1 - domain.T0) * t;
              assert(distance(face.pointAt(lerp(u, i), lerp(v, j)), originalFace.pointAt(lerp(originalU, i), lerp(originalV, j))) < 0.1);
            }
          }
        } finally { file.delete(); }
      } finally {
        if (body.dispose) body.dispose();
        else body.delete();
      }
    }
  } finally { reference.delete(); }
});

test('a linked Rhino canopy preserves its trimmed boundary and face orientation during a split', async () => {
  const { cad, importRhino } = await modelEngine('smlib');
  const owned = [];
  const own = (shape) => (owned.push(shape), shape);
  const ownAll = (shapes) => (owned.push(...shapes), shapes);
  try {
    const bytes = await readFile(new URL('canopy.3dm', sourceFolder));
    const evaluate = createEvaluator();
    const { records } = await evaluate({ action: 'build', payload: {
      id: 'reference', engine: 'rhino', bytes, units: 'mm', upAxis: 'Z', tolerance: 0.5,
    } });
    const [sheet, line] = records;
    const geometry = await evaluate({ action: 'geometry', payload: { ids: [sheet.id, line.id] } });
    assert.equal(sheet.trim, 'opening');
    assert(!Object.hasOwn(sheet, 'native'));
    assert(Math.abs(own(importRhino(geometry[line.id])).length - 200) < 1e-7);
    const base = own(importRhino(geometry[sheet.id]));
    const [face] = ownAll(base.faces());
    const trims = ownAll(face.edges());
    const guide = own(cad.Line([100, -10, -10], [100, 160, -10]));
    const cutter = own(cad.extrude(guide, 31, { direction: [0, 0, 1] }));
    const cuts = ownAll(base.intersectionCurves(cutter));
    assert.equal(cuts.length, 2);
    assert(cuts.every((edge) => Math.abs(edge.length - 60) < 0.001));
    assert.deepEqual(cuts.flatMap((edge) => [edge.start.y, edge.end.y]).sort((a, b) => a - b)
      .map((y) => Math.round(y * 1000) / 1000), [0, 60, 90, 150]);

    const cells = ownAll(face.split(cuts));
    assert.equal(cells.length, 2);
    assert(cells.every((cell) => ownAll(cell.wires()).length === 1));
    assert(Math.abs(cells.reduce((area, cell) => area + cell.area, 0) - face.area) < 0.001);
    const boundaries = cells.map((cell) => ownAll(cell.edges()));
    const length = (edges) => edges.reduce((sum, edge) => sum + edge.length, 0);
    assert(Math.abs(length(boundaries.flat()) - length(trims) - 2 * length(cuts)) < 0.01);
    const follows = (edges, candidate) => {
      for (let i = 0; i <= 16; i++) {
        const point = candidate.pointAt(i / 16);
        assert(edges.some((edge) => edge.distanceTo(point) < 0.1));
      }
    };
    for (const trim of trims) follows(boundaries.flat(), trim);
    for (const edges of boundaries) {
      for (const cut of cuts) follows(edges, cut);
      for (const edge of edges) follows([...trims, ...cuts], edge);
    }
    for (const cell of cells) {
      const point = cell.center();
      assert(cell.normalAt(point).dot(face.normalAt(point)) > 0.999999);
    }
  } finally {
    for (const shape of owned.reverse()) shape.dispose?.();
  }
});

test('mixed facade geometry rebuilds, transfers, and exports as a STEP pair and a single 3DM', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-cad-exchange-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const files = nodeProjectFiles(root);
  await createProject(files, 'Synthetic facade', {});
  const projectPath = 'project.json';
  const descriptor = JSON.parse(await files.readText(projectPath));
  await writeJSON(files, projectPath, { ...descriptor, upAxis: 'Y' });
  for (const id of ['grid', 'detail']) {
    const folder = 'models/' + id;
    await files.write(folder + '/main.js', id);
    await writeJSON(files, folder + '/model.json', {
      schemaVersion: 1, id, name: id, engine: 'smlib', entry: 'main.js',
      ...(id === 'detail' && { inputs: { grid: 'grid' }, inputGeometry: { grid: ['edge'] } }),
    });
  }
  await writeJSON(files, 'models/grid/properties.json', { edge: { note: 'Authored' } });
  const referenceStep = await readFile(referenceStepFile, 'utf8');
  const arc = (cad) => cad.CenterArc([0, 0, 0], 10, 0, 130).trim(0.2, 0.9).reversed();
  const modules = {
    grid: {
      build({ cad }) {
        const segment = arc(cad);
        return [
          { id: 'cell', layer: 'top-cone::grid-cell', shape: cad.fromStep(referenceStep) },
          { id: 'edge', name: 'Curved boundary', shape: arc(cad), priority: 2 },
          { id: 'wire', shape: new cad.Wire([segment, cad.Line(segment.end, [0, 20, 5])]) },
          { id: 'note', description: 'No geometry' },
        ];
      },
    },
    detail: {
      build({ cad, inputs }) {
        const { edge } = inputs.grid.geometry;
        assert(edge instanceof cad.Edge);
        assert.equal(edge.geomType, 'circle');
        assert.deepEqual(Object.keys(inputs.grid.geometry), ['edge']);
        return [{ id: 'measurement', length: edge.length }];
      },
    },
  };
  const runtime = createRuntime(await openProject(files), () => {
    const evaluate = createEvaluator(async (id) => modules[id], exportRhino);
    return { run: (action, payload, report) => evaluate({ action, payload }, report), close() {} };
  }, (source, entry) => source.readText(entry));
  t.after(() => runtime.close());
  const { cad } = await modelEngine('smlib');
  const originalEdge = arc(cad);
  t.after(() => originalEdge.dispose());
  const detail = await runtime.rebuild('detail');
  assert(Math.abs(detail.records[0].length - originalEdge.length) < 1e-7);
  assert(!(await files.list('.')).some(({ name }) => name === 'exports'));
  const edgePreview = runtime.model('grid').records.find(({ id }) => id === 'edge').parts[0];
  assert(edgePreview.lines.length > 6);
  const cellPreview = runtime.model('grid').records.find(({ id }) => id === 'cell').parts[0];
  assert(cellPreview.lines.length > 6);
  assert.equal(cellPreview.inferEdges, false);

  const progress = [];
  const report = (event) => progress.push(event);
  const stepOutput = await runtime.exportModel('grid', 'step', report);
  assert.equal(progress[0].phase, 'Writing STEP for 3 objects');
  assert.equal(progress.at(-1).phase, 'Saving export files');
  assert.deepEqual(stepOutput.artifacts, ['exports/model-grid.step', 'exports/model-grid.objects.json']);
  assert.deepEqual((await files.list('exports')).map(({ name }) => name).sort(), ['model-grid.objects.json', 'model-grid.step']);
  const step = await files.readText(stepOutput.path);
  const sidecar = JSON.parse(await files.readText(stepOutput.artifacts[1]));
  assert.equal(sidecar.schemaVersion, 2);
  assert.equal(sidecar.geometry, 'model-grid.step');
  assert.equal(sidecar.geometrySha256, createHash('sha256').update(step).digest('hex'));
  assert.equal(sidecar.objects.find(({ record }) => record.id === 'edge').record.note, 'Authored');
  assert.deepEqual(sidecar.nonGeometricObjects.map(({ id }) => id), ['note']);
  const { bodies, curves } = cad.fromStepModel(step, { strict: true });
  t.after(() => {
    bodies.forEach((shape) => shape.dispose());
    curves.forEach(({ shape }) => shape.dispose());
  });
  const ids = new Map(sidecar.objects.map(({ key, record }) => [key, record.id]));
  assert.deepEqual(bodies.map(({ name }) => ids.get(name)), ['cell']);
  assert.deepEqual(curves.map(({ name }) => ids.get(name)), ['edge', 'wire']);
  assert(Math.abs(curves[0].shape.length - originalEdge.length) < 1e-7);

  const rhino = await rhinoModule();
  progress.length = 0;
  const rhinoOutput = await runtime.exportModel('grid', '3dm', report);
  const conversion = progress.filter(({ phase }) => phase === 'Converting objects to 3DM');
  assert.equal(conversion[0].done, 0);
  assert.equal(conversion.at(-1).done, rhinoOutput.exportedCount + rhinoOutput.failures.length);
  assert(progress.some(({ phase }) => phase === 'Writing 3DM archive'));
  assert.deepEqual(rhinoOutput.artifacts, ['exports/model-grid.3dm']);
  const document = rhino.File3dm.fromByteArray(await files.readBytes(rhinoOutput.path));
  t.after(() => document.delete());
  assert.equal(document.archiveVersion, 80);
  const objects = [...document.objects];
  const cellLayer = document.layers.findIndex(objects[0].attributes.layerIndex);
  const parentLayer = document.layers.findId(cellLayer.parentLayerId);
  assert.equal(cellLayer.name, 'grid-cell');
  assert.equal(parentLayer.name, 'top-cone');
  cellLayer.delete();
  parentLayer.delete();
  assert.deepEqual(objects.map(({ attributes }) => attributes.getUserString('id')), ['cell', 'edge', 'wire']);
  assert(objects.every(({ geometry }) => geometry.isValid));
  assert(objects[0].geometry instanceof rhino.Brep);
  assert.equal(objects[0].geometry.loops.count, 2);
  const { geometry, attributes } = objects[1];
  assert(geometry instanceof rhino.Curve);
  assert.equal(attributes.name, 'Curved boundary');
  assert.equal(attributes.getUserString('priority'), '2');
  assert.equal(attributes.getUserString('note'), 'Authored');
  assert.equal(attributes.getUserString('modelId'), 'grid');
  const toRhinoPoint = ({ x, y, z }) => ({ X: x, Y: -z, Z: y });
  assert(distance(geometry.pointAtStart, toRhinoPoint(originalEdge.start)) < 1e-7);
  assert(distance(geometry.pointAtEnd, toRhinoPoint(originalEdge.end)) < 1e-7);
  const wire = objects[2].geometry;
  assert(wire instanceof rhino.PolyCurve);
  assert.equal(wire.segmentCount, 2);
  assert.equal(wire.hasGap, false);
  assert(distance(wire.pointAtEnd, { X: 0, Y: -5, Z: 20 }) < 1e-7);
});

test('Rhino source GUIDs survive reordered objects and renamed layers without rebinding authored properties', async () => {
  const rhino = await rhinoModule();
  const source = rhino.File3dm.fromByteArray(await readFile(new URL('canopy.3dm', sourceFolder)));
  const companion = await readFile(referenceStepFile, 'utf8');
  const items = [...source.objects];
  assert(items.length >= 2);
  const originalGuids = items.map(item => String(item.attributes.objectId));
  const makeFile = (ordered, layerName) => {
    const document = new rhino.File3dm();
    try {
      document.settings.modelUnitSystem = rhino.UnitSystem.Millimeters;
      const index = document.layers.addLayer(layerName, { r: 50, g: 60, b: 70, a: 255 });
      for (const item of ordered) {
        const attributes = item.attributes;
        const guid = String(attributes.objectId);
        attributes.layerIndex = index;
        assert.equal(String(document.objects.add(item.geometry, attributes)), guid, 'Fixture must preserve native object identity');
      }
      return document.toByteArray();
    } finally { document.delete(); }
  };
  try {
    const before = makeFile(items, 'Original');
    const after = makeFile([...items].reverse(), 'Renamed');
    const evaluate = createEvaluator(async () => { throw new Error('Unexpected script'); }, exportRhino);
    const payload = { id: 'reference', engine: 'rhino', units: 'mm', upAxis: 'Z', tolerance: 0.5,
      companions: { [originalGuids[0]]: companion } };
    const first = await evaluate({ action:'build', payload:{ ...payload, bytes:before } });
    const second = await evaluate({ action:'build', payload:{ ...payload, bytes:after } });
    assert.deepEqual(first.records.map(r=>r.id), originalGuids);
    assert.deepEqual(second.records.map(r=>r.id), [...originalGuids].reverse());
    assert(first.records.every(r=>r.layer === 'Original'));
    assert(second.records.every(r=>r.layer === 'Renamed'));
    assert(second.records.every(r=>r.id === r.rhinoGuid));
    const positional = (records) => records.map((r,index) => 'reference/' + r.layer + '_' + r.type + '_' + index);
    assert.notDeepEqual(positional(first.records), positional(second.records));
    const legacy = 'reference/Original_brep_0';
    const properties = { [originalGuids[0]]:{ review:'keep' }, [legacy]:{ review:'unproven' } };
    const snapshot = structuredClone(properties);
    for (const { records } of [first,second]) {
      const effective = mergeAuthoredProperties(records, properties);
      assert.equal(effective.find(r=>r.id===originalGuids[0]).review, 'keep');
      assert(effective.filter(r=>r.id!==originalGuids[0]).every(r=>r.review===undefined));
      assert.deepEqual(unmatchedAuthoredProperties(records,properties).map(d=>d.id),[legacy]);
      const ref = {modelId:'reference',id:originalGuids[0]};
      assert.equal(queryObjects(effective,{refs:[ref]},objectReferenceKey(effective)).records[0].id,ref.id);
    }
    assert.deepEqual(properties,snapshot);
    const geometry = await evaluate({action:'geometry',payload:{ids:[originalGuids[0]]}});
    assert.deepEqual(Object.keys(geometry),[originalGuids[0]]);
    assert.equal(geometry[originalGuids[0]],companion);
    await assert.rejects(evaluate({action:'geometry',payload:{ids:[legacy]}}),/Unresolved Rhino Object reference/);
  } finally { source.delete(); }
});
test('reference aliases cannot override a canonical ID or ambiguously bind a reference', () => {
  const ref = id=>({modelId:'reference',id});
  const records = [ref('guid'), {...ref('legacy'),rhinoGuid:'guid'},
    {...ref('one'),rhinoGuid:'ambiguous'}, {...ref('two'),rhinoGuid:'ambiguous'},
    {...ref('old'),rhinoGuid:'verified'}];
  const resolve = objectReferenceKey(records);
  assert.equal(resolve(ref('guid')),objectKey(ref('guid')));
  assert.equal(resolve(ref('ambiguous')),objectKey(ref('ambiguous')));
  assert.equal(resolve(ref('verified')),objectKey(ref('old')));
});
