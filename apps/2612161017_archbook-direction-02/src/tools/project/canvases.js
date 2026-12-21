import { validateScene } from '../../core/scene-representation.js';
import { fileRef, namedRef, objectRef, parseReference, referenceId, validateReferences, visitReferences } from '../../core/references.js';
import { joinPath, writeJSON } from './files.js';
import { inputModels, normalizePackage, packageSettings } from './package-settings.js';
import { defaultCamera } from './views.js';
import { validRepresentationId } from './representations.js';

const nonempty = (value) => typeof value === 'string' && Boolean(value.trim());
const positive = (value) => Number.isFinite(value) && value > 0;
const point = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
const named = (value) => nonempty(value?.id) && nonempty(value?.name);

function validateItems(items, kind) {
  if (!Array.isArray(items) || !items.every(named) || new Set(items.map(({ id }) => id)).size !== items.length) {
    throw new Error('Canvas ' + kind + ' require distinct IDs and nonempty names.');
  }
}

const validRect = (rect) => Number.isFinite(rect?.x) && Number.isFinite(rect?.y) &&
  positive(rect.width) && positive(rect.height);

export const canvasElementTypes = ['text', 'image', 'rectangle', 'ellipse', 'line', 'path', 'svg', 'group'];

export function* elementTree(elements) {
  for (const item of elements ?? []) {
    yield item;
    if (item.type === 'group') yield* elementTree(item.children);
  }
}

// IDs are unique within each authored or generated element collection.
// Group children use local millimetre coordinates; parent bounds clip them.
export function findCanvasElement(elements, id) {
  for (const element of elements ?? []) {
    if (element.id === id) return element;
    if (element.type === 'group') {
      const found = findCanvasElement(element.children, id);
      if (found) return found;
    }
  }
}
export function replaceCanvasElement(elements, id, next) {
  return elements.map(element => element.id === id ? next : element.type === 'group'
    ? { ...element, children: replaceCanvasElement(element.children, id, next) } : element);
}
export function canvasElementContains(element, id) {
  return element.id === id || (element.type === 'group' && Boolean(findCanvasElement(element.children, id)));
}


// A View defaults to all Project Models plus its own Canvas computation.
// An explicit list is an exact scope, including an empty list.
export function canvasViewModelIds(canvas, view, project) {
  return [...new Set(Array.isArray(view.models) ? view.models.map(ref => typeof ref === 'string' ? ref :
    referenceId(ref, 'model') ?? 'canvas:' + referenceId(ref, 'canvas'))
    : [...project.models.map(({ descriptor }) => descriptor.id), 'canvas:' + canvas.id])];
}

export function canvasModelIds(canvas, project) {
  return [...new Set(canvas.views.flatMap(view => canvasViewModelIds(canvas, view, project)))]
    .filter(id => id !== 'canvas:' + canvas.id);
}

export function canvasDependencyIds(canvas, project) {
  return [...new Set([...canvasModelIds(canvas, project), ...Object.values(inputModels(canvas.computation))])];
}

export const viewSceneId = view => referenceId(view.scene, 'scene') ?? view.sceneId;
export const imagePath = element => {
  const ref = parseReference(element.file);
  return ref?.kind === 'file' && ref.scope === '/' ? ref.path : undefined;
};

export function viewRect(canvas, view) {
  return view.rect ?? { x: 0, y: 0, ...(canvas.bounds ?? { width: 297, height: 210 }) };
}

export function viewScale(canvas, view) {
  return view.camera.verticalSize / viewRect(canvas, view).height;
}

export function placeView(canvas, view, rect) {
  const camera = view.camera.projection === 'orthographic'
    ? { ...view.camera, verticalSize: rect.height * viewScale(canvas, view) }
    : view.camera;
  return { ...view, rect, camera };
}

function validAnnotation(annotation) {
  const ref = annotation?.object;
  return (annotation?.text === undefined || typeof annotation.text === 'string') &&
    (annotation?.color === undefined || nonempty(annotation.color)) &&
    (['point', 'label'].includes(annotation?.type)
      ? (ref === undefined ? point(annotation.at) : parseReference(ref)?.kind === 'object' &&
        (annotation.at === undefined || point(annotation.at)))
      : ['line', 'arrow'].includes(annotation?.type) && point(annotation.from) && point(annotation.to));
}

export function validateCanvasComputation(computation) {
  if (!computation || typeof computation !== 'object' || Array.isArray(computation)) {
    throw new Error('Expected one Canvas computation definition.');
  }
  const normalized = normalizePackage(computation);
  const { entry, parameters, engine } = packageSettings(normalized);
  if (!entry?.endsWith('.js')) throw new Error('Canvas computation requires a package-relative .js entry.');
  if (parameters !== undefined && !(typeof parameters === 'string' ||
    parameters && typeof parameters === 'object' && !Array.isArray(parameters))) {
    throw new Error('Canvas parameters require an object or package-relative file.');
  }
  if (engine !== undefined && !['smlib', 'replicad'].includes(engine)) {
    throw new Error('Choose SMLib or Replicad if the Canvas needs a CAD engine.');
  }
  return normalized;
}

