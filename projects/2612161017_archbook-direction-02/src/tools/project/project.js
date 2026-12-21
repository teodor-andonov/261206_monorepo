import { copyCanvasDescriptor, validateCanvas } from './canvases.js';
import { discoverProject } from './discover.js';
import { isExportPath } from './exports.js';
import { fileRef } from '../../core/references.js';
import { projectReferenceResolver, referenceDiagnostics } from './reference-resolution.js';
import { componentPaths } from './components.js';
import { validateRepresentations, withRepresentationDefaults } from './representations.js';
import { copyTree, joinPath, listTree, parentPath, projectPath, writeJSON } from './files.js';

export async function openProject(files) {
  const discovery = await discoverProject(files);
  if (!discovery.project) throw new Error(discovery.diagnostics[0]?.message ?? 'Project could not be opened.');
  const tree = (await listTree(files)).filter(({ path }) => path !== '.archbook');
  const resources = { canvas: [] };
  const seen = new Set();
  for (const { kind, path } of tree) {
    if (kind !== 'file' || !path.endsWith('/canvas.json') || isExportPath(path)) continue;
    try {
      const source = await files.readText(path);
      const descriptor = validateCanvas(JSON.parse(source.replace(/^\uFEFF/, '')));
      if (seen.has(descriptor.id)) discovery.diagnostics.push({ code: 'duplicate-canvas-id', path, id: descriptor.id });
      seen.add(descriptor.id);
      resources.canvas.push({ path, descriptor, source });
    } catch (error) {
      discovery.diagnostics.push({ code: 'invalid-descriptor', path, message: error.message });
    }
  }
  const project = { ...discovery, resources, components: componentPaths(tree), tree, files };
  const resolve = projectReferenceResolver(project);
  for (const owner of [...project.models, ...resources.canvas]) {
    for (const diagnostic of referenceDiagnostics(owner.descriptor, resolve, owner)) {
      project.diagnostics.push({ ...diagnostic, referencePath: diagnostic.path, path: owner.path });
    }
  }
  return project;
}

export const resourceName = ({ path }) => parentPath(path).split('/').at(-1);

export async function createProject(files, name, guidanceFiles, starterFiles = {}) {
  if (!name?.trim()) throw new Error('A project name is required.');
  if ((await files.list('.')).length) throw new Error('Choose an empty folder for the new project.');
  for (const path of ['components', 'library', 'documents', 'references']) {
    await files.mkdir(path);
  }
  for (const [path, content] of Object.entries(guidanceFiles)) await files.write(path, content);
  const { 'project.json': template, ...sources } = starterFiles;
  for (const [path, content] of Object.entries(sources)) await files.write(path, content);
  const id = crypto.randomUUID();
  const project = withRepresentationDefaults({
    schemaVersion: 1, id, name: name.trim(), units: 'mm', upAxis: 'Z',
  });
  if (template) {
    const starter = validateRepresentations(JSON.parse(new TextDecoder().decode(template)));
    const { include, ...linework } = starter.scenes.linework;
    project.scenes.linework = linework;
    project.views.elevation = starter.views.elevation;
    project.views.default.camera = starter.views.perspective.camera;
  }
  await writeJSON(files, 'project.json', project);
  return openProject(files);
}

export function modelFolder({ path }) {
  return parentPath(path);
}

export function byId(project, type, id) {
  const entries = type === 'model' ? project.models : project.resources[type];
  const matches = entries.filter((item) => item.descriptor.id === id);
  if (matches.length !== 1) throw new Error(type + ' ' + id + ' is ' + (matches.length ? 'ambiguous.' : 'missing.'));
  return matches[0];
}

export async function transferProjectEntry(project, source, target, duplicate) {
  const files = project.files;
  projectPath(target);
  if (source === 'project.json' || source === target || target.startsWith(source + '/')) {
    throw new Error('Choose a different project-relative destination.');
  }
  const entry = project.tree.find(({ path }) => path === source);
  if (!entry || project.tree.some(({ path }) => path === target || path.startsWith(target + '/'))) {
    throw new Error('The source is missing or the destination already exists.');
  }
  const canvases = project.resources.canvas.filter(({ path }) => path === source || path.startsWith(source + '/'));
  if (canvases.length && isExportPath(target)) throw new Error('Keep Canvas packages outside exports/.');
  if (entry.kind === 'directory') {
    const nestedModels = project.models.filter(({ path }) => path.startsWith(source + '/'));
    if (duplicate && nestedModels.length && !target.startsWith('models/')) throw new Error('Place model copies inside models/.');
    if (nestedModels.length && !target.startsWith('models/')) throw new Error('Keep model packages inside models/.');
    await copyTree(files, files, source, target);
    if (duplicate) {
      for (const { path, descriptor } of nestedModels) {
        await writeJSON(files, target + path.slice(source.length), { ...descriptor, id: crypto.randomUUID() });
      }
      for (const { path, descriptor } of canvases) {
        await writeJSON(files, target + path.slice(source.length), copyCanvasDescriptor(descriptor, crypto.randomUUID()));
      }
    }
  } else {
    const resource = project.resources.canvas.find(({ path }) => path === source);
    if (source.endsWith('/canvas.json') && !target.endsWith('/canvas.json')) {
      throw new Error('Keep the Canvas descriptor named canvas.json inside a folder.');
    }
    if (duplicate && resource) {
      const copy = copyCanvasDescriptor(resource.descriptor, crypto.randomUUID());
      await writeJSON(files, target, { ...copy, name: copy.name + ' copy' });
    } else {
      await files.write(target, await files.readBytes(source));
    }
  }
  if (!duplicate) await files.remove(source);
}

export async function saveDraft(files, path, original, updated) {
  let current;
  try { current = await files.readText(path); }
  catch (error) {
    if (error.name !== 'NotFoundError' && error.code !== 'ENOENT') throw error;
  }
  if (current !== original) throw new Error('The file changed on disk. Copy your draft or reload before saving.');
  await files.write(path, updated);
}

export async function newModel(project, folder, engine) {
  const { files } = project;
  projectPath(folder);
  const base = joinPath('models', folder);
  if (project.tree.some(({ path }) => path === base)) throw new Error('That model folder already exists.');
  if (!['replicad', 'smlib'].includes(engine)) throw new Error('Choose SMLib or Replicad.');
  const id = crypto.randomUUID();
  const expression = engine === 'smlib' ? 'cad.Box(100, 100, 100)' : 'cad.makeBaseBox(100, 100, 100)';
  await files.write(joinPath(base, 'main.js'), 'export function build({ cad }) {\n  return [{ id: "solid", name: "Solid", shape: ' + expression + ' }];\n}\n');
  await writeJSON(files, joinPath(base, 'model.json'), {
    schemaVersion: 1, id, name: base.split('/').at(-1), engine, entry: fileRef('main.js'),
    parameters: {}, buildScope: null, previewTolerance: 0.5,
  });
  return id;
}

export const sourcePath = (model, path) => joinPath(parentPath(model.path), projectPath(path).join('/'));
