import { addObject, isId, isRecord, validateProject, type Project, type ProjectObject } from './project.ts';
import { isSourcePath, validReference } from './dataset.ts';
import { isTableColumns, validTableCell, type TableColumn } from './table-controls.ts';

type Config = Record<string, unknown>;
type Compute = Extract<ProjectObject, { type: 'Compute' }>;
type Stacked = Extract<ProjectObject, { stack: string[] }>;
type Role = 'read' | 'write';
type Participation = { object: Stacked; role: Role | 'unresolved'; previous?: string };
type Files = ReadonlyMap<string, unknown> | ReadonlySet<string>;
type Modules = ReadonlyMap<string, unknown>;
type Prior = ReadonlyMap<string, { roles?: ReadonlyMap<string, Participation['role']> }>;
type Parameter = Record<string, unknown> & {
  key: string;
  type: string;
  label?: string;
  required?: boolean;
  collection?: 'list' | 'map';
  objectType?: string;
  intent?: Role;
  options?: unknown[];
  suffix?: string;
  columns?: TableColumn[];
};
type Module = { run: (context: unknown) => unknown; controls?: unknown; actions?: unknown; feedback?: unknown };
type Stage = {
  object: Compute;
  module?: Module;
  participants: Map<string, Participation>;
  before: Set<string>;
  roles: Map<string, Role>;
  definitions?: Parameter[];
  config: Config;
  issue?: string;
  errors: string[];
  unset: string[];
};

function isModule(value: unknown): value is Module {
  return typeof value === 'object' && value !== null && 'run' in value && typeof value.run === 'function';
}

function isCompute(object: ProjectObject): object is Compute {
  return object.type === 'Compute';
}

const has = Object.hasOwn;
const present = (value: unknown) => value !== undefined && value !== null && value !== '';

function referenceSlots(definition: Parameter, value: unknown): Iterable<readonly [string | number | null, unknown]> | null {
  if (!present(value)) return [];
  switch (definition.collection) {
    case 'list':
      return Array.isArray(value) ? value.entries() : null;
    case 'map':
      return isRecord(value) ? Object.entries(value) : null;
    default:
      return [[null, value]];
  }
}

export function effectiveConfig(config: Config, definitions: readonly Parameter[]) {
  return {
    ...Object.fromEntries(definitions.filter(def => has(def, 'default')).map(def => [def.key, def.default])),
    ...config,
  };
}

function validateValue(def: Parameter, value: unknown, objects: ReadonlyMap<string, ProjectObject>, files?: Files) {
  const label = def.label ?? def.key;
  if (!present(value)) return def.required ? 'Set ' + label + '.' : '';
  const values = def.type === 'object' ? referenceSlots(def, value) : null;
  if (def.type === 'object') {
    if (!values) return label + ' requires a reference ' + def.collection + '.';
    let count = 0;
    for (const [, id] of values) {
      if (!present(id)) continue;
      const target = isId(id) ? objects.get(id) : undefined;
      if (!target) return label + ' refers to missing object ' + String(id) + '.';
      if (def.objectType && target.type !== def.objectType) return label + ' requires a ' + def.objectType + ' Object.';
      count++;
    }
    return def.required && !count ? 'Set ' + label + '.' : '';
  }
  const valid = {
    number: () => typeof value === 'number' && Number.isFinite(value),
    boolean: () => typeof value === 'boolean',
    text: () => typeof value === 'string',
    options: () => def.options?.some(option => (isRecord(option) ? option.value : option) === value),
    file: () => isSourcePath(value) && (!def.suffix || value.endsWith(def.suffix)) && (!files || files.has(value)),
    element: () => validReference(value, 'element'),
    table: () => Array.isArray(value) && value.every(row => isRecord(row) &&
      (def.columns === undefined || def.columns.every(column => validTableCell(column, row[column.key])))),
    selection: () => Array.isArray(value) && value.every(reference => validReference(reference, 'element')),
  };
  return Object.entries(valid).find(([type]) => type === def.type)?.[1]() ? '' : 'Invalid ' + label + '.';
}