function normalizeElement(element) {
  if (element?.type === 'image' && Object.hasOwn(element, 'path')) {
    const { path, ...data } = element;
    return { ...data, file: data.file ?? (typeof path === 'string' ? fileRef(path, '/') : path) };
  }
  if (element?.type === 'group' && Array.isArray(element.children)) return { ...element, children: element.children.map(normalizeElement) };
  return element;
}

export function validateCanvasElements(elements, occupied = new Set()) {
  validateItems(elements, 'elements');
  const normalized = elements.map(normalizeElement);
  for (const element of normalized) {
    const { id, type, text, size, color, zIndex } = element;
    if (occupied.has(id) || !canvasElementTypes.includes(type) || !validRect(element) ||
        (type === 'text' && (typeof text !== 'string' || !positive(size))) ||
        (color !== undefined && !nonempty(color)) || (zIndex !== undefined && !Number.isInteger(zIndex)) ||
        (type === 'path' && !nonempty(element.d)) || (type === 'svg' && !nonempty(element.svg))) {
      throw new Error('Invalid or duplicate Canvas element ' + element.name + '.');
    }
    occupied.add(id);
    if (type === 'image' && !imagePath(element)) {
      throw new Error('Choose a project image for ' + element.name + '.');
    }
    if (type === 'group') validateCanvasElements(element.children, occupied);
  }
  validateReferences(normalized);
  return normalized;
}

// Legacy worker graphics were SVG-only and had no type.
export function validateCanvasGraphics(graphics) {
  if (!Array.isArray(graphics)) throw new Error('Expected Canvas graphics array.');
  return validateCanvasElements(graphics.map(graphic => ({ ...graphic, type: graphic.type ?? 'svg' })));
}

export function validateCanvas(canvas) {
  if (canvas?.schemaVersion !== 1 || !named(canvas)) {
    throw new Error('Expected a Canvas with schemaVersion 1, an ID and a name.');
  }
  if (canvas.bounds != null && !(positive(canvas.bounds.width) && positive(canvas.bounds.height))) {
    throw new Error('Canvas bounds require positive width and height in millimetres.');
  }
  if (canvas.background !== undefined && !nonempty(canvas.background)) throw new Error('Invalid Canvas background.');
  const computation = canvas.computation === undefined ? undefined : validateCanvasComputation(canvas.computation);
  validateItems(canvas.views, 'Views');
  validateItems(canvas.scenes, 'Scenes');
  const scenes = canvas.scenes.map(validateScene);
  const elements = canvas.elements === undefined ? undefined :
    validateCanvasElements(canvas.elements, new Set([...canvas.views, ...canvas.scenes].map(({ id }) => id)));
  const views = canvas.views.map(({ sceneId, models, annotations, ...view }) => ({
    ...view,
    ...(view.representation ? {} : { scene: view.scene ?? (nonempty(sceneId) ? namedRef('scene', sceneId) : undefined) }),
    ...(models !== undefined && models !== 'all' && { models: Array.isArray(models) ? models.map(ref =>
      typeof ref === 'string' ? (ref === 'canvas:' + canvas.id ? namedRef('canvas', canvas.id) : namedRef('model', ref)) : ref) : models }),
    ...(annotations !== undefined && (!Array.isArray(annotations) || annotations.length > 0) && {
      annotations: Array.isArray(annotations) ? annotations.map(annotation => {
        const ref = annotation?.object;
        return nonempty(ref?.modelId) && nonempty(ref?.id) ? { ...annotation, object: objectRef(ref.modelId, ref.id) } : annotation;
      }) : annotations,
    }),
  }));
  for (const { name, scene, camera, rect, annotations, models, zIndex, annotationUnits,
    representation, paperScale, legend } of views) {
    if ((models !== undefined && !(Array.isArray(models) && models.every(ref =>
      referenceId(ref, 'model') || referenceId(ref, 'canvas') === canvas.id))) ||
        (zIndex !== undefined && !Number.isInteger(zIndex)) ||
        (annotationUnits !== undefined && annotationUnits !== 'viewport')) throw new Error('Invalid settings for View ' + name + '.');
    if (rect !== undefined && !validRect(rect)) throw new Error('Invalid placement for View ' + name + '.');
    if (annotations !== undefined && !(Array.isArray(annotations) && annotations.every(validAnnotation))) {
      throw new Error('Invalid annotations for View ' + name + '.');
    }
    if (representation !== undefined) {
      if (!representation || !validRepresentationId(representation.viewId) || !validRepresentationId(representation.sceneId) ||
          scene !== undefined || camera !== undefined || !rect || (paperScale !== undefined && !positive(paperScale)) ||
          (legend !== undefined && typeof legend !== 'boolean')) {
        throw new Error(name + ' requires independent project View and Scene IDs and a valid paper rectangle.');
      }
      continue;
    }
    if (!canvas.scenes.some(({ id }) => id === referenceId(scene, 'scene'))) {
      throw new Error('View ' + name + ' references a missing Canvas Scene: ' + scene?.$ref);
    }
    if (!['perspective', 'orthographic'].includes(camera?.projection) ||
        !point(camera.position) || !point(camera.target) || !positive(camera.verticalSize) ||
        (camera.fov !== undefined && !(positive(camera.fov) && camera.fov < 180)) ||
        camera.position.every((coordinate, i) => coordinate === camera.target[i]) ||
        (camera.up !== undefined && (!point(camera.up) || !camera.up.some(Boolean)))) {
      throw new Error('Invalid camera for View ' + name + '.');
    }
  }
  const normalized = { ...canvas, views, scenes, ...(elements && { elements }), ...(computation && { computation }) };
  validateReferences(normalized);
  return normalized;
}

