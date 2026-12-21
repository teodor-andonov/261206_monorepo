import { isId, isRecord } from './project.ts';
import { isSourcePath, validReference, type ModelReference } from './dataset.ts';

type Dimensions = { width: number; height: number };
type CanvasItemBase = Record<string, unknown> & { id: string; x: number; y: number; scale?: number };
export type CanvasItem = CanvasItemBase & (
  { type: 'line'; x2: number; y2: number } |
  ({ type: 'rect' | 'ellipse' } & Dimensions) |
  { type: 'text'; text: string } |
  { type: 'path'; points: [number, number][] } |
  ({ type: 'image'; file: string } & Dimensions) |
  { type: 'table'; headers: unknown[]; rows: unknown[][] } |
  ({ type: 'view' | 'canvas'; ref: ModelReference } & Dimensions) |
  { type: 'group'; items: CanvasItem[] }
);
export interface CanvasData {
  items: readonly CanvasItem[];
  width?: number;
  height?: number;
}

export const emptyCanvas: CanvasData = Object.freeze({ items: Object.freeze([]) });

const size = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0;
const hasSize = (item: Record<string, unknown>) => size(item.width) && size(item.height);
const points = (value: unknown) => Array.isArray(value) && value.length >= 2 &&
  value.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite));

function validItem(item: Record<string, unknown>) {
  switch (item.type) {
    case 'line': return [item.x2, item.y2].every(Number.isFinite);
    case 'rect':
    case 'ellipse': return hasSize(item);
    case 'text': return typeof item.text === 'string';
    case 'path': return points(item.points);
    case 'image': return hasSize(item) && isSourcePath(item.file);
    case 'table': {
      const { headers, rows } = item;
      return Array.isArray(headers) && Array.isArray(rows) &&
        rows.every(row => Array.isArray(row) && row.length === headers.length);
    }
    case 'view':
    case 'canvas': return hasSize(item) && validReference(item.ref, 'object');
    case 'group': return Array.isArray(item.items);
    default: return false;
  }
}

export function validateCanvas(canvas: unknown): asserts canvas is CanvasData {
  if (!isRecord(canvas) || !Array.isArray(canvas.items) ||
      ((canvas.items.length || Object.hasOwn(canvas, 'width') || Object.hasOwn(canvas, 'height')) && !hasSize(canvas))) {
    throw new Error('A Canvas requires items and positive dimensions for a sheet.');
  }
  const ids = new Set<string>();
  function visit(items: readonly unknown[]) {
    for (const item of items) {
      if (!isRecord(item) || !isId(item.id) || ids.has(item.id) || ![item.x, item.y].every(Number.isFinite) ||
          !validItem(item) || (item.scale !== undefined && !size(item.scale))) {
        throw new Error('Invalid Canvas item: ' + String(isRecord(item) ? item.id : undefined));
      }
      ids.add(item.id);
      if (item.type === 'group' && Array.isArray(item.items)) visit(item.items);
    }
  }
  visit(canvas.items);
}
