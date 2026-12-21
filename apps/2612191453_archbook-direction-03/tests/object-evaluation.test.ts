import assert from 'node:assert/strict';
import test from 'node:test';
import { blankProject, isRecord } from '../src/tools/project/objects/project.ts';
import { createObjectSession } from '../src/tools/project/objects/session.ts';
import { createObjectWorker } from '../src/tools/project/objects/worker.ts';
import { evaluateStages } from '../src/tools/project/objects/evaluate.ts';
import { createNativeGeometry } from '../src/tools/project/objects/native-geometry.ts';
import { snapshot } from '../src/tools/project/objects/snapshots.ts';
import { addTestObject, objectOfType } from './support/project.ts';
import { deferred } from './support/deferred.ts';

const binding = (key: string, intent: 'read' | 'write', collection?: 'list') =>
  ({ type: 'object', key, intent, collection, objectType: 'Model' });
const data = (n: number) => ({ schema: { count: 'number' }, elements: [{ id: 'row', values: { count: n } }] });

function readConfig(context: unknown) {
  assert.ok(isRecord(context) && isRecord(context.config));
  const { output, amount } = context.config;
  assert.ok(typeof output === 'string' && typeof amount === 'number');
  return { ...context.config, output, amount, writes: context.config.writes, fail: context.config.fail };
}

test('sequential writes are atomic, cached and invalidated by used resources', async () => {
  const project = blankProject();
  const a = addTestObject(project, 'Model', 'A');
  const b = addTestObject(project, 'Model', 'B');
  const first = addTestObject(project, 'Compute', 'First', 'src/shared.js');
  const second = addTestObject(project, 'Compute', 'Second', 'src/shared.js');
  first.config = { output: a.id, writes: [b.id], reads: [a.id], amount: 2 };
  second.config = { output: a.id, amount: 3 };
  let loads = 0;
  const runs: number[] = [];
  const module = {
    controls: [binding('output', 'write'), binding('writes', 'write', 'list'), binding('reads', 'read', 'list'),
      { type: 'number', key: 'amount' }, { type: 'boolean', key: 'fail' }],
    run(context: unknown) {
      const config = readConfig(context);
      assert.ok(isRecord(context) && isRecord(context.input) && isRecord(context.files) && typeof context.files.get === 'function');
      runs.push(config.amount);
      const input = context.input[config.output];
      assert.ok(isRecord(input) && Array.isArray(input.elements));
      const element: unknown = input.elements[0];
      const preceding = isRecord(element) && isRecord(element.values) ? element.values.count : 0;
      assert.ok(typeof preceding === 'number');
      const total = preceding + config.amount;
      const result: Record<string, unknown> = { [config.output]: data(total) };
      if (Array.isArray(config.writes)) {
        for (const id of config.writes) {
          const bytes: unknown = context.files.get('src/value.bin');
          assert.ok(typeof id === 'string' && bytes instanceof Uint8Array);
          result[id] = config.fail ? {} : data(total + bytes[0]);
        }
      }
      return result;
    },
  };
  const load = async () => { loads++; return module; };
  const files = new Map([['src/value.bin', Uint8Array.of(1)]]);
  let result: Awaited<ReturnType<typeof evaluateStages>> | undefined;
  const evaluate = async (force?: string[]) => {
    result = await evaluateStages(project, { load, files, prior: result?.stages, force: new Set(force) });
    return result;
  };
  const count = (id: string) => {
    const state = result?.snapshots.get(id)?.data;
    assert.ok(state && 'elements' in state);
    return state.elements[0]?.values.count;
  };
  const state = (id: string) => result?.stages.get(id)?.state;
  await evaluate();
  assert.deepEqual([loads, ...runs, count(a.id), count(b.id)], [1, 2, 3, 5, 3]);
  await evaluate();
  assert.deepEqual(runs, [2, 3]);
  files.set('src/value.bin', Uint8Array.of(4));
  await evaluate();
  assert.deepEqual([count(a.id), count(b.id), ...runs], [5, 6, 2, 3, 2, 3]);
  first.paused = true;
  first.config.amount = 4;
  await evaluate();
  assert.equal(state(first.id), 'stale');
  assert.equal(state(second.id), 'blocked');
  assert.equal(count(a.id), 5);
  await evaluate([first.id]);
  assert.equal(count(a.id), 7);
  first.config.fail = true;
  await evaluate([first.id]);
  assert.equal(state(first.id), 'error');
  assert.equal(state(second.id), 'blocked');
  assert.equal(count(b.id), 8);
  first.enabled = false;
  await evaluate();
  assert.equal(state(first.id), 'disabled');
  assert.equal(count(a.id), 3);
  assert.equal(count(b.id), undefined);
});

