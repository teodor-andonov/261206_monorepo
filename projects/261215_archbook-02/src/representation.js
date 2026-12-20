function referencedObjects(type, data) {
  if (type === 'View') return data.models ?? [];
  if (type === 'Canvas') return data.items?.filter(item => item.type === 'view' || item.type === 'canvas').map(item => item.ref) ?? [];
  return [];
}

export function snapshot(type, data, inputs = new Map(), previous) {
  const references = new Map();
  for (const id of referencedObjects(type, data)) {
    const bound = inputs.get(id) ?? previous?.references.get(id);
    if (bound) references.set(id, bound);
  }
  return Object.freeze({ data, references });
}

export function createRepresentationResolver(objects, snapshots, stale = new Set()) {
  const objectsById = new Map(objects.map(object => [object.id, object]));
  function requireObject(id, type) {
    if (objectsById.get(id)?.type !== type) throw new Error('Missing ' + type + ' Object · ' + id);
  }
  function root(id, type, stage) {
    requireObject(id, type);
    const state = stage?.snapshots.get(id) ?? snapshots.get(id);
    const outdated = (stage?.snapshots.has(id) ? stage.stale : stale).has(id);
    return { state, issue: outdated ? type + ' is stale · ' + objectsById.get(id).name : '' };
  }
  function reference(parent, id, type) {
    requireObject(id, type);
    const resolved = parent.references.get(id);
    if (!resolved) throw new Error('No stage binding for ' + type + ' · ' + objectsById.get(id).name);
    return resolved;
  }
  function view(state) {
    const models = [];
    const issues = [];
    if (!state?.data.models) return { models, issues: ['View has no evaluated settings.'] };
    for (const id of new Set(state.data.models)) {
      try { models.push([id, reference(state, id, 'Model').data]); }
      catch (error) { issues.push(error.message); }
    }
    return { settings: state.data, models, issues };
  }
  return { root, reference, view };
}
