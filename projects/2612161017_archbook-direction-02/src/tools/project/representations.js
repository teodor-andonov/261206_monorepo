import { objectReferenceKey, queryObjects } from '../../core/object-query.js';
import { validateCollectionQuery } from '../../core/collection-query.js';
import { resolveScene, validateScene } from '../../core/scene-representation.js';
import { defaultCamera } from './views.js';

export const validRepresentationId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(id);
const named = item => typeof item?.name === 'string' && Boolean(item.name.trim());
const map = value => value && typeof value === 'object' && !Array.isArray(value);
const vector = value => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

export function validateCamera(camera) {
  if (!['perspective', 'orthographic'].includes(camera?.projection) ||
      !vector(camera.position) || !vector(camera.target) || !vector(camera.up) ||
      camera.position.every((value, i) => value === camera.target[i]) || camera.up.every(value => value === 0) ||
      !Number.isFinite(camera.fov) || camera.fov <= 0 || camera.fov >= 180 ||
      !Number.isFinite(camera.verticalSize) || camera.verticalSize <= 0) {
    throw new Error('Supply a valid camera position, target, up direction, field of view and orthographic extent.');
  }
  return camera;
}

function validateView(view) {
  if (Object.keys(view).some(key => !['name', 'camera'].includes(key))) throw new Error('A View contains only a name and camera.');
  validateCamera(view.camera);
}

function validatePresentation(scene) {
  if (Object.keys(scene).some(key => !['name', 'include', 'defaults', 'environment', 'lenses'].includes(key))) {
    throw new Error('A Scene contains a name, inclusion, graphical defaults, environment and Lenses.');
  }
  if (scene.environment !== undefined && (!map(scene.environment) || Object.entries(scene.environment).some(([key, value]) =>
    !['ambientIntensity', 'sunIntensity'].includes(key) || !Number.isFinite(value) || value < 0))) {
    throw new Error('Scene lighting requires nonnegative intensity values.');
  }
  if (!Array.isArray(scene.lenses ?? [])) throw new Error('Scene lenses must be an ordered array.');
  const lenses = scene.lenses ?? [];
  if (lenses.some(lens => !named(lens) || (lens.enabled !== undefined && typeof lens.enabled !== 'boolean'))) {
    throw new Error('Supply a name and valid enabled state for each Lens.');
  }
  for (const query of [scene.include, ...lenses.map(lens => lens.query)]) {
    if (query?.filter !== undefined) validateCollectionQuery({ filter: query.filter });
  }
  validateScene({ rules: [
    { set: scene.defaults ?? {} },
    { query: scene.include ?? {}, set: {} },
    ...lenses,
  ] });
}

export function validateRepresentations(project) {
  for (const [key, defaultKey, validate] of [
    ['views', 'defaultView', validateView], ['scenes', 'defaultScene', validatePresentation],
  ]) {
    const items = project[key] === undefined ? {} : project[key];
    if (!map(items)) throw new Error(key + ' must map project IDs to definitions.');
    for (const [id, item] of Object.entries(items)) {
      if (!validRepresentationId(id) || !named(item)) throw new Error('Invalid ' + key + ' entry ' + id + '.');
      validate(item);
    }
    if (project[defaultKey] !== undefined && !Object.hasOwn(items, project[defaultKey])) {
      throw new Error(defaultKey + ' must name a saved project definition.');
    }
  }
  return project;
}

export function withRepresentationDefaults(project) {
  const views = Object.keys(project.views ?? {}).length ? project.views : {
    default: { name: 'Default view', camera: {
      ...defaultCamera, fov: 38, up: project.upAxis === 'Y' ? [0, 1, 0] : [0, 0, 1],
    } },
  };
  const legacy = project.objectViews?.[project.defaultObjectView];
  const scenes = Object.keys(project.scenes ?? {}).length ? project.scenes : {
    default: { name: 'Default scene', lenses: [], ...(legacy && { include: { filter: [
      { path: ['modelId'], operator: 'in', value: legacy.components.map(id => 'component:' + id) },
      ...(legacy.query?.filter ?? []),
    ] } }) },
  };
  return { ...project, views, scenes, defaultView: project.defaultView ?? Object.keys(views)[0],
    defaultScene: project.defaultScene ?? Object.keys(scenes)[0] };
}

export function resolveRepresentation(records, scene = {}) {
  if (!scene.lenses && !scene.include && !scene.defaults && !scene.environment) return resolveScene(records, scene);
  const included = scene.include ? new Set(queryObjects(records, scene.include, objectReferenceKey(records)).records) : null;
  const result = resolveScene(records, { rules: scene.lenses ?? [] }, { defaults: scene.defaults, included });
  return { ...result, environment: scene.environment };
}

export function projectRepresentation(project, viewId, sceneId) {
  const view = Object.hasOwn(project.views ?? {}, viewId) && project.views[viewId];
  const scene = Object.hasOwn(project.scenes ?? {}, sceneId) && project.scenes[sceneId];
  if (!view) throw new Error('Missing project View “' + viewId + '”.');
  if (!scene) throw new Error('Missing project Scene “' + sceneId + '”.');
  if (!named(view) || !named(scene)) throw new Error('Referenced Views and Scenes require names.');
  validateView(view);
  validatePresentation(scene);
  return { view, scene };
}

export function representationLegend(result, visible) {
  const lenses = result.lenses.map(({ name, legend }) => ({ name, legend: legend.flatMap(entry => {
    const count = visible ? entry.records.filter(visible).length : entry.count;
    return count ? [{ ...entry, count }] : [];
  }) })).filter(lens => lens.legend.length);
  const entries = lenses.flatMap(({ name, legend }) => legend.map(({ label, color, count }) =>
    [(lenses.length > 1 ? name + ' · ' : '') + label + ' (' + count + ')', color]));
  return entries.length ? { entries } : undefined;
}
