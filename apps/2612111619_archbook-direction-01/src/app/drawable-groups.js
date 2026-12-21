// Partition compatible drawables into independently replaceable batches.
// Opaque batches are bounded to limit selection-driven copies; translucent
// groups retain their previous grouping to preserve blend/sort behaviour.
export const BATCH_SIZE = 256;

export function drawableGroups(items, limit = BATCH_SIZE) {
  const groups = [];
  const compatible = new Map();
  const bySelection = new Map();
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
    if (!bySelection.has(selectionKey)) bySelection.set(selectionKey, new Set());
    bySelection.get(selectionKey).add(group);
  }
  return { groups, bySelection };
}

export function affectedGroups(bySelection, before, after, colorChanged = false) {
  const dirty = new Set();
  for (const key of before) {
    if (colorChanged || !after.has(key)) for (const group of bySelection.get(key) ?? []) dirty.add(group);
  }
  for (const key of after) {
    if (colorChanged || !before.has(key)) for (const group of bySelection.get(key) ?? []) dirty.add(group);
  }
  return dirty;
}
