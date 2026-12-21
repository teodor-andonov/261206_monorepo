import assert from 'node:assert/strict';
import test from 'node:test';
import factory from 'rhino3dm';
import { createCad, nativeGeometry } from '../src/cad-core.js';
import { evaluate } from '../src/evaluate.js';
import { addObject, blankProject, parseProject, removeObject } from '../src/project.js';
import { packProject, unpackProject } from '../src/files.js';

test('blank project, registered shared source, exact bodies and source round-trip', async () => {
  const project = blankProject();
  const mass = addObject(project, 'Model', 'Mass');
  const compute = addObject(project, 'Compute', 'Build mass', 'src/build.js');
  const inactive = addObject(project, 'Compute', 'Another use', 'src/build.js');
  inactive.config = { width: 10 };
  mass.stack.push(compute.id);
  compute.config = { width: 6, model: mass.id };
  const files = new Map([['src/build.js', 'ordinary JS'], ['src/helper.js', 'module helper']]);
  const reopened = unpackProject(packProject(project, files));
  assert.deepEqual(parseProject(reopened), project);
  assert.equal(reopened.get('src/helper.js'), files.get('src/helper.js'));
  const rhino = await factory();
  const cad = createCad(rhino);
  const loaded = [];
  const loader = async source => {
    loaded.push(source);
    return { controls: [{ type: 'object', key: 'model', objectType: 'Model', intent: 'write', required: true }],
      run: ({ config, cad }) => ({
      [mass.id]: { schema: { shape: 'geometry' }, elements: [{
        id: 'piece', values: { shape: [cad.box([0, 0, 0], [config.width, 3, 2]), cad.curve([[0,0,0],[0,0,2]])] },
      }] },
    }) };
  };
  try {
    const result = await evaluate(project, loader, cad.api, reopened);
    const [solid, curve] = result.get(mass.id).elements[0].values.shape;
    assert.ok(nativeGeometry(solid) instanceof rhino.Extrusion);
    assert.ok(nativeGeometry(solid).isSolid);
    assert.ok(nativeGeometry(curve) instanceof rhino.Curve);
    assert.deepEqual(loaded, ['src/build.js']);
    compute.enabled = false;
    assert.deepEqual((await evaluate(project, loader, cad.api, reopened)).get(mass.id).elements, []);
    removeObject(project, compute.id);
    assert.deepEqual(mass.stack, []);
    assert.equal(project.objects[0].id, mass.id);
  } finally { cad.prune([]); }
});

test('Massing source example survives an archive round-trip and evaluates native geometry', async () => {
  const { readFile } = await import('node:fs/promises');
  const base = new URL('../public/examples/study/', import.meta.url);
  const paths = JSON.parse(await readFile(new URL('files.json', base), 'utf8'));
  const files = new Map(await Promise.all(paths.map(async path => [path, await readFile(new URL(path, base), 'utf8')])));
  const project = parseProject(files);
  const reopened = unpackProject(packProject(project, files));
  const rhino = await factory();
  const cad = createCad(rhino);
  try {
    const data = await evaluate(parseProject(reopened), path => import(new URL(path, base)), cad.api, reopened);
    assert.equal(data.get('massing').elements[0].values.width, 7);
    assert.ok(nativeGeometry(data.get('massing').elements[0].values.shape[0]).isSolid);
  } finally { cad.prune([]); }
});