export function validateComputeInterface(module: Pick<Module, 'controls' | 'actions' | 'feedback'>) {
  const parameters: Parameter[] = [];
  const seen = new Set();
  function visit(controls: unknown) {
    if (!Array.isArray(controls)) throw new Error('Compute controls must be an array.');
    const definitions: unknown[] = controls;
    for (const def of definitions) {
      if (isRecord(def) && def.type === 'group') {
        visit(def.controls);
        continue;
      }
      if (!isRecord(def) || !isId(def.key) || seen.has(def.key) ||
          !['object', 'number', 'boolean', 'text', 'options', 'file', 'element', 'table',
            'selection', 'action', 'feedback'].some(type => type === def.type) ||
          (def.collection !== undefined && (def.type !== 'object' || def.collection !== 'list' && def.collection !== 'map')) ||
          (def.intent !== undefined && (def.type !== 'object' || (def.intent !== 'read' && def.intent !== 'write') ||
            (def.objectType !== 'Model' && def.objectType !== 'Canvas'))) ||
          (def.type === 'options' && !Array.isArray(def.options)) ||
          (def.type === 'table' && def.columns !== undefined && !isTableColumns(def.columns))) {
        throw new Error('Invalid compute control declaration: ' + String(isRecord(def) ? def.key : undefined));
      }
      seen.add(def.key);
      if (def.type === 'action' || def.type === 'feedback') {
        const handlers = def.type === 'action' ? module.actions : module.feedback;
        if (!isRecord(handlers) || !has(handlers, def.key) || typeof handlers[def.key] !== 'function') {
          throw new Error('Missing ' + def.type + ' handler: ' + def.key);
        }
      } else {
        if (typeof def.type !== 'string') throw new Error('Invalid compute control type.');
        parameters.push({
          ...def,
          key: def.key,
          type: def.type,
          label: typeof def.label === 'string' ? def.label : undefined,
          required: Boolean(def.required),
          collection: def.collection === 'map' || def.collection === 'list' ? def.collection : undefined,
          intent: def.intent === 'read' || def.intent === 'write' ? def.intent : undefined,
          objectType: typeof def.objectType === 'string' ? def.objectType : undefined,
          suffix: typeof def.suffix === 'string' ? def.suffix : undefined,
          options: Array.isArray(def.options) ? def.options : undefined,
          columns: isTableColumns(def.columns) ? def.columns : undefined,
        });
      }
    }
  }
  visit(module.controls ?? []);
  return parameters;
}

function computeBindings(compute: Compute, module: Module, objects: ReadonlyMap<string, ProjectObject>, files?: Files) {
  const definitions = validateComputeInterface(module);
  const config = effectiveConfig(compute.config, definitions);
  const roles = new Map<string, Role>();
  const errors: string[] = [];
  const unset: string[] = [];
  for (const def of definitions) {
    const value = config[def.key];
    const issue = validateValue(def, value, objects, files);
    if (issue) (issue.startsWith('Set ') ? unset : errors).push(issue);
    if (!def.intent) continue;
    for (const [, id] of referenceSlots(def, value) ?? []) {
      if (!isId(id) || objects.get(id)?.type !== def.objectType) continue;
      if (roles.get(id) !== 'write') roles.set(id, def.intent);
    }
  }
  return { definitions, config, roles, errors, unset };
}

