export const objectTypes = ['Model', 'Compute', 'View', 'Canvas'];
export const manifestPath = 'src/project.json';

export function sourcePath(path) {
  if (typeof path !== 'string' || !/^src\/(?:[^/\\:*?"<>|\x00-\x1f]+\/)*[^/\\:*?"<>|\x00-\x1f]+$/.test(path) ||
      path.split('/').some(part => part === '.' || part === '..' || /[. ]$/.test(part))) {
    throw new Error('Invalid source path: ' + path);
  }
  return path;
}

export function blankProject() {
  return { name: 'Untitled project', objects: [] };
}

export function validateProject(project) {
  if (typeof project?.name !== 'string' || !Array.isArray(project.objects)) {
    throw new Error('The manifest requires a name and an objects array.');
  }
  const byId = new Map();
  for (const object of project.objects) {
    if (typeof object.id !== 'string' || !object.id || byId.has(object.id) ||
        !objectTypes.includes(object.type) || typeof object.name !== 'string') {
      throw new Error('Invalid or duplicate object: ' + object.id);
    }
    byId.set(object.id, object);
  }
  for (const object of byId.values()) {
    if (object.type === 'Compute') {
      if (!sourcePath(object.source).endsWith('.js')) throw new Error('Compute source must be a .js file.');
      if (!object.config || Array.isArray(object.config) || typeof object.config !== 'object') {
        throw new Error('Compute requires a configuration object: ' + object.name);
      }
    } else {
      if (!Array.isArray(object.stack)) throw new Error('Missing stack: ' + object.name);
      const seen = new Set();
      for (const entry of object.stack) {
        const computeId = stackId(entry);
        if (byId.get(computeId)?.type !== 'Compute' || seen.has(computeId) ||
            (typeof entry !== 'string' && !['read', 'write'].includes(entry?.role))) {
          throw new Error('Invalid compute participation in ' + object.name + ': ' + computeId);
        }
        seen.add(computeId);
      }
    }
  }
  return byId;
}

export function addObject(project, type, name, source) {
  const object = { id: crypto.randomUUID(), type, name };
  if (type === 'Compute') Object.assign(object, { source: sourcePath(source), config: {}, enabled: true });
  else object.stack = [];
  project.objects.push(object);
  return object;
}

export const stackId = entry => typeof entry === 'string' ? entry : entry?.computeId;

export function removeObject(project, id) {
  project.objects = project.objects.filter(object => object.id !== id);
  for (const object of project.objects) {
    if (object.stack) object.stack = object.stack.filter(item => stackId(item) !== id);
  }
}

export function parseProject(files) {
  const source = files.get(manifestPath);
  if (typeof source !== 'string') throw new Error('Missing ' + manifestPath);
  const project = JSON.parse(source.replace(/^\uFEFF/, ''));
  validateProject(project);
  return project;
}
