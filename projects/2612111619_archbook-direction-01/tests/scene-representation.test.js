import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { validateCanvas } from '../src/tools/project/canvases.js';
import { normalizeScene, resolveScene, validateScene } from '../src/core/scene-representation.js';
import { objectKey } from '../src/core/object-query.js';

const tags = ['classification', 'tags'];
const north = { modelId: 'grid', id: 'cell', classification: { tags: ['primary', 'north'] },
  material: { color: '#111111' }, appearance: { surfaceEdges: { show: false } }, locked: true };
const northRef = { $ref: 'grid/cell' };
const south = { modelId: 'other', id: 'cell', classification: { tags: ['south', 'primary'] } };

test('Scene resolves each property in rule order without changing the published Objects', () => {
  const snapshot = structuredClone([north, south]);
  const { byObject } = resolveScene([north, south], {
    rules: [
      { set: { material: { color: '#222222', opacity: 0.4 } } },
      { query: { groupBy: tags }, set: { material: { color: { values: { '"north"': '#333333' } } } } },
      { query: { refs: [northRef] }, set: { material: { opacity: 0 } } },
      { query: { filter: [{ path: tags, value: 'primary' }] }, set: { object: { visible: false } } },
      { query: { refs: [northRef] }, set: { object: { visible: true, locked: false }, curves: { thickness: 5 } } },
    ],
  });
  const first = byObject.get(objectKey(north));
  const second = byObject.get(objectKey(south));
  assert.deepEqual(first.material, { color: '#333333', opacity: 0 });
  assert.equal(first.surfaces.color, first.material.color);
  assert.equal(first.curves.color, first.material.color);
  assert.equal(first.curves.thickness, 5);
  assert.equal(first.surfaceEdges.show, false);
  assert.deepEqual(first.object, { visible: true, locked: false });
  assert.deepEqual(second.material, { color: '#222222', opacity: 0.4 });
  assert.deepEqual(second.object, { visible: false, locked: false });
  assert.deepEqual([north, south], snapshot);
});

test('Grouped assignments use canonical key order and deterministic seeded colours', () => {
  const color = (record, rule) => resolveScene([record], {
    overrides: [{ geometry: 'material', property: 'color', groupBy: tags, ...rule }],
  }).byObject.get(objectKey(record)).material.color;
  const reversed = { ...north, classification: { tags: ['north', 'primary'] } };
  const values = { '"north"': '#333333', '"primary"': '#444444' };
  assert.equal(color(north, { values }), '#333333');
  assert.equal(color(reversed, { values }), '#333333');
  const random = { mode: 'random', seed: 7 };
  assert.match(color(north, random), /^hsl/);
  assert.equal(color(north, random), color(reversed, random));
});

test('unlit rendering can be set per Object without changing its material or curves', () => {
  const scene = validateScene({ rules: [{ query: { refs: [northRef] }, set: { surfaces: { unlit: true } } }] });
  const { byObject } = resolveScene([north, south], scene);
  const lit = byObject.get(objectKey(south));
  const unlit = byObject.get(objectKey(north));
  assert.equal(lit.surfaces.unlit, false);
  assert.equal(unlit.surfaces.unlit, true);
  assert.equal(unlit.surfaces.color, unlit.material.color);
  assert.equal(unlit.curves.unlit, undefined);
});


test('one query sets multiple properties and group mappings preserve per-property precedence', () => {
  const snapshot = structuredClone([north, south]);
  const scene = { rules: [
    { query: { filter: [{ path: tags, value: 'primary' }] },
      set: { material: { color: '#222222', opacity: 0.6 }, object: { visible: false, locked: true } } },
    { query: { groupBy: tags }, set: { material: { color: { values: { '"north"': '#333333', '"south"': '#444444' } } },
      surfaces: { opacity: { values: { '"north"': 0.2 } } } } },
    { query: { refs: [northRef] }, set: { object: { visible: true }, curves: { thickness: 4 } } },
  ] };
  validateScene(scene);
  const { byObject } = resolveScene([north,south], scene);
  const a = byObject.get(objectKey(north)), b = byObject.get(objectKey(south));
  assert.deepEqual(a.material, { color: '#333333', opacity: 0.6 });
  assert.deepEqual(a.object, { visible: true, locked: true });
  assert.equal(a.surfaces.opacity, 0.2);
  assert.equal(a.curves.opacity, 0.6);
  assert.equal(a.curves.thickness, 4);
  assert.equal(b.material.color, '#444444');
  assert.equal(b.object.visible, false);
  assert.deepEqual([north,south], snapshot);
});
test('legacy rules migrate without changing target ordering or source data', () => {
  const legacy = { overrides: [
    { geometry:'surfaces', property:'color', value:'#111111' },
    { geometry:'material', property:'color', value:'#222222' },
    { geometry:'surfaces', property:'opacity', value:0.2 },
    { geometry:'surfaceEdges', property:'show', value:false },
    { geometry:'object', property:'locked', value:false },
    { geometry:'object', property:'visible', filter:[{path:tags,value:'north'}], value:false },
  ] };
  const scene = validateScene(legacy);
  assert(!Object.hasOwn(scene, 'overrides'));
  assert(!Object.hasOwn(scene, 'defaults'));
  assert(scene.rules.length < legacy.overrides.length);
  assert.equal(scene.rules[0].set.material.color, '#222222');
  assert.equal(scene.rules[1].set.surfaces.opacity, 0.2);
  assert.deepEqual(resolveScene([north,south], scene), resolveScene([north,south], legacy));
  assert.equal(normalizeScene(scene), scene);
  assert.throws(() => validateScene({ rules: [{ set: { object: { visible: 'false' } } }] }), /Invalid Scene rule value/);
  assert.throws(() => validateScene({ rules: [], overrides: [] }), /mixed legacy/);
});


test('tracked development Scenes use the canonical rule contract', async () => {
  const base = new URL('../projects/canopy-study/canvases/', import.meta.url);
  for (const name of await readdir(base, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const source = JSON.parse(await readFile(new URL(name.name + '/canvas.json', base), 'utf8'));
    assert.deepEqual(validateCanvas(source), source);
    for (const scene of source.scenes) {
      assert(!Object.hasOwn(scene, 'overrides'));
      assert(!Object.hasOwn(scene, 'defaults'));
    }
  }
  for (const path of ['canopy-study']) {
    const source = JSON.parse(await readFile(new URL('../projects/' + path + '/workspace.json', import.meta.url), 'utf8'));
    assert.equal(validateScene(source.workingScene), source.workingScene);
    assert(!Object.hasOwn(source.workingScene, 'overrides'));
    assert(!Object.hasOwn(source.workingScene, 'defaults'));
  }
});
