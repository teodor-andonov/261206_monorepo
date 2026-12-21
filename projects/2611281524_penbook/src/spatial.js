export const sizeModes = ["auto", "fit", "fill", "unbounded"];

export function applyAppearance(host, block) {
  for (const axis of ["width", "height"]) {
    const value = block[axis];
    if (Number.isFinite(value)) host.style[axis] = value + "px";
    if (value === "fit") host.style[axis] = "fit-content";
    if (value === "fill") host.style[axis] = "100%";
  }
  if (block.padding !== undefined) host.style.padding = block.padding + "px";
  if (block.background) host.style.backgroundColor = block.background;
  if (block.border) host.style.border = "1px solid " + block.border;
  if (block.clip) host.style.overflow = "hidden";
  if (block.align) host.style.alignItems = block.align;
}

export const horizontalFlow = {
  arrange(host) { host.classList.add("horizontal-flow"); },
};

export function freePlacement(block, index) {
  return block.placement?.free ?? {
    x: 24 + index % 4 * 42, y: 24 + index * 48,
    width: Number.isFinite(block.width) ? block.width : 240,
    height: Number.isFinite(block.height) ? block.height : 150,
  };
}

function freeBounds(block) {
  const bounds = { left: 0, top: 0, right: 1, bottom: 1 };
  for (const [index, child] of block.children.entries()) {
    const item = freePlacement(child, index);
    bounds.left = Math.min(bounds.left, item.x);
    bounds.top = Math.min(bounds.top, item.y);
    bounds.right = Math.max(bounds.right, item.x + item.width);
    bounds.bottom = Math.max(bounds.bottom, item.y + item.height);
  }
  if (Number.isFinite(block.width) || block.width === "fill") bounds.left = 0;
  if (Number.isFinite(block.height) || block.height === "fill") bounds.top = 0;
  return bounds;
}

export const freeform = {
  validate(block) {
    for (const child of block.children) {
      const item = child.placement?.free;
      if (item && (!Number.isFinite(item.x) || !Number.isFinite(item.y)
        || (item.rotation !== undefined && !Number.isFinite(item.rotation))
        || !Number.isFinite(item.width) || item.width <= 0
        || !Number.isFinite(item.height) || item.height <= 0)) throw new Error("Invalid freeform placement.");
    }
  },
  arrange(host, block) {
    host.classList.add("freeform");
    const bounds = freeBounds(block);
    if (!Number.isFinite(block.width) && block.width !== "fill") host.style.width = (bounds.right - bounds.left + (block.padding ?? 0) * 2) + "px";
    if (!Number.isFinite(block.height) && block.height !== "fill") host.style.height = (bounds.bottom - bounds.top + (block.padding ?? 0) * 2) + "px";
    return bounds;
  },
  place(host, child, index, block, bounds) {
    const item = freePlacement(child, index);
    host.style.position = "absolute";
    host.style.left = (item.x - bounds.left + (block.padding ?? 0)) + "px";
    host.style.top = (item.y - bounds.top + (block.padding ?? 0)) + "px";
    host.style.width = item.width + "px";
    host.style.height = item.height + "px";
    if (item.rotation) host.style.transform = "rotate(" + item.rotation + "deg)";
  },
};

export const canvasView = {
  frame(host, paper, camera) {
    const factor = camera.zoom;
    let frame = host.firstElementChild;
    if (!frame?.classList.contains("canvas-frame")) {
      frame = document.createElement("div");
      frame.className = "canvas-frame";
      host.replaceChildren(frame);
    }
    if (frame.firstElementChild !== paper) frame.replaceChildren(paper);
    paper.style.transform = "translate(" + camera.x + "px, " + camera.y + "px) scale(" + factor + ")";
  },
};

export function moveFreeBlock(block, index, change) {
  const placement = { ...freePlacement(block, index) };
  for (const [key, delta] of Object.entries(change)) {
    placement[key] = (placement[key] ?? 0) + delta;
    if (key === "width" || key === "height") placement[key] = Math.max(20, placement[key]);
  }
  block.placement ??= {};
  block.placement.free = placement;
}

export function convertLayout(block, next) {
  if (block.layout === next) return;
  if (block.layout === "freeform") {
    for (const [index, child] of block.children.entries()) {
      child.placement ??= {};
      child.placement.free = freePlacement(child, index);
    }
  }
  if (next === "grid") {
    const columns = Math.min(10, Math.max(2, block.columns ?? 2));
    const rows = Math.max(2, Math.ceil(block.children.length / columns));
    if (rows > 100) throw new Error("This conversion exceeds the grid's track limit.");
    block.columns = columns;
    block.rows = rows;
    for (const [index, child] of block.children.entries()) {
      child.placement ??= {};
      child.placement.grid = { column: index % columns + 1, row: Math.floor(index / columns) + 1, columns: 1, rows: 1 };
    }
  }
  if (next === "freeform") {
    for (const [index, child] of block.children.entries()) {
      child.placement ??= {};
      child.placement.free ??= freePlacement(child, index);
    }
  }
  block.layout = next;
}
