import { writeProjectExport } from '../tools/project/exports.js';
import { projectRepresentation } from '../tools/project/representations.js';
import { inspectComponentCollection, resolveComponentView } from '../tools/project/component-views.js';
import { renderCanvas } from './canvas-presentation.js';

function exportGroupPaths(groups, prefix = [], paths = new Map()) {
  for (const [name, members] of Object.entries(groups ?? {})) {
    const path = [...prefix, name];
    if (Array.isArray(members)) {
      for (const id of members) {
        if (!paths.has(id)) paths.set(id, []);
        paths.get(id).push(path);
      }
    } else exportGroupPaths(members, path, paths);
  }
  return paths;
}

const layerSegment = value => value.replace(/[<>:"/\\|?*\p{Cc}]/gu, '_').trim() || 'Unnamed';

export async function exportComponentView(project, runtime, id, format, refresh, { browserPreset = false } = {}) {
  if (!['step', '3dm'].includes(format)) throw new Error('Choose STEP or 3DM.');
  const { units, upAxis } = project.project;
  const configuredView = project => {
    if (!browserPreset) return project.project;
    const preset = Object.hasOwn(project.project.browserPresets ?? {}, id) && project.project.browserPresets[id];
    if (!preset || !['Model', 'All'].includes(preset.perspective)) throw new Error('Choose a saved Model or All Browser preset.');
    const components = preset.components ?? project.components.map(component => component.id);
    return { objectViews: { [id]: { ...preset, components } } };
  };
  const view = configuredView(project);
  const sources = resolveComponentView(view, runtime, id);
  const outputs = new Map(), skipped = [], entries = [];
  for (const { id, status, collection } of sources) {
    if (status !== 'ready') {
      skipped.push({ componentId: id, status, count: collection?.objects.length ?? 0 });
      continue;
    }
    outputs.set(id, runtime.inspect(id).collection);
    const groups = exportGroupPaths(collection.groups);
    for (const { parts, ...object } of collection.objects) {
      const groupPaths = groups.get(object.id) ?? [];
      const sourceLayer = typeof object.layer === 'string' ? object.layer.split('::').filter(Boolean) : [];
      const layer = [id, ...(groupPaths[0] ?? []), ...sourceLayer].map(layerSegment).join('::');
      const record = { ...object, componentId: id, viewGroups: groupPaths, ...(object.layer !== undefined && { sourceLayer: object.layer }), layer };
      entries.push({ parts: parts ?? [], native: collection.nativeGeometry?.get(object.id), record });
    }
  }
  const skippedDetails = skipped.map(({ componentId, status }) => componentId + ': ' + status);
  if (!entries.length) throw new Error(['The view contains no fresh Objects to export.', ...skippedDetails].join('\n'));
  const { data, objects, failures, exportedCount, previewCount } = await runtime.encodeGeometry({ entries, format, units, upAxis });
  if (!exportedCount || !data) throw new Error(['The view contains no exportable geometry.',
    ...skippedDetails, ...failures.map(({ componentId, id, message }) => componentId + '/' + id + ': ' + message)].join('\n'));
  const current = await refresh();
  const currentView = configuredView(current);
  const currentSources = resolveComponentView(currentView, runtime, id);
  if (JSON.stringify(currentView.objectViews?.[id]) !== JSON.stringify(view.objectViews?.[id]) ||
    current.project.units !== units || current.project.upAxis !== upAxis ||
    JSON.stringify(currentSources.map(({ id, status }) => [id, status])) !== JSON.stringify(sources.map(({ id, status }) => [id, status])) ||
    [...outputs].some(([id, collection]) => runtime.inspect(id).collection !== collection)) {
    throw new Error('The Object view or its sources changed during export. Review the current view before exporting.');
  }
  let sidecar;
  if (format === 'step') {
    const checksum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
    const geometrySha256 = Array.from(new Uint8Array(checksum), byte => byte.toString(16).padStart(2, '0')).join('');
    sidecar = { schemaVersion: 2, ...(browserPreset ? { presetId: id } : { viewId: id }), geometrySha256, objects, skipped, failures };
  }
  const written = await writeProjectExport(project.files, { kind: 'view', id: browserPreset ? 'preset-' + id : id, format, data, sidecar });
  return { ...written, exportedCount, skipped, failures, ...(previewCount && { previewCount }) };
}

export async function exportComponent(project, runtime, id) {
  const { collection, status } = runtime.inspect(id);
  if (status !== 'ready') throw new Error('Evaluate ' + id + ' before exporting its collection.');
  const { nativeGeometry, ...publicCollection } = collection;
  const data = JSON.stringify(publicCollection, (_key, value) =>
    ArrayBuffer.isView(value) ? Array.from(value) : value, 2) + '\n';
  return writeProjectExport(project.files, { kind: 'component', id, format: 'json', data });
}

function target(value) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(value)) throw new Error('Supply a componentId.');
  return value;
}

