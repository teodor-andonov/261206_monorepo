import type { CanvasData } from './canvas.ts';
import type { Dataset } from './dataset.ts';

type Placement = Extract<CanvasData['items'][number], { type: 'view' | 'canvas' }>;
export type SnapshotData = Dataset | CanvasData;
export type Snapshot = Readonly<{ data: SnapshotData; references: ReadonlyMap<string, Snapshot> }>;

export function* canvasPlacements(items: CanvasData['items']): Generator<Placement> {
  for (const item of items) {
    if (item.type === 'canvas' || item.type === 'view') yield item;
    if (item.type === 'group') yield* canvasPlacements(item.items);
  }
}

export function snapshot(type: 'Model' | 'Canvas', data: SnapshotData, inputs: ReadonlyMap<string, Snapshot> = new Map(), previous?: Snapshot): Snapshot {
  const references = new Map<string, Snapshot>();
  if (type === 'Canvas' && 'items' in data) {
    for (const item of canvasPlacements(data.items)) {
      if (item.type !== 'canvas') continue;
      const id = item.ref.objectId;
      const bound = inputs.get(id) ?? previous?.references.get(id);
      if (bound) references.set(id, bound);
    }
  }
  return Object.freeze({ data, references });
}
