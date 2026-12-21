import assert from 'node:assert/strict';
import test from 'node:test';
import { drawableGroups, affectedGroups, BATCH_SIZE } from '../src/app/drawable-groups.js';
import { previewGeometryCache } from '../src/app/preview-geometry.js';

test('facade-scale selection rebuilds only affected bounded batches', () => {
  const base = { id: 1, opacity: 1 };
  const items = Array.from({ length: 12785 }, (_, id) => ({
    renderOrder: 2, userData: { kind: 'line', base, selectionKey: String(id) },
  }));
  const { groups, bySelection } = drawableGroups(items);
  assert.equal(groups.length, Math.ceil(items.length / BATCH_SIZE));
  const select = affectedGroups(bySelection, new Set(), new Set(['3000']));
  const replace = affectedGroups(bySelection, new Set(['3000']), new Set(['8000']));
  const work = dirty => [...dirty].reduce((n, group) => n + group.items.length, 0);
  assert.equal(select.size, 1);
  assert.equal(work(select), BATCH_SIZE);
  assert.equal(work(replace), BATCH_SIZE * 2);
  assert.equal(affectedGroups(bySelection, new Set(['3000']), new Set(['3000'])).size, 0);
  assert.equal(affectedGroups(bySelection, new Set(['3000']), new Set(['3000']), true).size, 1);
  console.log('Selection merge candidates: ' + items.length + ' -> ' + work(select) +
    '; replacing selection: ' + work(replace) + '; opaque batch count: 1 -> ' + groups.length);
});

test('transparent surfaces and points remain individual, translucent line groups stay intact', () => {
  const mesh = { id: 1, transparent: true, opacity: .5 };
  const line = { id: 2, opacity: .5 };
  const point = { id: 3, opacity: 1 };
  const item = (kind, base, key) => ({ renderOrder: 0, userData: { kind, base, selectionKey: key } });
  const { groups } = drawableGroups([
    item('mesh', mesh, 'a'), item('mesh', mesh, 'b'),
    item('point', point, 'a'), item('point', point, 'b'),
    item('line', line, 'a'), item('line', line, 'b'), item('line', line, 'c'),
  ], 1);
  assert.equal(groups.length, 5);
  assert.equal(groups.at(-1).items.length, 3);
});

test('preview cache reuses mesh, inferred edges and points and disposes obsolete resources', () => {
  const part = { positions: new Float32Array([0,0,0, 1,0,0, 0,1,0]),
    indices: new Uint32Array([0,1,2]), points: new Float32Array([0,0,0]) };
  const cache = previewGeometryCache();
  const mesh = cache.mesh(part), line = cache.line(part,true), points = cache.points(part);
  assert.equal(cache.mesh(part,true), mesh);
  assert(mesh.hasAttribute('normal'));
  assert.equal(cache.line(part,true), line);
  assert.equal(cache.points(part), points);
  let disposed = 0;
  for (const g of [mesh,line.geometry,points]) g.addEventListener('dispose', () => disposed++);
  cache.retain(new Set([part]));
  assert.equal(disposed,0);
  cache.retain(new Set());
  assert.equal(disposed,3);
  assert.notEqual(cache.mesh(part),mesh);
  cache.clear();
});
