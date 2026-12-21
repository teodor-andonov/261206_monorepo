import { objectKey } from '../../core/object-query.js';
import { parseReference } from '../../core/references.js';
import { elementTree, findCanvasElement, validateCanvas } from './canvases.js';
import { componentOwner } from './components.js';

export function componentCanvasItem(canvas, id) {
  return canvas.views.find(view => view.id === id) ?? findCanvasElement(canvas.elements, id);
}

export function prepareComponentCanvases(objects, inputs, exposed) {
  const canvases = new Map();
  if (!objects.some(object => object.canvas !== undefined)) return canvases;
  const available = new Map();
  for (const { componentId, objects } of Object.values(inputs)) {
    const modelId = componentOwner(componentId);
    for (const object of objects) {
      const record = { ...object, modelId, parts: object.parts ?? [] };
      available.set(objectKey(record), record);
    }
  }
  for (const object of objects) {
    if (object.canvas === undefined) continue;
    const source = object.canvas;
    if (!source || source.computation !== undefined || source.views?.some?.(view => view?.models !== undefined)) {
      throw new Error('Component Canvas Views use explicit input Object references.');
    }
    const canvas = validateCanvas({ ...source, id: object.id, name: object.name ?? object.id });
    if (canvas.views.some(view => view.representation) && canvas.scenes.length) {
      throw new Error('Project representations cannot include embedded Scenes.');
    }
    const items = [...canvas.views, ...elementTree(canvas.elements)];
    if (new Set(items.map(({ id }) => id)).size !== items.length) throw new Error('Duplicate item IDs in Canvas ' + canvas.id + '.');
    if (canvas.edits !== undefined && (!canvas.edits || typeof canvas.edits !== 'object' ||
        Array.isArray(canvas.edits) || Object.entries(canvas.edits).some(([id, fields]) =>
          !items.some(item => item.id === id) || !Array.isArray(fields) ||
          fields.some(field => typeof field !== 'string' || !Object.hasOwn(exposed ?? {}, field) || !Object.hasOwn(object, field))))) {
      throw new Error('Canvas ' + canvas.id + ' edits must map item IDs to exposed Object properties.');
    }
    const viewRecords = new Map(canvas.views.map(view => {
      if (view.representation && view.objects === undefined) return [view.id, [...available.values()]];
      if (!Array.isArray(view.objects)) throw new Error('Supply an objects array for View ' + view.name + '.');
      const records = new Map();
      for (const reference of view.objects) {
        const ref = parseReference(reference);
        const key = ref?.kind === 'object' && objectKey(ref);
        if (!available.has(key)) throw new Error('View ' + view.name + ' references an Object outside its connected inputs.');
        records.set(key, available.get(key));
      }
      return [view.id, [...records.values()]];
    }));
    canvases.set(object.id, { canvas, viewRecords });
  }
  return canvases;
}