export function addCanvasScene(canvas) {
  const scene = { id: crypto.randomUUID(), name: 'Scene ' + (canvas.scenes.length + 1), rules: [] };
  return { ...canvas, scenes: [...canvas.scenes, scene] };
}

export function addCanvasView(canvas) {
  if (!canvas.scenes.length) canvas = addCanvasScene(canvas);
  const index = canvas.views.length;
  const view = {
    id: crypto.randomUUID(), name: 'View ' + (index + 1),
    scene: namedRef('scene', canvas.scenes[0].id), camera: structuredClone(defaultCamera),
  };
  if (!index) return { ...canvas, views: [view] };

  const area = canvas.bounds ?? { width: 297, height: 210 };
  const width = area.width / 2, height = area.height / 2;
  const slot = (i) => ({
    x: i % 2 * width,
    y: (canvas.bounds ? Math.floor(i / 2) % 2 : Math.floor(i / 2)) * height,
    width,
    height,
  });
  const views = canvas.views.map((item, i) => item.rect ? item : placeView(canvas, item, slot(i)));
  return { ...canvas, views: [...views, { ...view, rect: slot(index) }] };
}

export function copyCanvasItem(source, destination, kind, id) {
  const item = source[kind === 'view' ? 'views' : 'scenes'].find((item) => item.id === id);
  const scene = kind === 'view' ? source.scenes.find(({ id }) => id === viewSceneId(item)) : item;
  const copiedScene = { ...structuredClone(scene), id: crypto.randomUUID() };
  const target = { ...destination, scenes: [...destination.scenes, copiedScene] };
  if (kind === 'scene') return target;
  const view = { ...structuredClone(item), rect: viewRect(source, item), id: crypto.randomUUID(), scene: namedRef('scene', copiedScene.id) };
  delete view.sceneId;
  if (Array.isArray(view.models)) view.models = view.models.map(ref =>
    referenceId(ref, 'canvas') === source.id ? namedRef('canvas', destination.id) : ref);
  return { ...target, views: [...target.views, view] };
}

export function copyCanvasDescriptor(canvas, id) {
  const copy = structuredClone(canvas);
  visitReferences(copy, (value) => {
    const ref = parseReference(value);
    if (ref?.kind === 'canvas' && ref.id === canvas.id) value.$ref = namedRef('canvas', id).$ref;
    if (ref?.kind === 'object' && ref.modelId === 'canvas:' + canvas.id) value.$ref = objectRef('canvas:' + id, ref.id).$ref;
  });
  return { ...copy, id };
}

export function addCanvasElement(canvas, type, path) {
  const area = canvas.bounds ?? { width: 297, height: 210 };
  const name = type[0].toUpperCase() + type.slice(1);
  const element = { id: crypto.randomUUID(), name, type, x: area.width * 0.06, y: area.height * 0.78,
    width: area.width * 0.4, height: area.height * 0.14 };
  if (type === 'line') element.height = Math.min(element.height, 0.5);
  if (type === 'text') Object.assign(element, { text: 'Text', size: 5 });
  if (type === 'group') element.children = [];
  if (type === 'path') element.d = 'M0 0 H10 V10 Z';
  if (type === 'svg') element.svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#888"/></svg>';
  if (type === 'image') Object.assign(element, { file: fileRef(path, '/'), x: area.width * 0.54 });
  return { ...canvas, elements: [...(canvas.elements ?? []), element] };
}

export async function newCanvas(project, name, bounds, withView = true) {
  const preferred = name.trim().replace(/[^a-z0-9_-]+/gi, '-').replace(/^-+|-+$/g, '') || 'canvas';
  const occupied = new Set(project.tree.map(({ path }) => path.toLowerCase()));
  let stem = preferred;
  for (let suffix = 2; occupied.has(joinPath('canvases', stem).toLowerCase()); suffix++) stem = preferred + '-' + suffix;
  const canvas = { schemaVersion: 1, id: crypto.randomUUID(), name: name.trim(), bounds, views: [], scenes: [] };
  const descriptor = validateCanvas(withView ? addCanvasView(canvas) : canvas);
  await writeJSON(project.files, joinPath('canvases', stem, 'canvas.json'), descriptor);
  return descriptor.id;
}