export function requestComponentEvaluate(all) {
  return ({ componentId, force = false }, { evaluateComponents }) => {
    const id = all ? null : target(componentId);
    if (typeof force !== 'boolean') throw new Error('Force must be true or false.');
    return () => evaluateComponents(id, { force });
  };
}

export function requestComponentInspect({ componentId, role, limit = 50 }, { componentRuntime }) {
  const id = target(componentId);
  if (!Number.isInteger(limit) || limit < 0 || limit > 500) throw new Error('Invalid Object limit.');
  if (role !== undefined && (typeof role !== 'string' || !role.trim())) throw new Error('Supply a named input role.');
  return async () => {
    const { collection, ...details } = inspectComponentCollection(componentRuntime, { componentId: id, role });
    return { ...details, ...(role !== undefined && { role, receiver: id }),
      ...(collection && { count: collection.objects.length }), ...(collection?.groups && { groups: collection.groups }),
      objects: collection?.objects.slice(0, limit).map(({ parts, ...properties }) => properties) ?? [] };
  };
}

export function requestComponentExport({ componentId }, { exportCollection }) {
  const id = target(componentId);
  return () => exportCollection(id);
}

export function requestComponentViewExport({ viewId, format }, { exportComponentView }) {
  if (typeof viewId !== 'string' || !viewId.trim()) throw new Error('Supply an Object view ID.');
  return () => exportComponentView(viewId, format);
}

export function requestBrowserPresetExport({ presetId, format }, { exportComponentView }) {
  const id = target(presetId);
  if (!['step', '3dm'].includes(format)) throw new Error('Choose STEP or 3DM.');
  return () => exportComponentView(id, format, { browserPreset: true });
}

export async function exportComponentCanvas(project, runtime, { componentId, canvasId, format, dpi }, refresh) {
  const drawing = runtime.canvas(componentId, canvasId);
  if (!drawing || drawing.status !== 'ready') {
    throw new Error(componentId + '/' + canvasId + ': ' + (drawing?.status ?? 'missing') + '. Evaluate the component before exporting.');
  }
  const linked = descriptor => JSON.stringify(drawing.canvas.views.flatMap(({ representation }) => representation
    ? [projectRepresentation(descriptor, representation.viewId, representation.sceneId)] : []));
  const representations = linked(project.project);
  const data = await renderCanvas(project, { canvasExportData: () => ({ viewRecords: drawing.viewRecords }) },
    drawing.canvas, format, dpi);
  const current = await refresh();
  const latest = runtime.canvas(componentId, canvasId);
  if (latest?.status !== 'ready' || latest.canvas !== drawing.canvas || representations !== linked(current.project)) {
    throw new Error('The Canvas sources changed during export.');
  }
  return writeProjectExport(current.files, { kind: 'canvas', id: componentId + '-' + canvasId, format, data });
}

export function requestComponentCanvasExport({ componentId, canvasId, format, dpi = 150 }, { exportComponentCanvas }) {
  target(componentId);
  if (typeof canvasId !== 'string' || !canvasId.trim()) throw new Error('Supply a Canvas Object ID.');
  if (!['pdf', 'png'].includes(format)) throw new Error('Choose PNG or PDF.');
  if (!Number.isInteger(dpi) || dpi < 1 || dpi > 1200) throw new Error('Invalid DPI.');
  return () => exportComponentCanvas({ componentId, canvasId, format, dpi });
}