test('an in-flight result superseded by a draft cannot replace the last published contents', async () => {
  const project = blankProject();
  const model = addTestObject(project, 'Model', 'Model');
  const compute = addTestObject(project, 'Compute', 'Compute', 'src/run.js');
  compute.config = { output: model.id, amount: 1 };
  const files = new Map([[compute.source, 'source']]);
  const entered = deferred<void>();
  const finish = deferred<void>();
  const module = {
    controls: [binding('output', 'write'), { type: 'number', key: 'amount' },
      { type: 'action', key: 'assign' }, { type: 'feedback', key: 'summary' }],
    async run(context: unknown) {
      const config = readConfig(context);
      if (config.amount === 2) {
        entered.resolve();
        await finish.promise;
      }
      return { [config.output]: data(config.amount) };
    },
    actions: { assign(context: unknown) {
      assert.ok(isRecord(context) && Array.isArray(context.selection));
      return { kind: 'action-result', parameters: { ...readConfig(context), amount: context.selection.length }, feedback: 'Captured' };
    } },
    feedback: { summary: (context: unknown) => `Count ${readConfig(context).amount}` },
  };
  const dispatch = createObjectWorker((source, path) => source.readText(path), async () => module);
  const session = createObjectSession({ run: (action, payload, report) => dispatch({ action, payload }, report), close() {} });
  const count = () => session.latest?.snapshots.get(model.id)?.data.elements?.[0]?.values.count;
  await session.update(project, files);
  compute.config.amount = 2;
  const superseded = session.update(project, files);
  await entered.promise;
  compute.config.amount = 3;
  const pending = session.update(project, files);
  assert.equal(count(), 1);
  finish.resolve();
  assert.equal(await superseded, undefined);
  await pending;
  assert.equal(count(), 3);
  assert.equal(await session.feedback(compute.id, 'summary'), 'Count 3');
  const { project: draft } = await session.action(compute.id, 'assign', [{ objectId: model.id, elementId: 'row' }]);
  assert.equal(objectOfType(draft.objects.find(object => object.id === compute.id), 'Compute').config.amount, 1);
  assert.equal(count(), 3);
  await assert.rejects(session.update({ ...project, schemaVersion: 99 }, files), /manifest/);
  assert.equal(count(), 3);
  session.close();
});

test('native geometry ownership follows retained stage snapshots', async () => {
  const native = createNativeGeometry();
  const engine = await native.api.engine('smlib');
  const kept = engine.own(engine.cad.Box(3, 4, 5));
  const detached = engine.own(engine.cad.Box(1, 1, 1));
  const state = snapshot('Model', {
    schema: { body: 'geometry' }, elements: [{ id: 'body', values: { body: [kept] } }],
  });
  native.prune({ snapshots: new Map(), stages: new Map([['stage', {
    snapshots: new Map([['model', state]]),
  }]]) });
  assert.equal(native.owns(detached), false);
  assert.equal(native.owns(kept), true);
  assert.ok(native.display(kept).positions?.length);
  assert.match(await native.step([kept], undefined), /ISO-10303-21;/);
  native.prune();
  assert.equal(native.owns(kept), false);
  assert.throws(() => native.display(kept), /no longer available/);
});
