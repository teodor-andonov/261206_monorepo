import { addObject, stackId, validateProject } from './project.js';

const has = (object, key) => Object.hasOwn(object, key);
const present = value => value !== undefined && value !== null && value !== '';

export function parameterDefinitions(controls = []) {
  if (!Array.isArray(controls)) throw new Error('Compute controls must be an array.');
  const definitions = [];
  for (const control of controls) {
    if (control.type === 'group') definitions.push(...parameterDefinitions(control.controls));
    else if (!['action', 'feedback'].includes(control.type)) definitions.push(control);
  }
  return definitions;
}

function referenceSlots(definition, value) {
  if (!present(value)) return [];
  switch (definition.collection) {
    case 'list':
      return Array.isArray(value) ? value.entries() : null;
    case 'map':
      return typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : null;
    default:
      return [[null, value]];
  }
}

export function effectiveConfig(config, definitions) {
  return {
    ...Object.fromEntries(definitions.filter(def => has(def, 'default')).map(def => [def.key, def.default])),
    ...config,
  };
}

function validateValue(def, value, objects, files) {
  const label = def.label ?? def.key;
  if (!present(value)) return def.required ? 'Set ' + label + '.' : '';
  const values = def.type === 'object' ? referenceSlots(def, value) : null;
  if (def.type === 'object') {
    if (!values) return label + ' requires a reference ' + def.collection + '.';
    let count = 0;
    for (const [, id] of values) {
      if (!present(id)) continue;
      const target = objects.get(id);
      if (!target) return label + ' refers to missing object ' + id + '.';
      if (def.objectType && target.type !== def.objectType) return label + ' requires a ' + def.objectType + ' Object.';
      count++;
    }
    return def.required && !count ? 'Set ' + label + '.' : '';
  }
  const valid = {
    number: () => typeof value === 'number' && Number.isFinite(value),
    boolean: () => typeof value === 'boolean',
    text: () => typeof value === 'string',
    options: () => def.options.some(option => (typeof option === 'object' ? option.value : option) === value),
    file: () => typeof value === 'string' && (!def.suffix || value.endsWith(def.suffix)) && (!files || files.has(value)),
    element: () => typeof value?.objectId === 'string' && typeof value?.elementId === 'string',
    table: () => Array.isArray(value),
    selection: () => Array.isArray(value),
  };
  return valid[def.type]?.() ? '' : 'Invalid ' + label + '.';
}

function computeBindings(compute, module, objects, files) {
  const definitions = parameterDefinitions(module.controls);
  const seen = new Set();
  for (const def of definitions) {
    if (typeof def.key !== 'string' || !def.key || seen.has(def.key) ||
        (def.collection && (def.type !== 'object' || !['list', 'map'].includes(def.collection))) ||
        (def.intent && (def.type !== 'object' || !['read', 'write'].includes(def.intent) ||
          !['Model', 'View', 'Canvas'].includes(def.objectType)))) {
      throw new Error('Invalid compute parameter declaration: ' + def.key);
    }
    seen.add(def.key);
  }
  const config = effectiveConfig(compute.config, definitions);
  const roles = new Map();
  const errors = [];
  const unset = [];
  for (const def of definitions) {
    const value = config[def.key];
    const issue = validateValue(def, value, objects, files);
    if (issue) (issue.startsWith('Set ') ? unset : errors).push(issue);
    if (!def.intent) continue;
    for (const [, id] of referenceSlots(def, value) ?? []) {
      if (objects.get(id)?.type !== def.objectType) continue;
      if (roles.get(id) !== 'write') roles.set(id, def.intent);
    }
  }
  return { definitions, config, roles, errors, unset };
}

function orderStages(stages) {
  const ordered = [];
  const visiting = new Set();
  const seen = new Set();
  function visit(id) {
    const stage = stages.get(id);
    if (visiting.has(id)) throw new Error('Contradictory compute stack order: ' +
      [...visiting, id].map(key => stages.get(key).object.name).join(' → '));
    if (seen.has(id)) return;
    visiting.add(id);
    for (const predecessor of stage.before) visit(predecessor);
    visiting.delete(id);
    seen.add(id);
    ordered.push(stage);
  }
  for (const id of stages.keys()) visit(id);
  return ordered;
}

