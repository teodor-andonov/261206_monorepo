import { copyTree, joinPath, parentPath, readJSON, writeJSON } from './files.js';
import { validateComponent, validateDefinition } from './components.js';
import { saveDraft } from './project.js';

function nextId(project, folder, name, extension = '') {
  const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'component';
  const taken = new Set(project.tree.map(({ path }) => path.toLowerCase()));
  let id = stem;
  for (let suffix = 2; taken.has(joinPath(folder, id + extension)); suffix++) id = stem + '-' + suffix;
  return id;
}

async function writeInstance(project, instance) {
  const id = nextId(project, 'components', instance.name, '.json');
  await writeJSON(project.files, 'components/' + id + '.json', validateComponent(instance));
  return id;
}

export async function addComponent(project, definitionPath) {
  const definition = validateDefinition(await readJSON(project.files, definitionPath));
  return writeInstance(project, { schemaVersion: 1, name: definition.name, definition: definitionPath, inputs: {}, parameters: {} });
}

export async function addPlannedDefinition(project, specification) {
  const definition = validateDefinition({ schemaVersion: 1, entry: 'evaluate.js', planned: true, ...specification });
  const path = 'library/' + nextId(project, 'library', definition.name) + '/definition.json';
  await writeJSON(project.files, path, definition);
  return path;
}

function instancePath(project, id) {
  const path = project.components.find(component => component.id === id)?.path;
  if (!path) throw new Error('Missing component ' + id + '.');
  return path;
}

export async function copyComponent(project, id, mode) {
  const { files } = project;
  const path = instancePath(project, id);
  const original = await files.readText(path);
  const instance = validateComponent(JSON.parse(original.replace(/^\uFEFF/, '')));
  if (mode === 'linked') return writeInstance(project, { ...instance, name: instance.name + ' copy' });

  validateDefinition(await readJSON(files, instance.definition));
  const source = parentPath(instance.definition);
  const parent = parentPath(source);
  const target = joinPath(parent, nextId(project, parent, source.split('/').at(-1) + '-copy'));
  try {
    // Keep the copy at the same depth so relative imports outside the folder still resolve.
    await copyTree(files, files, source, target);
    const copy = { ...instance, definition: joinPath(target, 'definition.json') };
    if (mode === 'independent') return await writeInstance(project, { ...copy, name: instance.name + ' copy' });
    await saveDraft(files, path, original, JSON.stringify(copy, null, 2) + '\n');
    return id;
  } catch (error) {
    await files.remove(target).catch(() => {});
    throw error;
  }
}

export async function removeComponentSource(project, { id, definitionPath }) {
  const path = id ? instancePath(project, id) : definitionPath;
  const references = [];
  for (const entry of project.components) {
    if (entry.id === id) continue;
    const instance = await readJSON(project.files, entry.path);
    if (id ? Object.values(instance.inputs ?? {}).includes(id) : instance.definition === definitionPath) {
      references.push(instance.name ?? entry.id);
    }
  }
  if (references.length) throw new Error('Still used by ' + references.join(', ') + '.');
  await project.files.remove(path);
}
