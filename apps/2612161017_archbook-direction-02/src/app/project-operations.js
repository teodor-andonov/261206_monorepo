import { renderCanvas, renderCanvasPdf } from './canvas-presentation.js';
import { writeProjectExport } from '../tools/project/exports.js';
import { byId, resourceName } from '../tools/project/project.js';

export async function exportArtwork(project, runtime, id, { format, dpi }) {
  const { descriptor } = byId(project, 'canvas', id);
  const started = performance.now();
  const data = await renderCanvas(project, runtime, descriptor, format, dpi);
  const output = await writeProjectExport(project.files, { kind: 'canvas', id, format, data });
  return { ...output, exportMs: performance.now() - started };
}

export async function exportCanvasPdf(project, runtime, ids, { dpi }) {
  const canvases = canvasIds(ids).map(id => byId(project, 'canvas', id).descriptor);
  const started = performance.now();
  const data = await renderCanvasPdf(project, runtime, canvases, dpi);
  const output = await writeProjectExport(project.files, { kind: 'canvas', id: 'collection', format: 'pdf', data });
  return { ...output, pageCount: canvases.length, exportMs: performance.now() - started };
}

const summarize = ({ records, computeMs, tessellationMs, diagnostics }) =>
  ({ count: records.length, computeMs, tessellationMs, diagnostics });

const id = (value, name) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Supply a nonempty ' + name + '.');
  return value;
};
const choice = (value, choices) => {
  if (!choices.includes(value)) throw new Error('Choose ' + choices.join(' or ') + '.');
  return value;
};
const number = (value, name, min, max) => {
  if (!Number.isInteger(value) || value < min || value > max) throw new Error('Invalid ' + name + '.');
  return value;
};
const canvasIds = (values) => {
  if (!Array.isArray(values) || !values.length) throw new Error('Choose at least one Canvas.');
  const ids = values.map(value => id(value, 'canvasId'));
  if (new Set(ids).size !== ids.length) throw new Error('Choose each Canvas only once.');
  return ids;
};

// These prepare functions validate request arguments before returning an
// executable operation. The owning command registration opts in to them.
export function requestProjectInspect(operation, { read }) {
  return async () => {
    const { project, models, resources, diagnostics, componentRuntime } = read();
    const describe = resource => ({ path:resource.path, id:resource.descriptor.id, name:resourceName(resource) });
    const components = componentRuntime?.list() ?? [];
    return { project, models, canvases:resources.canvas.map(describe), components, diagnostics };
  };
}
export function requestModelRebuild({ modelId }, { rebuild }) {
  const target = id(modelId, 'modelId');
  return async () => ({ modelId:target, ...summarize(await rebuild(target)) });
}
export function requestBuildAll(operation, { rebuild }) {
  return async () => ({ models:(await rebuild(null)).map(([modelId,result])=>({ modelId,...summarize(result) })) });
}
export function requestModelInspect({ modelId, query = '', limit = 30 }, { read }) {
  const target = id(modelId, 'modelId');
  const count = number(limit, 'limit', 0, 500);
  if (typeof query !== 'string') throw new Error('Query must be text.');
  return async () => {
    const { runtime } = read();
    if (!await runtime.fresh(target)) throw new Error('Rebuild model ' + target + ' before inspecting.');
    const records = runtime.model(target).records.filter(record =>
      Object.entries(record).some(([key, value]) => key !== 'parts' &&
        String(typeof value === 'object' ? JSON.stringify(value) : value ?? '').toLowerCase().includes(query.toLowerCase())));
    return { modelId:target, matching:records.length, records:records.slice(0,count).map(({ parts,...record })=>record) };
  };
}
export function requestModelExport({ modelId, format }, { exportModel }) {
  const target = id(modelId,'modelId');
  const output = choice(format,['step','3dm']);
  return async () => ({ modelId:target, ...await exportModel(target,output) });
}
export function requestCanvasRebuild({ canvasId }, { rebuildCanvas }) {
  const target = id(canvasId,'canvasId');
  return async () => {
    const result=await rebuildCanvas(target);
    return { canvasId:target,...summarize(result),graphicsCount:result.graphics.length };
  };
}
export function requestCanvasExport({ canvasId, format='pdf', dpi=150 }, { artwork }) {
  const target = id(canvasId,'canvasId');
  const options={format:choice(format,['pdf','png']),dpi:number(dpi,'dpi',1,Number.MAX_SAFE_INTEGER)};
  return async () => ({canvasId:target,...await artwork(target,options)});
}

export function requestCanvasPdf({ canvasIds: values, dpi=150 }, { artworkPdf }) {
  const ids = canvasIds(values);
  const options = { dpi: number(dpi, 'dpi', 1, Number.MAX_SAFE_INTEGER) };
  return async () => ({ canvasIds: ids, ...await artworkPdf(ids, options) });
}