export function reconcileProject(project, modules, files, sourceErrors = new Map(), prior = new Map()) {
  const objects = validateProject(project);
  const stages = new Map();
  for (const object of objects.values()) {
    if (object.type !== 'Compute') continue;
    const module = modules.get(object.id);
    const stage = { object, module, participants: new Map(), before: new Set(), roles: new Map() };
    try {
      if (sourceErrors.has(object.id)) throw sourceErrors.get(object.id);
      if (typeof module?.run !== 'function') throw new Error('Missing run() in ' + object.source);
      Object.assign(stage, computeBindings(object, module, objects, files));
    } catch (error) { stage.issue = error.message; }
    stages.set(object.id, stage);
  }
  const stacks = new Map();
  for (const object of objects.values()) {
    if (!object.stack) continue;
    const ids = [];
    const append = (id, role) => {
      const stage = stages.get(id);
      const previous = ids.at(-1);
      if (previous) stage.before.add(previous);
      stage.participants.set(object.id, { object, role, previous });
      ids.push(id);
    };
    for (const entry of object.stack) {
      const id = stackId(entry);
      const stage = stages.get(id);
      const role = stage.roles.get(object.id);
      if (typeof entry !== 'string' && role !== entry.role) {
        throw new Error('Migrate ' + stage.object.name + ': declare a ' + entry.role + ' reference to ' + object.name +
          ' before converting its legacy stack.');
      }
      if (role) append(id, role);
      else if (stage.issue) append(id, prior.get(id)?.roles?.get(object.id) ?? 'unresolved');
    }
    for (const [id, stage] of stages) {
      const role = stage.roles.get(object.id);
      if (role && !stage.participants.has(object.id)) append(id, role);
    }
    stacks.set(object.id, ids);
  }
  return { ordered: orderStages(stages), stacks, stages };
}

export function applyStacks(project, { stacks }) {
  for (const object of project.objects) {
    if (stacks.has(object.id)) object.stack = stacks.get(object.id);
  }
}

export function editConfig(project, modules, files, computeId, config) {
  const candidate = structuredClone(project);
  const compute = candidate.objects.find(object => object.id === computeId && object.type === 'Compute');
  if (!compute || !modules.has(computeId)) throw new Error('Load the compute source before editing parameters.');
  compute.config = structuredClone(config);
  const relationships = reconcileProject(candidate, modules, files);
  const stage = relationships.stages.get(computeId);
  if (stage.issue) throw new Error(stage.issue);
  const old = computeBindings(project.objects.find(object => object.id === computeId),
    modules.get(computeId), validateProject(project), files);
  const introduced = stage.errors.find(issue => !old.errors.includes(issue));
  if (introduced) throw new Error(introduced);
  applyStacks(candidate, relationships);
  return candidate;
}

export function bindObject(project, modules, files, computeId, objectId, initialize = false) {
  const current = reconcileProject(project, modules, files);
  const stage = current.stages.get(computeId);
  const target = project.objects.find(object => object.id === objectId);
  if (!target?.stack || !stage) throw new Error('Choose an existing object and compute.');
  if (stage.roles.has(objectId)) return project;
  const config = { ...stage.object.config };
  for (const def of stage.definitions ?? []) {
    if (def.objectType !== target.type || !def.intent) continue;
    const value = stage.config[def.key];
    if (def.collection === 'list' && (!present(value) || Array.isArray(value))) {
      config[def.key] = [...(value || []), objectId];
    } else if (def.collection === 'map' && (!present(value) || referenceSlots(def, value))) {
      let key = objectId;
      for (let suffix = 2; has(value || {}, key); suffix++) key = objectId + '-' + suffix;
      config[def.key] = { ...value, [key]: objectId };
    } else if (!def.collection && (initialize || !present(value))) {
      config[def.key] = objectId;
    } else continue;
    return editConfig(project, modules, files, computeId, config);
  }
  return null;
}

export function createCompute(project, modules, files, { name, source, module, target }) {
  if (typeof module?.run !== 'function') throw new Error('Missing run() in ' + source);
  const candidate = structuredClone(project);
  const compute = addObject(candidate, 'Compute', name, source);
  const definitions = new Map(modules).set(compute.id, module);
  const configured = editConfig(candidate, definitions, files, compute.id, compute.config);
  return { project: target ? bindObject(configured, definitions, files, compute.id, target, true) ?? configured : configured,
    computeId: compute.id, definitions };
}

export function removeParticipation(project, modules, files, computeId, objectId) {
  const stage = reconcileProject(project, modules, files).stages.get(computeId);
  if (!stage?.definitions) throw new Error('Load the compute source before removing its bindings.');
  const config = { ...stage.object.config };
  for (const def of stage.definitions.filter(def => def.intent)) {
    const value = stage.config[def.key];
    const slots = [...(referenceSlots(def, value) ?? [])];
    if (!slots.some(([, id]) => id === objectId)) continue;
    if (def.collection === 'list') config[def.key] = value.filter(id => id !== objectId);
    else if (def.collection === 'map') {
      config[def.key] = Object.fromEntries(slots.filter(([, id]) => id !== objectId));
    } else if (value === objectId) config[def.key] = null;
  }
  return editConfig(project, modules, files, computeId, config);
}

export function reorderParticipation(project, modules, files, targetId, index, offset) {
  const candidate = structuredClone(project);
  const stack = candidate.objects.find(object => object.id === targetId)?.stack;
  if (!stack?.[index] || !stack[index + offset]) return project;
  [stack[index], stack[index + offset]] = [stack[index + offset], stack[index]];
  applyStacks(candidate, reconcileProject(candidate, modules, files));
  return candidate;
}
