import test from 'node:test';
import assert from 'node:assert/strict';
import { projectRequests } from '../src/engine/requests.ts';
import { projectClient } from '../src/engine/client.ts';
import { evaluateProject, inspectObject, inspectProject } from '../src/engine/inspection.ts';
import { openProjectSession } from '../src/engine/project-session.ts';
import { blankProject } from '../src/tools/project/objects/project.ts';
import { createObjectSession } from '../src/tools/project/objects/session.ts';
import { addTestObject, projectFiles } from './support/project.ts';

test('file requests prepare evaluation and return inspection records without display buffers', async () => {
  const calls: string[] = [];
  const project = blankProject('Facade');
  const model = addTestObject(project, 'Model', 'Facade');
  const compute = addTestObject(project, 'Compute', 'Panels', 'src/panels.js');
  model.stack = [compute.id];
  const source: Parameters<typeof evaluateProject>[0] = {
    project,
    latest: {
      revision: 0, controls: new Map(), staleObjects: new Set(), stacks: new Map(),
      snapshots: new Map([[model.id, { revision: 0, data: { schema: { body: 'geometry' },
        elements: [{ id: 'panel', values: { body: [{ positions: [0, 0, 0] }] } }] }, issues: [], references: new Map() }]]),
      stages: new Map([[compute.id, { state: 'current', roles: new Map([[model.id, 'write']]) }]]),
    },
    async force(ids) { calls.push(...ids); },
    async synchronize() {},
  };
  const requests = projectRequests({
    snapshot: () => ({ project: inspectProject(source),
      evaluation: { state: 'ready', revision: 0, evaluatedRevision: 0, computeId: undefined, error: undefined } }),
    inspect: (id, limit = 100) => inspectObject(source, id, limit),
    evaluate: ({ computeId, force = false } = {}) => evaluateProject(source, { computeId, force }),
    async export() { assert.fail('Unexpected export.'); },
  });
  assert.throws(() => requests['compute.evaluate']({ computeId: '' }), /Object ID/);
  const execute = requests['compute.evaluate']({ computeId: compute.id, force: true });
  assert.deepEqual(calls, []);
  assert.equal((await execute()).stages[0].stage?.roles[model.id], 'write');
  assert.deepEqual(calls, [compute.id]);
  const result = await requests['object.inspect']({ objectId: model.id })();
  assert.deepEqual(result.elements, [{ id: 'panel', values: { body: { bodies: 1 } } }]);
});

test('Object file requests validate export arguments before running work', async () => {
  const files = projectFiles(new Map([['src/project.json', JSON.stringify(blankProject())]]));
  const source = await openProjectSession(files, {
    change() {}, report() {},
    createRuntime: notify => createObjectSession({ async run() { assert.fail('Unexpected evaluation.'); }, close() {} }, notify),
  });
  const requests = projectRequests(projectClient(source));
  try {
    assert.throws(() => requests['object.export']({ format: 'step' }), /Object ID/);
    assert.throws(() => requests['object.export']({ objectId: 'panels', format: 'svg' }), /format/);
    assert.throws(() => requests['object.export']({ objectId: 'study', format: 'pdf', dpi: 0 }), /resolution/);
    assert.throws(() => requests['object.inspect']({ objectId: 'panels', limit: -1 }), /limit/);
  } finally {
    source.close();
  }
});
