import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateStages } from '../src/evaluate.js';
import { applyStacks, bindObject, createCompute, editConfig, reconcileProject, removeParticipation,
  reorderParticipation } from '../src/relationships.js';

const ref = (key, intent, extra = {}) => ({ key, type: 'object', objectType: 'Model', intent, ...extra });
const model = id => ({ id, name: id, type: 'Model', stack: [] });
const compute = (id, config) => ({ id, name: id, type: 'Compute', source: 'src/shared.js', config });

test('bindings reconcile ordered participation and run a shared source once per compute', async () => {
  const module = {
    controls: [
      ref('target', 'write', { required: true }),
      ref('reads', 'read', { collection: 'list' }),
      ref('writes', 'write', { collection: 'map' }),
      { type: 'number', key: 'increment', default: 4 },
      { type: 'object', key: 'semantic', objectType: 'Model' },
    ],
    run({ input, config, targets }) {
      runs.push(config.increment);
      return Object.fromEntries(targets.map(id => [id, {
        schema: { total: 'number' },
        elements: [{ id: 'value', values: { total: (input[id].elements[0]?.values.total ?? 0) + config.increment } }],
      }]));
    },
  };
  const runs = [];
  const files = new Map([['src/shared.js', 'shared']]);
  const definitions = new Map([['first', module], ['second', module]]);
  let project = { name: 'Example', objects: [model('a'), model('b'), model('c'),
    compute('first', { target: 'a', reads: ['a', 'b', 'b'], writes: { extra: 'b' }, semantic: 'c' }),
    compute('second', { target: 'a', increment: 8 })] };
  const lookup = id => project.objects.find(object => object.id === id);
  const { relationships, contents } = await evaluateStages(project, { load: async () => module, files });
  assert.deepEqual(runs, [4, 8]);
  assert.deepEqual(contents.get('a').elements[0].values, { total: 12 });
  assert.deepEqual(contents.get('b').elements[0].values, { total: 4 });
  assert.deepEqual(lookup('a').stack, []);
  assert.deepEqual([...relationships.stages.get('first').roles], [['a', 'write'], ['b', 'write']]);
  applyStacks(project, relationships);

  project = editConfig(project, definitions, files, 'first', { ...lookup('first').config, writes: {} });
  assert.deepEqual(lookup('b').stack, ['first']);
  assert.equal(reconcileProject(project, definitions, files).stages.get('first').roles.get('b'), 'read');
  project = bindObject(project, definitions, files, 'second', 'b');
  assert.deepEqual(lookup('b').stack, ['first', 'second']);
  assert.throws(() => reorderParticipation(project, definitions, files, 'b', 1, -1), /Contradictory/);
  project = editConfig(project, definitions, files, 'first', { ...lookup('first').config, reads: ['c'] });
  assert.deepEqual(lookup('a').stack, ['first', 'second']);
  assert.deepEqual(lookup('b').stack, ['second']);
  assert.deepEqual(lookup('c').stack, ['first']);
  assert.throws(() => editConfig(project, definitions, files, 'first', { ...lookup('first').config, reads: ['b', 'c'] }), /Contradictory/);
  assert.deepEqual(lookup('first').config.reads, ['c']);
  project = removeParticipation(project, definitions, files, 'first', 'a');
  assert.deepEqual(lookup('a').stack, ['second']);
  assert.equal(lookup('first').config.target, null);
  const next = await evaluateStages(project, { load: async () => module, files });
  assert.equal(next.stages.get('first').state, 'incomplete');

  const created = createCompute(project, definitions, files, { name: 'Third', source: 'src/shared.js', module, target: 'c' });
  assert.equal(created.project.objects.at(-1).config.target, 'c');
  assert.deepEqual(created.project.objects.find(o => o.id === 'c').stack, ['first', created.computeId]);
  assert.throws(() => editConfig(project, definitions, files, 'first', { target: 'second' }), /requires a Model/);
  assert.throws(() => editConfig(project, definitions, files, 'first', { target: 'absent' }), /missing object/);
  assert.deepEqual(reconcileProject(project, new Map([['first', { run() {} }], ['second', module]]), files).stacks.get('c'), []);
});

test('legacy role entries convert only when explicit bindings preserve the old order and roles', () => {
  const project = { name: 'Legacy', objects: [
    { ...model('a'), stack: [{ computeId: 'first', role: 'write' }] }, compute('first', { target: 'a', custom: 42 }),
  ] };
  assert.throws(() => reconcileProject(project, new Map([['first', { run() {} }]])), /Migrate first/);
  const relationship = reconcileProject(project, new Map([['first', { controls: [ref('target', 'write')], run() {} }]]));
  assert.deepEqual(relationship.stacks.get('a'), ['first']);
  assert.equal(project.objects[1].config.custom, 42);
});
