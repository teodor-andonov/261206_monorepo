import { projectPath, readJSON, type ProjectReader } from '../files.ts';

export const objectTypes = Object.freeze(['Model', 'Compute', 'View', 'Canvas'] as const);
export type ObjectType = typeof objectTypes[number];
export const projectUnits = Object.freeze(['mm', 'cm', 'm', 'in', 'ft'] as const);
export const projectUpAxes = Object.freeze(['Y', 'Z'] as const);
type Units = typeof projectUnits[number];
type Axis = typeof projectUpAxes[number];
type Vector = [number, number, number];
export type ProjectGroup = { id: string; name: string; children?: ProjectGroup[] };
type Camera = {
  projection?: 'orthographic' | 'perspective';
  target?: Vector;
  direction?: Vector;
  up?: Vector;
  scale?: number;
  distance?: number;
  fov?: number;
  clip?: [number, number];
};
export interface View {
  models: string[];
  camera?: Camera;
  properties?: Record<string, { visibility?: string; material?: string }>;
  rendering?: { background?: string; defaultColor?: string; defaultOpacity?: number; faces?: boolean; edges?: boolean };
}
type BaseObject = { id: string; name: string; groupId?: string };
export type ProjectObject = BaseObject & (
  { type: 'Model' | 'Canvas'; stack: string[] } |
  { type: 'Compute'; source: string; config: Record<string, unknown>; enabled?: boolean; paused?: boolean } |
  { type: 'View'; view: View }
);
export interface Project {
  schemaVersion: 1;
  id: string;
  name: string;
  units: Units;
  upAxis: Axis;
  objects: ProjectObject[];
  groups?: Partial<Record<ObjectType, ProjectGroup[] | null>>;
}

function isObjectType(value: unknown): value is ObjectType {
  return objectTypes.some(type => type === value);
}

export const manifestPath = 'src/project.json';
export const isComputeSource = (path: string) => /\.(?:js|ts)$/.test(path) && !path.endsWith('.d.ts');
export const isRecord = (value: unknown): value is Record<string, unknown> => value != null && Object.getPrototypeOf(value) === Object.prototype;
export const isId = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
export const hasStack = (type: unknown): type is 'Model' | 'Canvas' => type === 'Model' || type === 'Canvas';

