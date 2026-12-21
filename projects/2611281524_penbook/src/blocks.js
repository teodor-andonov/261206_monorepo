export function locate(root, id, parent = null, index = 0) {
  if (root.id === id) return { block: root, parent, index };
  for (const [childIndex, child] of (root.children ?? []).entries()) {
    const match = locate(child, id, root, childIndex);
    if (match) return match;
  }
  return undefined;
}

export function createContent(type, module) {
  return { id: crypto.randomUUID(), kind: "content", type, data: module.create() };
}

export function labelBlock(block, modules) {
  return block.label || (block.kind === "container" ? block.layout : modules.get(block.type)?.label ?? block.type);
}

export function changeStack({ block, parent }, direction) {
  if (!parent) return;
  const ordered = parent.children.toSorted((a, b) => (a.z ?? 0) - (b.z ?? 0));
  const index = ordered.indexOf(block);
  const next = index + direction;
  if (next < 0 || next >= ordered.length) return;
  [ordered[index], ordered[next]] = [ordered[next], ordered[index]];
  for (const [rank, item] of ordered.entries()) item.z = rank;
}

export function createContainer(layout) {
  return { id: crypto.randomUUID(), kind: "container", layout, children: [] };
}

export function cloneBlock(block) {
  const copy = structuredClone(block);
  function assign(node) {
    node.id = crypto.randomUUID();
    for (const child of node.children ?? []) assign(child);
  }
  assign(copy);
  return copy;
}

export function transferBlocks(root, ids, targetId) {
  const target = locate(root, targetId)?.block;
  if (!target?.children) throw new Error("Choose a destination container.");
  const entries = ids.map(id => locate(root, id));
  if (entries.some(entry => !entry?.parent || locate(entry.block, targetId))) throw new Error("Cannot move a container into itself or its descendants.");
  for (const { parent, block } of entries) {
    parent.children.splice(parent.children.indexOf(block), 1);
    if (parent !== target) delete block.placement;
  }
  target.children.push(...entries.map(entry => entry.block));
}

export function reorderBlocks(parent, ids, direction) {
  const items = parent.children;
  const indices = items.map((block, index) => ids.includes(block.id) ? index : -1).filter(index => index !== -1);
  if (direction > 0) indices.reverse();
  for (const index of indices) {
    const next = index + direction;
    if (!items[next] || ids.includes(items[next].id)) continue;
    [items[index], items[next]] = [items[next], items[index]];
  }
}

