import { joinPath, parentPath, projectPath } from './files.js';
import { validateCollectionQuery } from '../../core/collection-query.js';

const identifier = /^[a-z0-9][a-z0-9_-]*$/;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
export const componentOwner = id => 'component:' + id;

export function authoredResultProperties(instance) {
  const legacy = instance.overrides ?? {};
  return { ...legacy, ...Object.fromEntries(Object.entries(instance.resultProperties ?? {}).map(([id, fields]) =>
    [id, { ...(Object.hasOwn(legacy, id) ? legacy[id] : {}), ...fields }])) };
}

export function compatibleComponentInput(definition, role, upstream) {
  const expected = Object.hasOwn(definition?.inputTypes ?? {}, role) ? definition.inputTypes[role] : undefined;
  return !expected || !upstream?.outputType || [expected].flat().includes(upstream.outputType);
}

function validPropertyValue(value, descriptor) {
  return typeof descriptor === 'string' || (descriptor.type === typeof value &&
    (descriptor.type !== 'number' || (Number.isFinite(value) && (!descriptor.integer || Number.isInteger(value)) &&
      (descriptor.min === undefined || value >= descriptor.min))));
}

export function definitionPaths(tree) {
  return tree.filter(({ kind, path }) => kind === 'file' && /^library\/.+\/definition\.json$/.test(path))
    .map(({ path }) => path);
}

export function componentPaths(tree) {
  return tree.flatMap(({ kind, path }) => {
    const id = /^components\/([a-z0-9][a-z0-9_-]*)\.json$/.exec(path)?.[1];
    return kind === 'file' && id ? [{ id, path }] : [];
  });
}

export function validateComponent(value) {
  if (value?.schemaVersion !== 1 || typeof value.name !== 'string' || !value.name.trim() ||
      typeof value.definition !== 'string' || !value.definition.startsWith('library/') ||
      !value.definition.endsWith('/definition.json')) {
    throw new Error('Expected schemaVersion 1, a name and a library definition path.');
  }
  projectPath(value.definition);
  if (value.parameters !== undefined && !object(value.parameters)) throw new Error('Parameters must be a JSON object.');
  if (value.inputs !== undefined && (!object(value.inputs) ||
      Object.values(value.inputs).some(id => typeof id !== 'string' || !identifier.test(id)))) {
    throw new Error('Inputs must map named roles to component IDs.');
  }
  if (value.inputQueries !== undefined) {
    if (!object(value.inputQueries)) throw new Error('inputQueries must map roles to queries.');
    Object.values(value.inputQueries).forEach(validateCollectionQuery);
  }
  if (value.outputQuery !== undefined) validateCollectionQuery(value.outputQuery);
  for (const key of ['overrides', 'resultProperties']) {
    if (value[key] !== undefined && (!object(value[key]) || !Object.values(value[key]).every(object))) {
      throw new Error(key + ' must map local Object IDs to property maps.');
    }
  }
  return value;
}

export function validateDefinition(value) {
  if (value?.schemaVersion !== 1 || typeof value.name !== 'string' || !value.name.trim() ||
      typeof value.output !== 'string' || !value.output.trim() ||
      typeof value.entry !== 'string' || !value.entry.endsWith('.js')) {
    throw new Error('Expected schemaVersion 1, a name, an output description and a JavaScript entry.');
  }
  projectPath(value.entry);
  if (value.behaviour !== undefined && (typeof value.behaviour !== 'string' || !value.behaviour.trim())) {
    throw new Error('Behaviour must be nonempty text.');
  }
  if (value.planned !== undefined && typeof value.planned !== 'boolean') throw new Error('Planned must be a boolean.');
  if (value.outputType !== undefined && (typeof value.outputType !== 'string' || !identifier.test(value.outputType))) {
    throw new Error('Output type must be an identifier.');
  }
  for (const field of ['inputs', 'references']) {
    if (value[field] !== undefined && (!object(value[field]) ||
        Object.values(value[field]).some(description => typeof description !== 'string' || !description.trim()))) {
      throw new Error(field + ' must map names to nonempty text.');
    }
  }
  for (const field of ['parameters', 'exposedProperties']) {
    if (value[field] === undefined) continue;
    if (!object(value[field]) || !Object.values(value[field]).every(descriptor => typeof descriptor === 'string'
      ? descriptor.trim() : object(descriptor) && ['number', 'string', 'boolean'].includes(descriptor.type) &&
      (!Object.hasOwn(descriptor, 'default') || validPropertyValue(descriptor.default, descriptor)))) {
      throw new Error(field + ' must declare a description or a typed property.');
    }
  }
  for (const path of Object.values(value.references ?? {})) {
    projectPath(path);
    if (!/^references\/.+\.3dm$/i.test(path)) throw new Error('Expected a Rhino file under references/: ' + path);
  }
  if (value.inputTypes !== undefined && (!object(value.inputTypes) ||
      !Object.entries(value.inputTypes).every(([role, types]) => Object.hasOwn(value.inputs ?? {}, role) &&
        [types].flat().length && [types].flat().every(type => typeof type === 'string' && identifier.test(type))))) {
    throw new Error('Input types must assign collection type identifiers to declared roles.');
  }
  return value;
}

export async function componentPlan({ id, path }, readText) {
  const plan = { id, path, name: id, inputs: {}, inputQueries: {} };
  const read = async path => {
    const source = await readText(path);
    try { return JSON.parse(source.replace(/^\uFEFF/, '')); }
    catch (error) { throw new Error(path + ': ' + error.message); }
  };
  try {
    const instance = validateComponent(await read(path));
    Object.assign(plan, { name: instance.name, definitionPath: instance.definition, inputs: instance.inputs ?? {},
      parameters: instance.parameters ?? {}, inputQueries: instance.inputQueries ?? {},
      outputQuery: instance.outputQuery, authoredProperties: authoredResultProperties(instance) });
    const definition = validateDefinition(await read(instance.definition));
    plan.definition = definition;
    plan.entry = joinPath(parentPath(instance.definition), definition.entry);
    plan.references = definition.references ?? {};
    const roles = Object.keys(definition.inputs ?? {});
    if (Object.keys(plan.inputQueries).some(role => !roles.includes(role))) throw new Error('Input query has an undeclared role.');
    for (const fields of Object.values(plan.authoredProperties)) {
      for (const [key, value] of Object.entries(fields)) {
        const declaration = Object.hasOwn(definition.exposedProperties ?? {}, key) && definition.exposedProperties[key];
        if (!declaration || !validPropertyValue(value, declaration)) throw new Error('Invalid authored result property ' + key + '.');
      }
    }
    if (roles.some(role => !Object.hasOwn(plan.inputs, role)) || Object.keys(plan.inputs).some(role => !roles.includes(role))) {
      plan.blocked = true;
      throw new Error('Connections must match the declared input roles: ' + (roles.join(', ') || 'none') + '.');
    }
    const unknown = Object.keys(plan.parameters).filter(key => !Object.hasOwn(definition.parameters ?? {}, key));
    if (unknown.length) throw new Error('Undeclared parameters: ' + unknown.join(', ') + '.');
    for (const [key, declaration] of Object.entries(definition.parameters ?? {})) {
      if (!Object.hasOwn(plan.parameters, key) && Object.hasOwn(declaration, 'default')) {
        Object.defineProperty(plan.parameters, key, { value: declaration.default, enumerable: true });
      } else if (Object.hasOwn(plan.parameters, key) && !validPropertyValue(plan.parameters[key], declaration)) {
        throw new Error('Invalid parameter ' + key + '.');
      }
    }
  } catch (error) {
    plan.error = error.message;
  }
  return plan;
}
