import assert from 'node:assert/strict';
import test from 'node:test';
import { addObject, blankProject, manifestPath, readObjectProject, removeObject, validateProject, type ProjectObject }
  from '../src/tools/project/objects/project.ts';
import { datasetReferenceDiagnostics, emptyDataset, geometryOf, referenceResolver, validateDataset }
  from '../src/tools/project/objects/dataset.ts';
import { emptyCanvas, validateCanvas } from '../src/tools/project/objects/canvas.ts';
import { applyStacks, bindObject, createCompute, editConfig, reconcileProject, removeParticipation, reorderParticipation }
  from '../src/tools/project/objects/relationships.ts';
import { addTestObject, objectOfType } from './support/project.ts';
import { addProjectGroup, editProjectGroup, removeProjectGroup } from '../src/tools/project/objects/groups.ts';

test('group edits preserve Object assignments and promote surviving branches', () => {
  const project = blankProject('Groups');
  const root = addProjectGroup(project, 'Model', 'Root');
  const other = addProjectGroup(project, 'Model', 'Other');
  const child = addProjectGroup(project, 'Model', 'Child', root.id);
  const parentModel = addTestObject(project, 'Model', 'Parent model');
  const childModel = addTestObject(project, 'Model', 'Child model');
  parentModel.groupId = root.id;
  childModel.groupId = child.id;

  assert.throws(() => editProjectGroup(project, 'Model', root.id, 'Invalid move', child.id), /outside the group/);
  editProjectGroup(project, 'Model', root.id, 'Renamed', other.id);
  assert.equal(other.children?.[0], root);
  assert.equal(root.name, 'Renamed');
  removeProjectGroup(project, 'Model', root.id);
  assert.equal(parentModel.groupId, other.id);
  assert.equal(childModel.groupId, child.id);
  assert.deepEqual(other.children, [child]);
  assert.equal(validateProject(project).get(childModel.id), childModel);
});

test('portable manifest and independent Object registration', async () => {
  const project = blankProject('Facade');
  const model = addTestObject(project, 'Model', 'Panels');
  const view = addTestObject(project, 'View', 'Elevation');
  const canvas = addTestObject(project, 'Canvas', 'Sheet');
  const compute = addTestObject(project, 'Compute', 'Build', 'src/custom code/build.js');
  view.view = { models: [model.id], camera: { direction: [0, 1, 0] },
    properties: { [model.id]: { visibility: 'visible', material: 'finish' } } };
  project.groups = { Model: [{ id: 'skin', name: 'Skin', children: [{ id: 'panels', name: 'Panels' }] }] };
  model.groupId = 'panels';
  model.stack = [compute.id];
  assert.deepEqual(await readObjectProject({ async readText(path) {
    assert.equal(path, manifestPath);
    return '\uFEFF' + JSON.stringify(project);
  } }), project);
  view.view.models = [];
  assert.equal(objectOfType(validateProject(project).get(view.id), 'View').view.properties?.[model.id]?.material, 'finish');
  for (const source of ['src/../build.js', 'C:/build.js', 'src/aux/build.js', 'src//build.js']) {
    assert.throws(() => addObject(project, 'Compute', 'Invalid', source), /path/i);
  }
  assert.throws(() => validateProject({ ...project, schemaVersion: 4 }), /manifest/);
  const invalidObjects = project.objects.map(object => object === view ? { ...view, stack: [] } : object);
  assert.throws(() => validateProject({ ...project, objects: invalidObjects }), /cannot have compute stacks/);
  canvas.groupId = 'panels';
  assert.throws(() => validateProject(project), /Unknown group/);
  delete canvas.groupId;
  removeObject(project, compute.id);
  assert.deepEqual(model.stack, []);
  assert.equal(validateProject(project).get(view.id), view);
});

