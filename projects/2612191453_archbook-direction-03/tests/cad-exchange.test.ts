import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { readRhino } from '../src/tools/model/rhino-source.ts';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.ts';
import { exportRhino } from '../src/tools/model/rhino-export.ts';
import { readStepCompanion } from '../src/tools/model/step-companion.ts';
import { deleteRhinoHandle } from '../src/tools/model/rhino-handles.ts';
import { evaluateStages } from '../src/tools/project/objects/evaluate.ts';
import { createNativeGeometry } from '../src/tools/project/objects/native-geometry.ts';
import { requireProject } from '../src/tools/project/objects/project.ts';
import type { Edge, Shape, Vector } from '@classcad/smlibwasm';
import type { File3dmObject, Interval, Point3d } from 'rhino3dm';

const sourceFolder = new URL('./fixtures/', import.meta.url);
const referenceStepFile = new URL('fixtures/canopy-reference.step', import.meta.url);
type Coordinates = Pick<Point3d, 'X' | 'Y' | 'Z'>;
const distance = (a: Coordinates, b: Coordinates) => Math.hypot(a.X - b.X, a.Y - b.Y, a.Z - b.Z);

test('facade cells and framing meet at shared UV boundaries after native shape passage', async (t) => {
  const root = new URL('../projects/curved-facade/', import.meta.url);
  const project = requireProject(JSON.parse(await readFile(new URL('src/project.json', root), 'utf8')));
  const reference = 'src/references/boundaries.3dm';
  const files = new Map([[reference, await readFile(new URL(reference, root))]]);
  const native = createNativeGeometry();
  t.after(() => native.prune());
  const result = await evaluateStages(project, { files, load: path => import(new URL(path, root).href),
    cad: native.api, isNativeGeometry: native.owns });
  for (const stage of result.stages.values()) assert.equal(stage.state, 'current', stage.message);
  function elements(id: string) {
    const data = result.snapshots.get(id)?.data;
    assert.ok(data && 'elements' in data);
    return data.elements;
  }
  const cells = elements('cells');
  const edges = elements('edges');
  assert.equal(cells.length, 18);
  assert.equal(elements('frames').length, 45);
  const { cad } = await modelEngine('smlib');
  cad.scope(() => {
    const cellGeometry = cells.find(({ id }) => id === 'cell-1-1')?.values.geometry;
    const rightGeometry = edges.find(({ id }) => id === 'vertical-0-1')?.values.geometry;
    const lowerGeometry = edges.find(({ id }) => id === 'horizontal-0-0')?.values.geometry;
    assert.ok(Array.isArray(cellGeometry) && cellGeometry[0] instanceof cad.Shape);
    assert.ok(Array.isArray(rightGeometry) && rightGeometry[0] instanceof cad.Edge);
    assert.ok(Array.isArray(lowerGeometry) && lowerGeometry[0] instanceof cad.Edge);
    const [cell] = cellGeometry[0].faces();
    const [right] = rightGeometry;
    const [lower] = lowerGeometry;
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
  assert.ok(face instanceof cad.Shape && edge instanceof cad.Edge);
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
  assert.ok(reference);
  const original = [...reference.objects][0].geometry;
  assert.ok(original instanceof rhino.Brep);
  const originalFace = original.faces.get(0);
  assert.ok(originalFace);
  try {
    const step = await readFile(referenceStepFile, 'utf8');
    for (const name of ['smlib', 'replicad'] as const) {
        let importedStep: string;
        if (name === 'smlib') {
          const engine = await modelEngine(name);
          const body = await engine.importStep(step);
          assert.ok(body instanceof engine.cad.Part || body instanceof engine.cad.Shell);
          try { importedStep = await engine.exportStep([body]); }
          finally { body.dispose(); }
        } else {
          const engine = await modelEngine(name);
          const body = await engine.importStep(step);
          try { importedStep = await engine.exportStep([body]); }
          finally { body.delete(); }
        }
        const record = { modelId: name, id: 'curved-face', opening: true, classification: 'reference' };
        const { data: bytes, failures } = await exportRhino([{ step: importedStep, record }], 'mm', 'Z');
        assert.deepEqual(failures, []);
        assert.ok(bytes);
        const file = rhino.File3dm.fromByteArray(bytes);
        assert.ok(file);
        try {
          assert.equal(file.settings.modelUnitSystem, rhino.UnitSystem.Millimeters);
          const object = [...file.objects][0];
          const brep = object.geometry;
          assert.ok(brep instanceof rhino.Brep);
          assert.equal(brep.isValid, true);
          assert.equal(brep.faces.count, 1);
          assert.equal(brep.loops.count, 2);
          assert.equal(brep.loops.get(1)?.loopType, rhino.BrepLoopType.Inner);
          assert.equal(object.attributes.getUserString('opening'), 'true');
          assert.equal(object.attributes.getUserString('modelId'), name);
          assert.equal(object.attributes.getUserString('id'), record.id);
          assert.equal(object.attributes.getUserString('classification'), 'reference');
          const face = brep.faces.get(0);
          assert.ok(face);
          assert.equal(face.orientationIsReversed, originalFace.orientationIsReversed);
          const [u, v] = [face.domain(0), face.domain(1)];
          const [originalU, originalV] = [originalFace.domain(0), originalFace.domain(1)];
          for (const i of [0, 0.25, 0.5, 0.75, 1]) {
            for (const j of [0, 0.4, 0.7, 1]) {
              const lerp = (domain: Interval, t: number) => domain.T0 + (domain.T1 - domain.T0) * t;
              assert(distance(face.pointAt(lerp(u, i), lerp(v, j)), originalFace.pointAt(lerp(originalU, i), lerp(originalV, j))) < 0.1);
            }
          }
        } finally { deleteRhinoHandle(file); }
    }
  } finally { deleteRhinoHandle(reference); }
});

test('a linked Rhino canopy preserves its trimmed boundary and face orientation during a split', async () => {
  const { cad, importRhino } = await modelEngine('smlib');
  const owned: Shape[] = [];
  const own = <T extends Shape>(shape: T) => (owned.push(shape), shape);
  const ownAll = <T extends Shape>(shapes: T[]) => (owned.push(...shapes), shapes);
  try {
    const bytes = await readFile(new URL('canopy.3dm', sourceFolder));
    const [sheet, line] = await readRhino(bytes, 'mm', 'Z');
    assert.equal('trim' in sheet ? sheet.trim : undefined, 'opening');
    assert.ok(line.native && sheet.native);
    const lineShape = importRhino(line.native);
    assert.ok(lineShape instanceof cad.Edge);
    assert(Math.abs(own(lineShape).length - 200) < 1e-7);
    const base = importRhino(sheet.native);
    assert.ok(base instanceof cad.Part || base instanceof cad.Shell);
    own(base);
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
    const length = (edges: Edge[]) => edges.reduce((sum, edge) => sum + edge.length, 0);
    assert(Math.abs(length(boundaries.flat()) - length(trims) - 2 * length(cuts)) < 0.01);
    const follows = (edges: Edge[], candidate: Edge) => {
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
    for (const shape of owned.reverse()) {
      if ('dispose' in shape && typeof shape.dispose === 'function') shape.dispose();
    }
  }
});

test('mixed native geometry preserves trims, orientation and properties through STEP and 3DM', async t => {
  const native = createNativeGeometry();
  t.after(() => native.prune());
  const { cad, own } = await native.api.engine('smlib');
  const referenceStep = await readFile(referenceStepFile, 'utf8');
  const shapes = cad.scope(() => {
    const edge = cad.CenterArc([0, 0, 0], 10, 0, 130).trim(0.2, 0.9).reversed();
    const body = cad.fromStep(referenceStep);
    assert.ok(body instanceof cad.Shape);
    return [
      own(body),
      own(edge),
      own(new cad.Wire([edge, cad.Line(edge.end, [0, 20, 5])])),
    ] as const;
  });
  const keys = ['cell', 'edge', 'wire'];
  const step = await native.step(shapes, keys);
  cad.scope(() => {
    const { bodies, curves } = cad.fromStepModel(step, { strict: true });
    assert.deepEqual(bodies.map(({ name }) => name), ['cell']);
    assert.deepEqual(curves.map(({ name }) => name), ['edge', 'wire']);
    assert(Math.abs(curves[0].shape.length - shapes[1].length) < 1e-7);
  });

  const entries = await Promise.all(shapes.map(async (shape, index) => ({
    step: await native.step([shape], undefined),
    record: { id: keys[index], objectId: 'grid', layer: 'top-cone::grid-cell',
      ...(index === 1 && { name: 'Curved boundary', priority: 2, note: 'Authored', color: '#517a91' }) },
  })));
  const rhino = await rhinoModule();
  const result = await exportRhino(entries, 'mm', 'Y');
  assert.deepEqual(result.failures, []);
  assert.ok(result.data);
  const document = rhino.File3dm.fromByteArray(result.data);
  assert.ok(document);
  t.after(() => deleteRhinoHandle(document));
  const objects = [...document.objects];
  assert.deepEqual(objects.map(({ attributes }) => attributes.getUserString('id')), keys);
  assert(objects.every(({ geometry }) => geometry.isValid));
  assert(objects[0].geometry instanceof rhino.Brep);
  assert.equal(objects[0].geometry.loops.count, 2);
  const { geometry, attributes } = objects[1];
  assert(geometry instanceof rhino.Curve);
  assert.equal(attributes.name, 'Curved boundary');
  assert.equal(attributes.getUserString('priority'), '2');
  assert.equal(attributes.getUserString('note'), 'Authored');
  assert.equal(attributes.getUserString('objectId'), 'grid');
  assert.deepEqual(attributes.objectColor, { r: 81, g: 122, b: 145, a: 255 });
  const toRhinoPoint = ({ x, y, z }: Vector) => ({ X: x, Y: -z, Z: y });
  assert(distance(geometry.pointAtStart, toRhinoPoint(shapes[1].start)) < 1e-7);
  assert(distance(geometry.pointAtEnd, toRhinoPoint(shapes[1].end)) < 1e-7);
  const wire = objects[2].geometry;
  assert.ok(wire instanceof rhino.PolyCurve);
  assert.equal(wire.segmentCount, 2);
  assert.equal(wire.hasGap, false);
});

test('Rhino source GUIDs survive reordered objects and renamed layers without rebinding authored properties', async () => {
  const rhino = await rhinoModule();
  const source = rhino.File3dm.fromByteArray(await readFile(new URL('canopy.3dm', sourceFolder)));
  assert.ok(source);
  const companion = await readFile(referenceStepFile, 'utf8');
  const items = [...source.objects];
  assert(items.length >= 2);
  const originalGuids = items.map(item => String(item.attributes.objectId));
  const makeFile = (ordered: File3dmObject[], layerName: string) => {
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
    } finally { deleteRhinoHandle(document); }
  };
  try {
    const before = makeFile(items, 'Original');
    const after = makeFile([...items].reverse(), 'Renamed');
    const first = await readRhino(before, 'mm', 'Z', { [originalGuids[0]]: companion });
    const second = await readRhino(after, 'mm', 'Z', { [originalGuids[0]]: companion });
    assert.deepEqual(first.map(({ id }) => id), originalGuids);
    assert.deepEqual(second.map(({ id }) => id), [...originalGuids].reverse());
    assert(first.every(record => record.layer === 'Original'));
    assert(second.every(record => record.layer === 'Renamed'));
    const notes = new Map([[originalGuids[0], 'Keep']]);
    for (const records of [first, second]) {
      assert.equal(records.filter(record => notes.has(record.id)).length, 1);
      const matched = records.find(record => record.id === originalGuids[0]);
      assert.ok(matched);
      assert.equal(notes.get(matched.id), 'Keep');
    }
  } finally { deleteRhinoHandle(source); }
});