function orderStages(stages: ReadonlyMap<string, Stage>) {
  const ordered: Stage[] = [];
  const visiting = new Set<string>();
  const seen = new Set();
  function visit(id: string) {
    const stage = getStage(stages, id);
    if (visiting.has(id)) throw new Error('Contradictory compute stack order: ' +
      [...visiting, id].map(key => getStage(stages, key).object.name).join(' → '));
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

function getStage(stages: ReadonlyMap<string, Stage>, id: string): Stage {
  const stage = stages.get(id);
  if (!stage) throw new Error('Missing Compute · ' + id);
  return stage;
}

export function reconcileProject(project: Project, modules: Modules, files?: Files,
  sourceErrors: ReadonlyMap<string, unknown> = new Map(), prior: Prior = new Map()) {
  const objects = validateProject(project);
  const stages = new Map<string, Stage>();
  for (const object of objects.values()) {
    if (object.type !== 'Compute') continue;
    const module = modules.get(object.id);
    const stage: Stage = { object, config: {}, errors: [], unset: [], participants: new Map(), before: new Set(), roles: new Map() };
    try {
      if (sourceErrors.has(object.id)) throw sourceErrors.get(object.id);
      if (!isModule(module)) throw new Error('Missing run() in ' + object.source);
      stage.module = module;
      Object.assign(stage, computeBindings(object, module, objects, files));
    } catch (error) { stage.issue = error instanceof Error ? error.message : String(error); }
    stages.set(object.id, stage);
  }
  const stacks = new Map<string, string[]>();
  for (const object of objects.values()) {
    if (!('stack' in object)) continue;
    const ids: string[] = [];
    const append = (id: string, role: Participation['role']) => {
      const stage = getStage(stages, id);
      const previous = ids.at(-1);
      if (previous) stage.before.add(previous);
      stage.participants.set(object.id, { object, role, previous });
      ids.push(id);
    };
    for (const id of object.stack) {
      const stage = getStage(stages, id);
      const role = stage.roles.get(object.id);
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

export function applyStacks(project: Project, { stacks }: { stacks: ReadonlyMap<string, string[]> }) {
  for (const object of project.objects) {
    const stack = stacks.get(object.id);
    if (stack && 'stack' in object) object.stack = stack;
  }
}

export function editConfig(project: Project, modules: Modules, files: Files | undefined, computeId: string, config: Config) {
  const candidate = structuredClone(project);
  const compute = candidate.objects.filter(isCompute).find(object => object.id === computeId);
  const previous = project.objects.filter(isCompute).find(object => object.id === computeId);
  const module = modules.get(computeId);
  if (!compute || !previous || !isModule(module)) throw new Error('Load the compute source before editing parameters.');
  compute.config = structuredClone(config);
  const relationships = reconcileProject(candidate, modules, files);
  const stage = getStage(relationships.stages, computeId);
  if (stage.issue) throw new Error(stage.issue);
  const old = computeBindings(previous, module, validateProject(project), files);
  const introduced = stage.errors.find(issue => !old.errors.includes(issue));
  if (introduced) throw new Error(introduced);
  applyStacks(candidate, relationships);
  return candidate;
}

export function bindObject(project: Project, modules: Modules, files: Files | undefined, computeId: string, objectId: string) {
  const current = reconcileProject(project, modules, files);
  const stage = current.stages.get(computeId);
  const target = project.objects.find(object => object.id === objectId);
  if (!target || !('stack' in target) || !stage) throw new Error('Choose an existing object and compute.');
  if (stage.roles.has(objectId)) return project;
  const config = { ...stage.object.config };
  for (const def of stage.definitions ?? []) {
    if (def.objectType !== target.type || !def.intent) continue;
    const value = stage.config[def.key];
    if (def.collection === 'list' && (!present(value) || Array.isArray(value))) {
      config[def.key] = [...(Array.isArray(value) ? value : []), objectId];
    } else if (def.collection === 'map' && (!present(value) || isRecord(value))) {
      const entries = isRecord(value) ? value : {};
      let key = objectId;
      for (let suffix = 2; has(entries, key); suffix++) key = objectId + '-' + suffix;
      config[def.key] = { ...entries, [key]: objectId };
    } else if (!def.collection && !present(value)) {
      config[def.key] = objectId;
    } else continue;
    return editConfig(project, modules, files, computeId, config);
  }
  return null;
}

export function createCompute(project: Project, modules: Modules, files: Files | undefined,
  { name, source, module, target }: { name: string; source: string; module: unknown; target?: string }) {
  if (!isModule(module)) throw new Error('Missing run() in ' + source);
  const candidate = structuredClone(project);
  const compute = addObject(candidate, 'Compute', name, source);
  const definitions = new Map(modules).set(compute.id, module);
  const configured = editConfig(candidate, definitions, files, compute.id, {});
  return { project: target ? bindObject(configured, definitions, files, compute.id, target) ?? configured : configured,
    computeId: compute.id, definitions };
}

export function removeParticipation(project: Project, modules: Modules, files: Files | undefined, computeId: string, objectId: string) {
  const stage = reconcileProject(project, modules, files).stages.get(computeId);
  if (!stage?.definitions) throw new Error('Load the compute source before removing its bindings.');
  const config = { ...stage.object.config };
  for (const def of stage.definitions.filter(def => def.intent)) {
    const value = stage.config[def.key];
    const slots = [...(referenceSlots(def, value) ?? [])];
    if (!slots.some(([, id]) => id === objectId)) continue;
    if (def.collection === 'list' && Array.isArray(value)) config[def.key] = value.filter(id => id !== objectId);
    else if (def.collection === 'map') {
      config[def.key] = Object.fromEntries(slots.filter(([, id]) => id !== objectId));
    } else if (value === objectId) config[def.key] = null;
  }
  return editConfig(project, modules, files, computeId, config);
}

export function reorderParticipation(project: Project, modules: Modules, files: Files | undefined, targetId: string, index: number, offset: number) {
  const candidate = structuredClone(project);
  const target = candidate.objects.find(object => object.id === targetId);
  const stack = target && 'stack' in target ? target.stack : undefined;
  if (!stack?.[index] || !stack[index + offset]) return project;
  [stack[index], stack[index + offset]] = [stack[index + offset], stack[index]];
  applyStacks(candidate, reconcileProject(candidate, modules, files));
  return candidate;
}
