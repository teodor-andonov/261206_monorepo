import assert from 'node:assert/strict';
import test from 'node:test';
import { objectPropertyOptions, propertyValue, queryObjects } from '../src/core/object-query.js';
import { fileRef, objectRef, parseReference, validateReferences } from '../src/core/references.js';

const tags = ['classification', 'tags'];
const panel = (modelId, id, values) =>
  ({ modelId, id, classification: { tags: values } });

test('a serialized query combines model-local references and nested list filters', () => {
  const target = panel('facade', '01', ['glazing', 'north', 'north']);
  const records = [
    target,
    panel('roof', '01', ['glazing']),
    panel('facade', '02', ['opaque']),
    panel('facade', '03', ['glazing']),
  ];
  const query = JSON.parse(JSON.stringify({
    refs: [{ $ref: 'facade/01' }, { $ref: 'facade/02' }],
    filter: [{ path: tags, value: 'glazing' }],
    groupBy: tags,
  }));
  const result = queryObjects(records, query);
  assert.deepEqual(result.records, [target]);
  assert.equal(result.records[0], target);
  assert.deepEqual(result.groups.map(({ label, records }) => [label, records]), [
    ['glazing', [target]], ['north', [target]],
  ]);
  assert.deepEqual(queryObjects(records, { refs: [] }).records, []);
});

test('text filters match individual tags and retain typed group keys', () => {
  const records = [
    panel('facade', '01', ['North glazing', 0, '0', false]),
    panel('facade', '02', ['South', 'glazing']),
    { modelId: 'facade', id: '03' },
  ];
  const result = queryObjects(records, {
    filter: [{ path: tags, operator: 'contains', value: 'NORTH' }],
    groupBy: tags,
  });
  assert.deepEqual(result.records, [records[0]]);
  assert.deepEqual(result.groups.map(({ key }) => key), ['"North glazing"', '0', '"0"', 'false']);
  assert.deepEqual(queryObjects(records, { groupBy: tags }).groups.at(-1).records, [records[2]]);
});

test('reference values preserve escaped identities and remain distinct from plain strings', () => {
  const target = objectRef('west/grid', 'cell:%');
  assert.deepEqual(target, { $ref: 'west%2Fgrid/cell%3A%25' });
  assert.deepEqual(parseReference(target), { kind: 'object', modelId: 'west/grid', id: 'cell:%' });
  assert.deepEqual(parseReference(fileRef('faces/a b.js')), { kind: 'file', scope: './', path: 'faces/a b.js' });
  assert.throws(() => validateReferences({ links: [{ ref: { $ref: 'file:./%2e%2e/outside' } }] }), /\["links","0","ref"\]/);
  const records = [{ modelId: 'west/grid', id: 'cell:%', neighbours: [target] }];
  assert.deepEqual(queryObjects(records, { refs: [target], filter: [{ path: ['neighbours'], value: target }] }).records, records);
  assert.deepEqual(queryObjects(records, { filter: [{ path: ['neighbours'], value: target.$ref }] }).records, []);
});

test('property pickers keep wide maps as a single field and discover stable nested fields', () => {
  const records = Array.from({ length: 100 }, (_, index) => ({
    sourcePriority: { ['guide-' + index]: 'A' },
    classification: { tags: ['primary'] },
    corners: [[0, 0], [1, 1]],
  }));
  const options = objectPropertyOptions(records).map(([path]) => JSON.parse(path));
  assert.deepEqual(options, [
    ['classification'],
    ['classification', 'tags'],
    ['corners'],
    ['sourcePriority'],
  ]);
  assert.equal(propertyValue(records[0], ['sourcePriority', 'guide-0']), 'A');
});
