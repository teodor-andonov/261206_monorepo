import { cloneBlock, createContainer, createContent, locate, transferBlocks } from "./blocks.js";
import { contentBlocks, contentModules } from "./document.js";
import { hostFor, localPoint, transferGeometry } from "./composition-gestures.js";
import { freePlacement, moveFreeBlock } from "./spatial.js";

function authoredPoint(host, point, parent) {
  const sample = [...host.children].find(node => node.dataset.blockId);
  if (sample) {
    const index = parent.children.findIndex(block => block.id === sample.dataset.blockId);
    const box = freePlacement(parent.children[index], index);
    return { x: point.x - host.clientLeft - sample.offsetLeft + box.x,
      y: point.y - host.clientTop - sample.offsetTop + box.y };
  }
  return { x: point.x - host.clientLeft - (parent.padding ?? 0), y: point.y - host.clientTop - (parent.padding ?? 0) };
}

export function insertBlock({ workspace, root, changeDocument, activeId, type, point, defaults, select, prepare }) {
  const block = type.startsWith("container:") ? { ...createContainer(type.slice(10)), ...defaults }
    : createContent(type, contentModules.get(type));
  const hit = point?.target?.closest("[data-block-id]");
  const selection = locate(root, hit?.dataset.blockId ?? activeId) ?? { block: root };
  const parent = point?.before ? selection.parent : selection.block.children ? selection.block : selection.parent;
  if (!parent) return;
  const host = hostFor(workspace, parent.id);
  if (parent.layout === "freeform" && host) {
    const rect = workspace.getBoundingClientRect();
    const client = point?.target ? point : { clientX: rect.left + Math.min(90, rect.width / 3),
      clientY: rect.top + Math.min(90, rect.height / 3) };
    const guess = freePlacement(block, parent.children.length);
    const visible = localPoint(host, client.clientX, client.clientY);
    const origin = authoredPoint(host, visible, parent);
    const useVisible = point?.target || parent === root;
    const offset = point?.target ? 0 : parent.children.length % 7 * 19;
    block.placement = { free: useVisible
      ? { ...guess, x: Math.round(origin.x + offset), y: Math.round(origin.y + offset) }
      : guess };
  }
  return changeDocument(data => {
    const target = locate(data.root, parent.id).block;
    const index = target.children.findIndex(item => item.id === selection.block.id);
    prepare?.(block, data);
    target.children.splice(index < 0 ? target.children.length : index + (point?.before ? 0 : 1), 0, block);
    select([block.id]);
  });
}

export function transferSelection(workspace, root, changeDocument, report, ids, targetId, before) {
  if (!ids.length || ids.includes(before)) return;
  const target = locate(root, targetId)?.block;
  if (!target?.children) return;
  const targetHost = hostFor(workspace, targetId);
  const geometry = new Map();
  let converted = false;
  for (const id of ids) {
    const entry = locate(root, id);
    if (!entry?.parent || entry.parent.id === targetId) continue;
    converted ||= entry.parent.layout !== target.layout;
    const host = hostFor(workspace, id);
    if (targetHost && host?.getClientRects().length && targetHost.getClientRects().length
      && target.layout === "freeform" && entry.parent.layout === "freeform") {
      const box = transferGeometry(host, targetHost);
      const position = authoredPoint(targetHost, { x: box.x + targetHost.clientLeft, y: box.y + targetHost.clientTop }, target);
      geometry.set(id, { ...box, ...position });
    }
  }
  if (changeDocument(data => {
    transferBlocks(data.root, ids, targetId);
    const parent = locate(data.root, targetId).block;
    for (const child of parent.children) {
      if (geometry.has(child.id)) child.placement = { free: geometry.get(child.id) };
    }
    if (before) {
      const moving = parent.children.filter(child => ids.includes(child.id));
      const rest = parent.children.filter(child => !ids.includes(child.id));
      const index = rest.findIndex(child => child.id === before);
      if (index >= 0) rest.splice(index, 0, ...moving);
      else rest.push(...moving);
      parent.children = rest;
    }
  }) && converted) report("Moved into a different layout. Placement follows the destination.");
}

export function arrangeSelection(root, changeDocument, activeId, ids, operation, select) {
  const entry = locate(root, activeId);
  if (entry?.parent?.layout !== "freeform" || ids.length < 2) return;
  changeDocument(data => {
    const { parent } = locate(data.root, activeId);
    const items = parent.children.map((block, index) => ({ block, index, box: freePlacement(block, index) }))
      .filter(item => ids.includes(item.block.id));
    const x = Math.min(...items.map(item => item.box.x));
    const y = Math.min(...items.map(item => item.box.y));
    const right = Math.max(...items.map(item => item.box.x + item.box.width));
    const bottom = Math.max(...items.map(item => item.box.y + item.box.height));
    if (operation === "Group blocks") {
      const group = createContainer("freeform");
      group.placement = { free: { x, y, width: right - x, height: bottom - y } };
      group.children = items.map(({ block, box }) => {
        block.placement = { ...block.placement, free: { ...box, x: box.x - x, y: box.y - y } };
        return block;
      });
      parent.children.splice(items[0].index, 0, group);
      parent.children = parent.children.filter(block => !ids.includes(block.id));
      select?.([group.id]);
      return;
    }
    const horizontal = ["Align left", "Align centers", "Align right", "Distribute horizontally"].includes(operation);
    const axis = horizontal ? "x" : "y";
    const dimension = horizontal ? "width" : "height";
    const min = horizontal ? x : y;
    const max = horizontal ? right : bottom;
    if (operation.startsWith("Distribute")) {
      if (items.length < 3) return;
      const sorted = items.toSorted((a, b) => a.box[axis] - b.box[axis]);
      const gap = (max - min - sorted.reduce((sum, item) => sum + item.box[dimension], 0)) / (sorted.length - 1);
      let position = min;
      for (const item of sorted) {
        moveFreeBlock(item.block, item.index, { [axis]: position - item.box[axis] });
        position += item.box[dimension] + gap;
      }
      return;
    }
    for (const { block, index, box } of items) {
      const position = ["Align left", "Align top"].includes(operation) ? min
        : ["Align right", "Align bottom"].includes(operation) ? max - box[dimension]
          : (min + max - box[dimension]) / 2;
      moveFreeBlock(block, index, { [axis]: position - box[axis] });
    }
  });
}

