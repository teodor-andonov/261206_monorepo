import assert from 'node:assert/strict';
import test from 'node:test';
import { createComponentRuntime } from '../src/tools/project/component-runtime.js';
import { componentPaths } from '../src/tools/project/components.js';

function fixture(execute = async ({ code }) => ({ objects: [{ id: code }] })) {
  const files = new Map();
  const write = (path, content) => files.set(path, typeof content === 'string' ? content : JSON.stringify(content));
  const readText = async path => {
    if (!files.has(path)) throw new Error('Missing ' + path);
    return files.get(path);
  };
  function component(id, inputs = {}) {
    const name = id, definition = 'library/' + id + '/definition.json';
    write('components/' + id + '.json', { schemaVersion: 1, name, definition, inputs });
    write(definition, { schemaVersion: 1, name, entry: 'main.js', output: 'Objects',
      inputs: Object.fromEntries(Object.keys(inputs).map(role => [role, 'Input collection'])) });
    write('library/' + id + '/main.js', id);
  }
  const runtime = createComponentRuntime((files, entry) => files.readText(entry), execute);
  const refresh = () => runtime.refresh({
    files: { readText }, project: { units: 'mm', upAxis: 'Z' },
    components: componentPaths([...files.keys()].map(path => ({ path, kind: 'file' }))),
  });
  return { runtime, refresh, component, write, remove: path => files.delete(path) };
}

test('cycles block their consumers while an independent component still evaluates', async () => {
  const { runtime, refresh, component } = fixture();
  component('a', { lookup: 'b' });
  component('b', { lookup: 'a' });
  component('consumer', { input: 'a' });
  component('independent');
  await refresh();
  assert.deepEqual((await runtime.evaluate(null)).evaluated, ['independent']);
  assert.equal(runtime.inspect('consumer').status, 'blocked');
  assert.match(runtime.inspect('consumer').error, /Dependency cycle.*a.*b.*a/);
  assert.equal(runtime.inspect('independent').status, 'ready');
  component('b');
  await refresh();
  assert.deepEqual((await runtime.evaluate('consumer')).evaluated, ['b', 'a', 'consumer']);
});

test('a missing source retains the last collection and invalidates downstream until repaired', async () => {
  const { runtime, refresh, component, write, remove } = fixture();
  component('upstream');
  component('downstream', { input: 'upstream' });
  await refresh();
  assert.deepEqual((await runtime.evaluate(null)).evaluated, ['upstream', 'downstream']);
  const previous = runtime.inspect('upstream').collection;
  const source = 'library/upstream/main.js';
  remove(source);
  await refresh();
  assert.equal(runtime.inspect('downstream').status, 'stale');
  assert.deepEqual((await runtime.evaluate('downstream')).evaluated, []);
  assert.equal(runtime.inspect('upstream').status, 'error');
  assert.equal(runtime.inspect('upstream').collection, previous);
  assert.equal(runtime.inspect('downstream').status, 'blocked');
  write(source, 'recovered');
  await refresh();
  assert.deepEqual((await runtime.evaluate('upstream')).evaluated, ['upstream']);
  assert.equal(runtime.inspect('downstream').status, 'stale');
  assert.equal(runtime.inspect('upstream').collection.objects[0].id, 'recovered');
});

test('planned components block their consumers before evaluation and pick up externally saved entries', async () => {
  const { runtime, refresh, component, write, remove } = fixture();
  component('planned');
  component('consumer', { input: 'planned' });
  write('library/planned/definition.json', { schemaVersion: 1, name: 'Planned', entry: 'main.js',
    behaviour: 'Publish a new collection.', output: 'Objects', planned: true });
  const entry = 'library/planned/main.js';
  remove(entry);
  await refresh();
  assert.equal(runtime.inspect('planned').status, 'planned');
  assert.equal(runtime.inspect('consumer').status, 'blocked');
  assert.deepEqual((await runtime.evaluate(null)).evaluated, []);
  assert.equal(runtime.inspect('planned').status, 'planned');

  write(entry, 'implemented');
  await refresh();
  assert.equal(runtime.inspect('consumer').status, 'pending');
  assert.deepEqual((await runtime.evaluate('consumer')).evaluated, ['planned', 'consumer']);
  const previous = runtime.inspect('consumer').collection;
  remove(entry);
  await refresh();
  assert.equal(runtime.inspect('consumer').status, 'blocked');
  assert.equal(runtime.inspect('consumer').collection, previous);
});

test('affected evaluation runs a changed branch with its consumers and preserves unrelated work', async () => {
  const { runtime, refresh, component, write } = fixture();
  component('root');
  component('consumer', { input: 'root' });
  component('independent');
  await refresh();
  await runtime.evaluate(null);
  const independent = runtime.inspect('independent').collection;
  write('library/root/main.js', 'updated');
  assert.deepEqual(await refresh(), ['root']);
  assert.deepEqual((await runtime.evaluate(['root'], { affected: true })).evaluated, ['root', 'consumer']);
  assert.equal(runtime.inspect('independent').collection, independent);

  write('components/root.json', { schemaVersion: 1, name: 'Renamed', definition: 'library/root/definition.json', inputs: {} });
  assert.deepEqual(await refresh(), []);
  assert.equal(runtime.inspect('root').name, 'Renamed');
  assert.equal(runtime.inspect('root').status, 'ready');
});

test('an external source edit during evaluation preserves the last successful result', async () => {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { runtime, refresh, component, write } = fixture(async ({ code }) => {
    if (code === 'slow') {
      started.resolve();
      await finish.promise;
    }
    return { objects: [{ id: code }] };
  });
  component('root');
  await refresh();
  await runtime.evaluate('root');
  const previous = runtime.inspect('root').collection;
  write('library/root/main.js', 'slow');
  await refresh();
  const running = runtime.evaluate('root');
  await started.promise;
  write('library/root/main.js', 'newest');
  finish.resolve();
  assert.deepEqual((await running).evaluated, []);
  assert.equal(runtime.inspect('root').collection, previous);
  assert.equal(runtime.inspect('root').status, 'stale');
  await refresh();
  await runtime.evaluate('root');
  assert.equal(runtime.inspect('root').collection.objects[0].id, 'newest');
});
