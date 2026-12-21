import assert from 'node:assert/strict';
import test from 'node:test';
import { objectInspection, selectionHistory } from '../src/core/inspector-data.js';

test('effective Object inspection rejects generated edits and preserves unrelated authored properties', () => {
  const properties = { a: { tags: ['A'], note: 'one' }, b: { tags: ['B'], note: 'two' }, missing: { keep: true } };
  const items = ['a', 'b'].map((id) => ({ modelId: 'm', record: { id, modelId: 'm', area: 10 }, properties }));
  const single = objectInspection([items[0]]);
  assert.equal(single.locked('area'), true);
  assert.equal(single.locked('tags'), false);
  assert.throws(() => single.apply({ ...single.value, id: 'changed' }), /read-only/);
  assert.throws(() => single.apply({ ...single.value, area: 99 }), /read-only/);
  const bulk = objectInspection(items);
  assert.deepEqual(bulk.value, { modelId: 'm', area: 10 });
  const next = bulk.apply({ ...bulk.value, checked: true }).get('m');
  assert.deepEqual(next, { a: { tags: ['A'], note: 'one', checked: true }, b: { tags: ['B'], note: 'two', checked: true }, missing: { keep: true } });
  assert.deepEqual(properties.a, { tags: ['A'], note: 'one' });
});

test('selection history preserves forward navigation until a different selection', () => {
  const history = selectionHistory();
  const a = { type: 'resource', path: 'model.json' }, b = { type: 'objects', refs: [{ modelId: 'm', id: 'a' }] };
  history.remember(a); history.remember(b);
  assert.deepEqual(history.back(), a);
  history.remember(a);
  assert(history.canForward());
  assert.deepEqual(history.forward(), b);
  history.back(); history.remember({ type: 'working-scene' });
  assert(!history.canForward());
});
