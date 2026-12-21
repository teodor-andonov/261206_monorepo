import assert from 'node:assert/strict';
import { cp, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { nodeProjectFiles } from '../scripts/support/node-project-files.js';
import { discoverProject } from '../src/tools/project/discover.js';
import { newCanvas } from '../src/tools/project/canvases.js';
import { byId, createProject, openProject, transferProjectEntry } from '../src/tools/project/project.js';
async function openFixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'archbook-discovery-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await cp(new URL('../examples/discovery/', import.meta.url), root, { recursive: true });
  return root;
}

test('nested model references follow identity after a folder rename', async (t) => {
  const root = await openFixture(t);
  const files = nodeProjectFiles(root);
  const original = await discoverProject(files);
  assert.equal(original.project.id, 'discovery-fixture');
  assert.equal(original.models.length, 2);
  assert.deepEqual(original.diagnostics, []);

  await rename(join(root, 'models/references/envelope'), join(root, 'models/references/renamed'));
  const moved = await discoverProject(files);
  assert.deepEqual(moved.diagnostics, []);
  const model = moved.models.find(({ descriptor }) => descriptor.id === 'envelope');
  assert.equal(model.path, 'models/references/renamed/model.json');
});

test('duplicate model IDs leave input references ambiguous', async (t) => {
  const root = await openFixture(t);
  await cp(join(root, 'models/references/envelope'), join(root, 'models/references/copy'), { recursive: true });
  const { diagnostics } = await discoverProject(nodeProjectFiles(root));
  assert.deepEqual(diagnostics.map(({ code }) => code), ['duplicate-model-id', 'ambiguous-input']);
  assert.equal(diagnostics[1].targetId, 'envelope');
});

test('invalid descriptors and unresolved inputs are both reported', async (t) => {
  const root = await openFixture(t);
  await writeFile(join(root, 'models/references/envelope/model.json'), '{');
  const { diagnostics } = await discoverProject(nodeProjectFiles(root));
  assert.deepEqual(diagnostics.map(({ code }) => code), ['invalid-descriptor', 'unresolved-input']);
});

test('a folder without a root descriptor is rejected', async (t) => {
  const root = await openFixture(t);
  await rm(join(root, 'project.json'));
  const result = await discoverProject(nodeProjectFiles(root));
  assert.equal(result.project, null);
  assert.deepEqual(result.models, []);
  assert.equal(result.diagnostics[0].code, 'missing-project');
});

test('new projects have no standalone View or Page resources', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'archbook-create-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = await createProject(nodeProjectFiles(root), 'New Project', {});
  assert.equal(project.project.defaultViewId, undefined);
  assert.deepEqual(project.resources, { canvas: [] });
  assert(project.tree.every(({ path }) => !/^media\/(views|pages)/.test(path)));
});

test('Canvas packages keep local View and Scene references through a move and copy', async (t) => {
  const files = nodeProjectFiles(await openFixture(t));
  const id = await newCanvas(await openProject(files), 'Survey', { width: 297, height: 210 });
  const project = await openProject(files);
  const { descriptor } = byId(project, 'canvas', id);
  assert.deepEqual(descriptor.views[0].scene, { $ref: 'scene:' + descriptor.scenes[0].id });
  await files.write('exports/snapshot/canvas.json', JSON.stringify(descriptor));
  await assert.rejects(transferProjectEntry(project, 'canvases/Survey', 'exports/survey', false), /outside exports/);
  await transferProjectEntry(project, 'canvases/Survey', 'documents/survey', false);
  const moved = await openProject(files);
  assert.equal(byId(moved, 'canvas', id).path, 'documents/survey/canvas.json');
  await transferProjectEntry(moved, 'documents/survey', 'canvases/copy', true);
  const reopened = await openProject(files);
  const copy = reopened.resources.canvas.find(({ path }) => path === 'canvases/copy/canvas.json').descriptor;
  assert.notEqual(copy.id, id);
  assert.deepEqual(copy.views, descriptor.views);
  assert.deepEqual(copy.scenes, descriptor.scenes);
  assert.deepEqual(reopened.diagnostics, []);
  assert.equal(reopened.resources.canvas.length, 2);
});
