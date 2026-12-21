// Partition compatible drawables into independently replaceable batches.
// Opaque batches are bounded to limit selection-driven copies; translucent
// groups retain their previous grouping to preserve blend/sort behaviour.
export const BATCH_SIZE = 256;

type Material = { id: number; transparent: boolean; opacity: number };
type Drawable = {
  renderOrder: number;
  userData: { kind: 'point' | 'mesh' | 'line'; base: Material; selectionKey: string };
};
export type DrawableGroup<T extends Drawable, B> = {
  kind: T['userData']['kind'];
  base: T['userData']['base'];
  order: number;
  items: T[];
  direct: boolean;
  drawn: (T | B)[];
  batch?: B;
};

export function drawableGroups<T extends Drawable, B = never>(items: readonly T[], limit = BATCH_SIZE) {
  const groups: DrawableGroup<T, B>[] = [];
  const compatible = new Map<string, DrawableGroup<T, B>>();
  const bySelection = new Map<string, Set<DrawableGroup<T, B>>>();
  for (const item of items) {
    const { kind, base, selectionKey } = item.userData;
    const direct = kind === 'point' || (kind === 'mesh' && base.transparent);
    const key = base.id + ':' + item.renderOrder;
    let group = direct ? undefined : compatible.get(key);
    if (!group || (base.opacity >= 1 && group.items.length >= limit)) {
      group = { kind, base, order: item.renderOrder, items: [], direct, drawn: [], batch: undefined };
      groups.push(group);
      if (!direct) compatible.set(key, group);
    }
    group.items.push(item);
    const selected = bySelection.get(selectionKey) ?? new Set();
    selected.add(group);
    bySelection.set(selectionKey, selected);
  }
  return { groups, bySelection };
}

export function affectedGroups<T>(bySelection: ReadonlyMap<string, ReadonlySet<T>>, before: ReadonlySet<string>,
  after: ReadonlySet<string>, colorChanged = false) {
  const dirty = new Set<T>();
  for (const key of before) {
    if (colorChanged || !after.has(key)) for (const group of bySelection.get(key) ?? []) dirty.add(group);
  }
  for (const key of after) {
    if (colorChanged || !before.has(key)) for (const group of bySelection.get(key) ?? []) dirty.add(group);
  }
  return dirty;
}
