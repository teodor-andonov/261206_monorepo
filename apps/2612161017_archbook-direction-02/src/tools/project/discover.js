import { inputModels, normalizePackage } from './package-settings.js';
import { validateComponentViews } from './component-views.js';
import { validateBrowserPresets } from './browser-presets.js';
import { validateRepresentations } from './representations.js';

export function validateDescriptor(value) {
  if (
    value?.schemaVersion !== 1 ||
    typeof value.id !== 'string' || !value.id.trim() ||
    typeof value.name !== 'string' || !value.name.trim()
  ) {
    throw new Error('Expected schemaVersion 1 and nonempty id and name strings.');
  }
  return value;
}

async function readDescriptor(files, path, diagnostics) {
  try {
    const source = await files.readText(path);
    return validateDescriptor(JSON.parse(source.replace(/^\uFEFF/, '')));
  } catch (error) {
    diagnostics.push({ code: 'invalid-descriptor', path, message: error.message });
    return null;
  }
}

async function findModels(files, directory, models, diagnostics) {
  const entries = await files.list(directory);
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (entry.kind === 'directory') {
      await findModels(files, path, models, diagnostics);
    } else if (entry.name === 'model.json') {
      const descriptor = await readDescriptor(files, path, diagnostics);
      if (descriptor) {
        try { models.push({ path, descriptor: normalizePackage(descriptor) }); }
        catch (error) { diagnostics.push({ code: 'invalid-descriptor', path, message: error.message }); }
      }
    }
  }
}

export async function discoverProject(files) {
  const models = [];
  const diagnostics = [];
  const entries = await files.list('.');
  if (!entries.some(({ name, kind }) => name === 'project.json' && kind === 'file')) {
    diagnostics.push({
      code: 'missing-project',
      path: 'project.json',
      message: 'The folder does not contain a project.json file.',
    });
    return { project: null, models, diagnostics };
  }

  let project = await readDescriptor(files, 'project.json', diagnostics);
  if (project) {
    try { validateComponentViews(project); }
    catch (error) {
      diagnostics.push({ code: 'invalid-object-views', path: 'project.json', message: error.message });
      const { objectViews, defaultObjectView, ...usable } = project;
      project = usable;
    }
    try { validateBrowserPresets(project); }
    catch (error) {
      diagnostics.push({ code: 'invalid-browser-presets', path: 'project.json', message: error.message });
      const { browserPresets, defaultBrowserPreset, ...usable } = project;
      project = usable;
    }
    try { validateRepresentations(project); }
    catch (error) { diagnostics.push({ code: 'invalid-representations', path: 'project.json', message: error.message }); }
  }
  if (project && entries.some(({ name, kind }) => name === 'models' && kind === 'directory')) {
    await findModels(files, 'models', models, diagnostics);
  }

  const modelsById = new Map();
  for (const model of models) {
    const id = model.descriptor.id;
    const matches = modelsById.get(id) ?? [];
    matches.push(model.path);
    modelsById.set(id, matches);
  }
  for (const [id, paths] of modelsById) {
    if (paths.length > 1) diagnostics.push({ code: 'duplicate-model-id', id, paths });
  }

  for (const { path, descriptor } of models) {
    let inputs;
    try { inputs = inputModels(descriptor); }
    catch (error) {
      diagnostics.push({ code: 'invalid-inputs', path, message: error.message });
      continue;
    }
    for (const [input, targetId] of Object.entries(inputs)) {
      const matches = modelsById.get(targetId) ?? [];
      if (matches.length !== 1) {
        const code = matches.length ? 'ambiguous-input' : 'unresolved-input';
        diagnostics.push({ code, path, input, targetId });
      }
    }
  }

  return { project, models, diagnostics };
}
