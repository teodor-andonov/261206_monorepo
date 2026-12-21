import assert from 'node:assert/strict';
import test from 'node:test';
import { blankProject, manifestPath } from '../src/tools/project/objects/project.ts';
import { validateObjectRequest } from '../src/tools/project/objects/worker-request.ts';

test('the Object worker validates source deltas and edit arguments', () => {
  const evaluation = {
    revision: 1,
    project: blankProject(),
    changed: new Map([[manifestPath, '{}']]),
    removed: [],
    force: [],
  };
  assert.doesNotThrow(() => validateObjectRequest('object-evaluate', evaluation));
  assert.throws(() => validateObjectRequest('object-evaluate', { ...evaluation, removed: ['../outside'] }), /source path/);
  assert.throws(() => validateObjectRequest('object-evaluate', { ...evaluation, changed: new Map([['src/file.js', 7]]) }), /source data/);
  assert.throws(() => validateObjectRequest('object-edit', {
    revision: 1,
    operation: 'reorderParticipation',
    arguments: ['model', 0, 2],
  }), /Invalid payload/);
});
