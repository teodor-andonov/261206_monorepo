import assert from 'node:assert/strict';
import test from 'node:test';
import { explorerTree, explorerSelected } from '../src/core/explorer-tree.js';
import { objectKey } from '../src/core/object-query.js';
import { restoreLayout, allStacks } from '../src/app/docking/layout-core.js';

const file = (path, kind = 'directory') => ({ path, name: path.split('/').at(-1), kind });
const project = {
  tree: [file('models'), file('models/grid'), file('models/grid/model.json','file'), file('models/grid/properties.json','file'),
    file('canvases'), file('canvases/study'), file('canvases/study/canvas.json','file'), file('notes.md','file')],
  models: [{ path: 'models/grid/model.json', descriptor: { id: 'grid' } }],
};
const records = [{ modelId: 'grid', id: 'a', layer: 'A::B', tags: ['review','blue'] },
  { modelId: 'grid', id: 'b', layer: 'A::C', tags: ['blue'] }];
const canvases = [{ resource: { path: 'canvases/study/canvas.json', descriptor: { id: 'study' } },
  canvas: { views: [{ id: 'v', name: 'View' }], elements: [{ id: 'e', name: 'Text' }] },
  generated: { graphics: [{ id: 'e', name: 'Generated' }], records: [{ modelId: 'canvas:study', id: 'c' }] } }];
const flatten = nodes => nodes.flatMap(node => [node, ...flatten(node.children)]);

test('unified explorer retains physical files and attaches virtual objects and Canvas results', () => {
  const tree = explorerTree({ project, records, canvases });
  const nodes = flatten(tree);
  const model = nodes.find(node => node.kind === 'model');
  assert(model.children.some(node => node.path === 'models/grid/properties.json'));
  assert(model.children.some(node => node.kind === 'records'));
  assert.equal(nodes.filter(node => node.kind === 'object').length, 2);
  const canvas = nodes.find(node => node.kind === 'canvas');
  assert.equal(canvas.children.filter(node => node.kind === 'canvas-item').length, 3);
  assert.equal(nodes.filter(node => node.kind === 'canvas-record').length, 1);
  assert.equal(new Set(nodes.map(node => node.key)).size, nodes.length);
  const objectsOnly = flatten(explorerTree({ project, records, canvases, mode: 'objects' }));
  assert(!objectsOnly.some(node => node.kind === 'file'));
});
test('authored properties are searchable and groupable with shared Object identities', () => {
  const nodes = flatten(explorerTree({ project, records, canvases, text: 'review', filterPath: ['tags'], groupPath: ['tags'] }));
  const leaves = nodes.filter(node => node.kind === 'object');
  assert.equal(leaves.length, 2);
  assert(leaves.every(node => node.record.id === 'a'));
  assert(nodes.some(node => node.kind === 'group' && node.label === 'review'));
  const selection = { type: 'objects', refs: [{ modelId: 'grid', id: 'a' }] };
  assert(leaves.every(node => explorerSelected(node, selection, new Set(selection.refs.map(objectKey)))));
  const canvasNodes = flatten(explorerTree({ project, records, canvases }));
  const chosen = canvasNodes.filter(node => explorerSelected(node, { type:'canvas', canvasId:'study', canvasItemId:'e', canvasKind:'generated' }, new Set()));
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].canvasKind, 'generated');
});
test('old object explorer layouts restore as one project explorer without dropping other panels', () => {
  const stack = (id, tabs, active) => ({ kind:'stack', id, tabs, active });
  const old = { kind:'split', axis:'x', ratio:.3, a:stack('s1',['objects','console'],'objects'), b:stack('s2',['viewer'],'viewer') };
  assert.deepEqual(allStacks(restoreLayout(old)).flatMap(s => s.tabs), ['project','console','viewer']);
  const both = { ...old, a:stack('s1',['project','objects','console'],'objects') };
  assert.deepEqual(allStacks(restoreLayout(both)).flatMap(s => s.tabs), ['project','console','viewer']);
});