export function bindBlockClipboard({ workspace, current, composition, active, selected, changeDocument, report, select }) {
  const format = "application/x-penbook-blocks";
  const owns = event => composition() && !event.target.closest("input, textarea, select, [contenteditable], dialog")
    && (workspace.contains(event.target) || event.target.closest("#hierarchy"));
  function copy(event, cut) {
    if (!owns(event)) return;
    const doc = current();
    const parent = locate(doc.root, active())?.parent;
    const blocks = parent?.children.filter(block => selected().includes(block.id));
    if (!blocks?.length) return;
    const resources = Object.create(null);
    for (const block of blocks.flatMap(contentBlocks)) {
      for (const id of contentModules.get(block.type)?.resources?.(block.data) ?? []) {
        if (Object.hasOwn(doc.resources ?? {}, id)) resources[id] = doc.resources[id];
      }
    }
    event.clipboardData.setData(format, JSON.stringify({ document: doc.id, blocks, resources, cut }));
    event.preventDefault();
    if (cut) changeDocument(data => {
      const entry = locate(data.root, active());
      entry.parent.children = entry.parent.children.filter(block => !selected().includes(block.id));
      select([entry.parent.id]);
    });
  }
  document.addEventListener("copy", event => copy(event, false));
  document.addEventListener("cut", event => copy(event, true));
  document.addEventListener("paste", event => {
    if (!owns(event)) return;
    const payload = event.clipboardData.getData(format);
    if (!payload) return;
    event.preventDefault();
    try {
      const transfer = JSON.parse(payload);
      if (!Array.isArray(transfer.blocks) || !transfer.blocks.length) throw new Error("Clipboard is empty.");
      const cross = transfer.document !== current().id;
      function unused(block) {
        return !locate(current().root, block.id) && (block.children ?? []).every(unused);
      }
      const moved = transfer.cut && !cross && transfer.blocks.every(unused);
      const copies = moved ? transfer.blocks : transfer.blocks.map(cloneBlock);
      if (cross && copies.flatMap(contentBlocks).some(block => !["markdown", "image", "svg"].includes(block.type))) {
        throw new Error("Clipboard contains a block Penbook cannot safely transfer between documents.");
      }
      changeDocument(data => {
        const selection = locate(data.root, active()) ?? { block: data.root };
        const parent = selection.block.children ? selection.block : selection.parent;
        for (const block of copies.flatMap(contentBlocks)) {
          if (block.type !== "image" || !block.data.resource) continue;
          const id = block.data.resource;
          const resource = Object.hasOwn(transfer.resources ?? {}, id) && transfer.resources[id];
          data.resources ??= {};
          if (!resource && cross) throw new Error("An image resource is missing from the clipboard.");
          if (!resource) continue;
          const existing = Object.entries(data.resources).find(([, value]) => value.mime === resource.mime && value.bytes === resource.bytes);
          const next = existing?.[0] ?? (Object.hasOwn(data.resources, id) ? crypto.randomUUID() : id);
          if (!existing) Object.defineProperty(data.resources, next, {
            value: resource, enumerable: true, writable: true, configurable: true,
          });
          block.data.resource = next;
        }
        for (const block of copies) {
          if (parent.layout === "freeform") moveFreeBlock(block, parent.children.length, { x: 20, y: 20 });
          if (block.placement && parent.layout === "grid") delete block.placement.grid;
          parent.children.push(block);
        }
        select(copies.map(block => block.id));
      });
    } catch (error) { report(error.message, true); }
  });
  document.addEventListener("keydown", event => {
    if (!owns(event) || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const rotate = ["BracketLeft", "BracketRight"].includes(event.code);
    const delta = rotate ? [0, 0] : { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta || !workspace.contains(event.target) || locate(current().root, active())?.parent?.layout !== "freeform") return;
    event.preventDefault();
    const factor = event.shiftKey ? 10 : 1;
    changeDocument(data => {
      const { parent } = locate(data.root, active());
      for (const [index, block] of parent.children.entries()) {
        if (!selected().includes(block.id)) continue;
        const change = rotate ? { rotation: (event.code === "BracketLeft" ? -1 : 1) * (event.shiftKey ? 15 : 1) }
          : { x: delta[0] * factor, y: delta[1] * factor };
        moveFreeBlock(block, index, change);
      }
    });
  });
}