test('typed Model data retains multiple native handles and resolves nested references', () => {
  const bodies = [Object.freeze({ handle: 1 }), Object.freeze({ handle: 2 })];
  const data = {
    schema: { geometry: 'geometry', visible: 'boolean', refs: 'data', source: 'file', color: 'text' },
    elements: [
      { id: 'panel', values: { geometry: bodies, visible: true, color: '#61768e', source: 'src/inputs/panels.3dm' } },
      { id: 'counts', values: { refs: { links: [{ objectId: 'other', elementId: 'panel' }, { objectId: 'unknown' }] } } },
    ],
  };
  validateDataset(emptyDataset);
  validateDataset(data, body => bodies.some(candidate => candidate === body));
  assert.deepEqual([...geometryOf(data, data.elements[0])], bodies);
  assert.throws(() => validateDataset(data), /invalid value for geometry/);
  const objects = new Map<string, ProjectObject>([['other', { id: 'other', type: 'Model', name: 'Other', stack: [] }]]);
  const resolve = referenceResolver(objects, new Map([['other', data]]));
  const diagnostics = [...datasetReferenceDiagnostics(data, resolve, new Map())];
  assert.deepEqual(diagnostics.map(issue => issue.path), [['source'], ['refs', 'links', '1']]);
  const duplicate = { ...data, elements: [data.elements[0], data.elements[0]] };
  assert.throws(() => validateDataset(duplicate, () => true), /duplicate element ID/);
});

test('computed Canvas placements use structured references', () => {
  validateCanvas(emptyCanvas);
  const item = { id: 'elevation', x: 5, y: 5, width: 90, height: 90, type: 'view', ref: { objectId: 'elevation' } };
  validateCanvas({ width: 100, height: 100, items: [item, { ...item, type: 'canvas', id: 'nested' }] });
  assert.throws(() => validateCanvas({ width: 100, height: 100, items: [{ ...item, ref: 'elevation' }] }), /Invalid Canvas item/);
});

test('bindings keep actual stack order, distinguish semantics, and reject contradictory edits', () => {
  const project = blankProject('Study');
  const { id: a } = addObject(project, 'Model', 'A');
  const { id: b } = addObject(project, 'Model', 'B');
  const { id: c } = addObject(project, 'Model', 'C');
  const source = 'src/shared.js';
  const first = addTestObject(project, 'Compute', 'First', source);
  const second = addTestObject(project, 'Compute', 'Second', source);
  const ref = (key: string, intent?: 'read' | 'write', collection?: 'list' | 'map') =>
    ({ key, type: 'object', objectType: 'Model', intent, collection });
  const module = {
    controls: [ref('target', 'write'), ref('reads', 'read', 'list'), ref('writes', 'write', 'map'),
      ref('related'), { key: 'apply', type: 'action' }, { key: 'note', type: 'feedback' }],
    actions: { apply() {} }, feedback: { note() {} }, run() {},
  };
  const interfaces = new Map([[first.id, module], [second.id, module]]);
  first.config = { target: a, reads: [a, b, b], writes: { extra: b }, related: c };
  second.config = { target: a };
  const initial = reconcileProject(project, interfaces);
  assert.deepEqual([...initial.stages.get(first.id)?.roles ?? []], [[a, 'write'], [b, 'write']]);
  assert.deepEqual(initial.stacks.get(c), []);
  applyStacks(project, initial);
  const edited = editConfig(project, interfaces, undefined, first.id, { ...first.config, writes: {} });
  assert.equal(reconcileProject(edited, interfaces).stages.get(first.id)?.roles.get(b), 'read');
  const bound = bindObject(edited, interfaces, undefined, second.id, b);
  assert.ok(bound);
  assert.deepEqual(objectOfType(bound.objects.find(o => o.id === b), 'Model').stack, [first.id, second.id]);
  assert.equal(objectOfType(bound.objects.find(o => o.id === second.id), 'Compute').config.target, a);
  assert.throws(() => reorderParticipation(bound, interfaces, undefined, b, 1, -1), /Contradictory/);
  const removed = removeParticipation(bound, interfaces, undefined, first.id, a);
  assert.deepEqual(objectOfType(removed.objects.find(o => o.id === a), 'Model').stack, [second.id]);
  const created = createCompute(removed, interfaces, undefined, { name: 'Third', source, module, target: c });
  assert.deepEqual(objectOfType(created.project.objects.find(o => o.id === c), 'Model').stack, [created.computeId]);
  assert.equal(objectOfType(created.project.objects.at(-1), 'Compute').config.target, c);
  assert.throws(() => editConfig(removed, interfaces, undefined, first.id, { target: 'missing' }), /missing object/);
  const invalid = { run() {}, controls: [{ ...ref('camera', 'write'), objectType: 'View' }] };
  assert.match(reconcileProject(removed, new Map([[first.id, invalid]])).stages.get(first.id)?.issue ?? '',
    /Invalid compute control/);
});