export function sourcePath(path: unknown) {
  if (typeof path !== 'string' || !path.startsWith('src/') || path === manifestPath ||
      projectPath(path).some(part => /[*?"<>|\x00-\x1f]|[. ]$/.test(part) ||
        /^(?:con|aux|nul|prn|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
    throw new Error('Invalid source path: ' + String(path));
  }
  return path;
}

export function blankProject(name = 'Untitled project'): Project {
  return { schemaVersion: 1, id: crypto.randomUUID(), name, units: 'mm', upAxis: 'Z', objects: [] };
}

export function validateProject(project: unknown) {
  assertProject(project);
  return new Map(project.objects.map(object => [object.id, object]));
}

function assertProject(project: unknown): asserts project is Project {
  if (!isRecord(project) || project.schemaVersion !== 1 || !isId(project.id) || !isId(project.name) ||
      !projectUnits.some(unit => unit === project.units) || !projectUpAxes.some(axis => axis === project.upAxis) ||
      !Array.isArray(project.objects)) {
    throw new Error('Invalid Object project manifest. Set schemaVersion, id, name, units, upAxis and objects.');
  }
  const groups = validateGroups(project.groups);
  const byId = new Map<string, Record<string, unknown>>();
  const objects: unknown[] = project.objects;
  for (const object of objects) {
    if (!isRecord(object) || !isId(object.id) || byId.has(object.id) ||
        !isObjectType(object.type) || !isId(object.name)) {
      throw new Error('Invalid or duplicate Object: ' + String(isRecord(object) ? object.id : undefined));
    }
    if (object.groupId !== undefined && (!isId(object.groupId) || !groups.get(object.type)?.has(object.groupId))) {
      throw new Error('Unknown group for ' + object.name + ': ' + object.groupId);
    }
    if (Object.hasOwn(object, 'initial')) throw new Error('Objects cannot declare initial contents.');
    byId.set(object.id, object);
  }
  for (const object of byId.values()) {
    if (hasStack(object.type)) {
      if (!Array.isArray(object.stack) || new Set(object.stack).size !== object.stack.length ||
          object.stack.some(id => byId.get(id)?.type !== 'Compute')) {
        throw new Error('Invalid compute stack: ' + object.name);
      }
      continue;
    }
    if (Object.hasOwn(object, 'stack')) throw new Error(object.type + ' Objects cannot have compute stacks.');
    if (object.type === 'Compute') {
      if (!isComputeSource(sourcePath(object.source)) || !isRecord(object.config) ||
          ['enabled', 'paused'].some(key => Object.hasOwn(object, key) && typeof object[key] !== 'boolean')) {
        throw new Error('Invalid Compute source or configuration: ' + object.name);
      }
    } else {
      validateView(object.view);
    }
  }
}

function validateGroups(groups: unknown = {}) {
  if (!isRecord(groups) || Object.keys(groups).some(type => !isObjectType(type))) {
    throw new Error('Groups must be organised by Object type.');
  }
  function collect(tree: unknown, ids: Set<string>) {
    if (!Array.isArray(tree)) throw new Error('An Object group branch must be an array.');
    for (const node of tree) {
      if (!isRecord(node) || !isId(node.id) || !isId(node.name) || ids.has(node.id)) {
        throw new Error('Invalid or duplicate Object group: ' + String(isRecord(node) ? node.id : undefined));
      }
      ids.add(node.id);
      if (Object.hasOwn(node, 'children')) collect(node.children, ids);
    }
  }
  return new Map(objectTypes.map(type => {
    const ids = new Set<string>();
    collect(groups[type] ?? [], ids);
    return [type, ids];
  }));
}

export function addObject(project: Project, type: ObjectType, name: string, source?: string) {
  const base = { id: crypto.randomUUID(), name };
  let object: ProjectObject;
  if (type === 'Compute') object = { ...base, type, source: sourcePath(source), config: {}, enabled: true };
  else if (type === 'View') object = { ...base, type, view: { models: [] } };
  else object = { ...base, type, stack: [] };
  validateProject({ ...project, objects: [...project.objects, object] });
  project.objects.push(object);
  return object;
}

export function removeObject(project: Project, id: string) {
  project.objects = project.objects.filter(object => object.id !== id);
  for (const object of project.objects) {
    if ('stack' in object) object.stack = object.stack.filter(computeId => computeId !== id);
  }
}

export function requireProject(value: unknown): Project {
  assertProject(value);
  return value;
}

export async function readObjectProject(files: ProjectReader) {
  return requireProject(await readJSON(files, manifestPath));
}

export function validateView(view: unknown) {
  if (!isRecord(view) || !Array.isArray(view.models) || view.models.some(id => !isId(id)) ||
      new Set(view.models).size !== view.models.length) throw new Error('A View requires unique Model IDs.');
  const { camera = {}, properties = {}, rendering = {} } = view;
  const vector = (value: unknown): value is Vector => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
  const axis = (value: unknown) => vector(value) && Math.hypot(...value) > 0;
  const positive = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
  if (!isRecord(camera) || (camera.projection !== undefined && camera.projection !== 'orthographic' && camera.projection !== 'perspective') ||
      (camera.target !== undefined && !vector(camera.target)) ||
      ['direction', 'up'].some(key => camera[key] !== undefined && !axis(camera[key])) ||
      ['scale', 'distance'].some(key => camera[key] !== undefined && !positive(camera[key])) ||
      (camera.fov !== undefined && (!positive(camera.fov) || camera.fov >= 180)) ||
      (camera.clip !== undefined && (!Array.isArray(camera.clip) || camera.clip.length !== 2 ||
        !camera.clip.every(Number.isFinite) || camera.clip[0] < 0 || camera.clip[0] >= camera.clip[1]))) {
    throw new Error('Invalid View camera.');
  }
  if (!isRecord(properties) || Object.entries(properties).some(([id, settings]) =>
    !isId(id) || !isRecord(settings) ||
    Object.entries(settings).some(([key, value]) => !['visibility', 'material'].includes(key) || !isId(value)))) {
    throw new Error('Invalid View property selections.');
  }
  if (!isRecord(rendering) || Object.entries(rendering).some(([key, value]) =>
    key === 'background' || key === 'defaultColor' ? typeof value !== 'string' || !/^#[\da-f]{6}$/i.test(value) :
    key === 'defaultOpacity' ? typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1 :
    !['faces', 'edges'].includes(key) || typeof value !== 'boolean')) {
    throw new Error('Invalid View rendering settings.');
  }
}
