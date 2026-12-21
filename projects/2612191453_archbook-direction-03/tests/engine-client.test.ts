import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { projectClient } from '../src/engine/client.ts';
import { projectRequests } from '../src/engine/requests.ts';
import { openProjectSession } from '../src/engine/project-session.ts';
import { blankProject } from '../src/tools/project/objects/project.ts';
import { createObjectSession } from '../src/tools/project/objects/session.ts';
import { createObjectWorker } from '../src/tools/project/objects/worker.ts';
import { addTestObject, projectFiles } from './support/project.ts';

test('the project client shares worker results and inspection with file requests', async () => {
  const project = blankProject('Engine fixture');
  const model = addTestObject(project, 'Model', 'Records');
  const compute = addTestObject(project, 'Compute', 'Generate', 'src/run.js');
  const view = addTestObject(project, 'View', 'Preview');
  view.view.models = [model.id];
  compute.config = { model: model.id };
  model.stack = [compute.id];
  const content = new Map([['src/project.json', JSON.stringify(project)], ['src/run.js', 'fixture']]);
  const events: string[] = [];
  const files = projectFiles(content);
  const dispatch = createObjectWorker((source, path) => source.readText(path), async () => ({
    controls: [{ key: 'model', type: 'object', objectType: 'Model', intent: 'write' }],
    run: () => ({ [model.id]: { schema: { value: 'number' }, elements: [{ id: 'row', values: { value: 7 } }] } }),
  }));
  const session = await openProjectSession(files, {
    change: kind => events.push(kind),
    report: message => assert.fail(message),
    createRuntime: notify => createObjectSession({ run: (action, payload, progress) =>
      dispatch({ action, payload }, progress), close() {} }, notify),
  });
  const renderCalls: number[] = [];
  const client = projectClient(session, {
    async render({ object, format, dpi }) {
      assert.equal(object.id, view.id);
      assert.equal(format, 'png');
      renderCalls.push(dpi);
      return { data: new TextEncoder().encode('image bytes'), warnings: [] };
    },
  });
  try {
    await client.evaluate();
    const inspection = client.inspect(model.id);
    assert.deepEqual(inspection.elements, [{ id: 'row', values: { value: 7 } }]);
    const requests = projectRequests(client);
    const request = requests['object.inspect']({ objectId: model.id });
    assert.deepEqual(await request(), inspection);
    const exportRequest = requests['object.export']({ objectId: view.id, format: 'png', dpi: 96 });
    assert.deepEqual(renderCalls, []);
    const fromRequest = await exportRequest();
    const fromClient = await client.export(view.id, 'png', 96);
    assert.notEqual(fromClient.path, fromRequest.path);
    assert.deepEqual(renderCalls, [96, 96]);
    assert.equal(content.get(fromRequest.path), 'image bytes');
    assert.equal(content.get(fromClient.path), 'image bytes');
    const { project: summary, evaluation } = client.snapshot();
    assert.equal(summary?.name, 'Engine fixture');
    assert.equal(evaluation.state, 'ready');
    assert.equal(evaluation.revision, evaluation.evaluatedRevision);
    assert.ok(events.includes('results'));
  } finally {
    client.close();
  }
});

test('the engine dependency graph stays outside the UI and browser host', async () => {
  const seen = new Set<string>();
  async function visit(url: URL) {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const code = await readFile(url, 'utf8');
    for (const [, specifier] of code.matchAll(/(?:from |import )['"]([^'"]+)['"]/g)) {
      assert.doesNotMatch(specifier, /^(react|react-dom|@base-ui)(\/|$)/);
      if (specifier.startsWith('.')) {
        const target = new URL(specifier, url);
        assert.doesNotMatch(target.pathname, /\/src\/(app|experimental|components)\//);
        await visit(target);
      }
    }
  }
  for (const file of ['client.ts', 'project-session.ts', 'inspection.ts', 'requests.ts', 'exports.ts', 'native-export.ts']) {
    await visit(new URL('../src/engine/' + file, import.meta.url));
  }
});
