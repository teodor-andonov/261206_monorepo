import { locate } from "./blocks.js";
import { gridPlacement } from "./grid.js";
import { freePlacement } from "./spatial.js";

export const hostFor = (workspace, id) => workspace.querySelector('[data-block-id="' + CSS.escape(id) + '"]');
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function matrixFor(node) {
  let matrix = new DOMMatrix();
  for (let element = node; element; element = element.parentElement) {
    const transform = getComputedStyle(element).transform;
    if (transform !== "none") matrix = new DOMMatrix(transform).multiply(matrix);
  }
  // Bounding rect gives the transformed box, so recover its top-left from the four corners.
  const rect = node.getBoundingClientRect();
  const corners = [[0, 0], [node.offsetWidth, 0], [0, node.offsetHeight], [node.offsetWidth, node.offsetHeight]]
    .map(([x, y]) => matrix.transformPoint({ x, y }));
  matrix.e += rect.left - Math.min(...corners.map(point => point.x));
  matrix.f += rect.top - Math.min(...corners.map(point => point.y));
  return matrix;
}

export function localPoint(node, x, y) {
  return matrixFor(node).inverse().transformPoint({ x, y });
}

export function transferGeometry(node, target) {
  const placement = matrixFor(target).inverse().multiply(matrixFor(node));
  const width = node.offsetWidth;
  const height = node.offsetHeight;
  const center = placement.transformPoint({ x: width / 2, y: height / 2 });
  return {
    x: center.x - width / 2 - target.clientLeft,
    y: center.y - height / 2 - target.clientTop,
    width, height, rotation: Math.atan2(placement.b, placement.a) * 180 / Math.PI,
  };
}

export function paintHandles(host) {
  const keys = host.parentElement.classList.contains("freeform") ? ["nw", "n", "ne", "w", "e", "sw", "s", "se", "rotate"]
    : host.parentElement.classList.contains("grid-layout") ? ["se"] : [];
  if (keys.includes("rotate") && !host.classList.contains("content-block")) keys.push("move");
  for (const key of keys) {
    const handle = document.createElement("span");
    handle.dataset.handle = key;
    if (key === "se") handle.dataset.resize = "";
    handle.title = key === "rotate" ? "Drag to rotate · Shift for 15° steps"
      : key === "move" ? "Drag selected container" : "Drag to resize";
    handle.setAttribute("aria-hidden", "true");
    host.append(handle);
  }
}

function childHosts(parent) {
  return [...parent.children].filter(node => node.dataset.blockId && node.getClientRects().length);
}

function overlay(parent, kind) {
  const node = document.createElement("span");
  node.dataset.gestureOverlay = kind;
  node.setAttribute("aria-hidden", "true");
  parent.append(node);
  return node;
}

function showRect(node, x, y, width, height) {
  Object.assign(node.style, { left: x + "px", top: y + "px", width: width + "px", height: height + "px" });
}

function rotation(x, y, degrees) {
  const radians = degrees * Math.PI / 180;
  return [x * Math.cos(radians) - y * Math.sin(radians), x * Math.sin(radians) + y * Math.cos(radians)];
}

function resize(box, handle, dx, dy) {
  const [x, y] = rotation(dx, dy, -(box.rotation ?? 0));
  const horizontal = handle.includes("e") ? 1 : handle.includes("w") ? -1 : 0;
  const vertical = handle.includes("s") ? 1 : handle.includes("n") ? -1 : 0;
  const width = Math.max(20, box.width + horizontal * x);
  const height = Math.max(20, box.height + vertical * y);
  const [shiftX, shiftY] = rotation(horizontal * (width - box.width) / 2,
    vertical * (height - box.height) / 2, box.rotation ?? 0);
  return { ...box, width, height,
    x: box.x + shiftX - (width - box.width) / 2,
    y: box.y + shiftY - (height - box.height) / 2 };
}

function snapAxis(points, others, delta, tolerance) {
  let match = tolerance;
  let line;
  for (const anchor of points) {
    for (const target of [...others, Math.round((anchor + delta) / 12) * 12]) {
      const correction = target - anchor - delta;
      if (Math.abs(correction) > Math.abs(match)) continue;
      match = correction;
      line = target;
    }
  }
  return line === undefined ? [delta] : [delta + match, line];
}

function anchors(min, max) { return [min, (min + max) / 2, max]; }

function gridTrack(parent, point, axis) {
  const layout = getComputedStyle(parent);
  const columns = axis === "x";
  const tracks = (columns ? layout.gridTemplateColumns : layout.gridTemplateRows).split(" ").map(parseFloat);
  const gap = parseFloat(columns ? layout.columnGap : layout.rowGap) || 0;
  let edge = parseFloat(columns ? layout.paddingLeft : layout.paddingTop);
  for (const [index, track] of tracks.entries()) {
    edge += track + gap;
    if (point < edge - gap / 2) return index + 1;
  }
  return tracks.length;
}

export function installCompositionGestures({ workspace, camera, updateCamera, changeDocument, activate, root, selected, state, place, select }) {
  let drag;
  workspace.addEventListener("pointerdown", event => {
    const { currentView, editingMode, spatialView, placeType, panTool } = state();
    if (currentView === "source" || drag) return;
    const node = event.target.closest("[data-block-id]");
    const paper = workspace.querySelector(".paper");
    const composition = currentView === "edit" && editingMode === "composition";
    const left = event.button === 0;
    const blank = !node || node === paper;
    if (composition && left && placeType && !event.altKey && !panTool) {
      workspace.dataset.gestureClick = "";
      place(event);
      setTimeout(() => delete workspace.dataset.gestureClick, 0);
      event.preventDefault();
      return;
    }
    if (spatialView === "canvas" && (event.button === 1 || (left && (event.altKey || panTool || (blank && !composition))))) {
      drag = { kind: "pan", x: camera.x, y: camera.y };
      workspace.setAttribute("data-panning", "");
    } else if (composition && left && (
      (blank && paper?.classList.contains("freeform")) || (event.shiftKey && node?.classList.contains("freeform"))
    )) {
      drag = { kind: "marquee", parent: blank ? paper : node, node, extend: event.shiftKey && node !== paper };
    } else if (composition && left && !event.shiftKey && node?.hasAttribute("data-manipulate")) {
      const id = node.dataset.blockId;
      const handle = event.target.dataset.handle === "move" ? undefined : event.target.dataset.handle;
      if (!selected().includes(id)) activate(id);
      const entry = locate(root(), id);
      const parent = node.parentElement;
      const items = childHosts(parent).filter(host => handle ? host === node : selected().includes(host.dataset.blockId));
      drag = { kind: entry.parent.layout, parent, node, id, handle, items,
        initial: items.map(host => ({ host, css: host.style.cssText })),
        box: freePlacement(entry.block, entry.index),
        area: gridPlacement(entry.block, entry.index, entry.parent), model: entry.parent };
    } else return;
    drag.startX = event.clientX;
    drag.startY = event.clientY;
    drag.pointerId = event.pointerId;
    if (drag.parent) {
      drag.matrix = matrixFor(drag.parent);
      drag.origin = drag.matrix.inverse().transformPoint(event);
    }
    workspace.focus({ preventScroll: true });
    workspace.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  workspace.addEventListener("pointermove", event => {
    if (drag?.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    const { kind, parent, origin, node, box, handle, area, model, items } = drag;
    if (kind === "pan") {
      camera.x = drag.x + dx;
      camera.y = drag.y + dy;
      updateCamera();
      return;
    }
    const point = drag.matrix.inverse().transformPoint(event);
    const x = point.x - parent.clientLeft;
    const y = point.y - parent.clientTop;
    const left = origin.x - parent.clientLeft;
    const top = origin.y - parent.clientTop;
    if (kind === "marquee") {
      drag.marker ??= overlay(parent, "marquee");
      showRect(drag.marker, Math.min(x, left), Math.min(y, top), Math.abs(x - left), Math.abs(y - top));
      drag.bounds = { left: Math.min(x, left), right: Math.max(x, left), top: Math.min(y, top), bottom: Math.max(y, top) };
      return;
    }
    if (kind === "freeform") {
      if (handle) {
        let next;
        if (handle === "rotate") {
          const cx = node.offsetLeft + node.offsetWidth / 2;
          const cy = node.offsetTop + node.offsetHeight / 2;
          const angle = Math.atan2(y - cy, x - cx) - Math.atan2(top - cy, left - cx);
          const value = (box.rotation ?? 0) + angle * 180 / Math.PI;
          next = { ...box, rotation: event.shiftKey ? Math.round(value / 15) * 15 : Math.round(value) };
        } else next = resize(box, handle, x - left, y - top);
        const old = drag.initial[0];
        drag.offset ??= [parseFloat(old.host.style.left) - box.x, parseFloat(old.host.style.top) - box.y];
        showRect(node, next.x + drag.offset[0], next.y + drag.offset[1], next.width, next.height);
        node.style.transform = "rotate(" + (next.rotation ?? 0) + "deg)";
        drag.next = next;
      } else {
        drag.boxes ??= drag.initial.map(({ host }) => ({ host, left: host.offsetLeft, top: host.offsetTop,
          right: host.offsetLeft + host.offsetWidth, bottom: host.offsetTop + host.offsetHeight }));
        const boxes = drag.boxes;
        const siblings = childHosts(parent).filter(host => !items.includes(host));
        const tolerance = Math.min(12, 5 / Math.hypot(drag.matrix.a, drag.matrix.b));
        const [mx, vx] = event.shiftKey ? [x - left] : snapAxis(
          anchors(Math.min(...boxes.map(b => b.left)), Math.max(...boxes.map(b => b.right))),
          siblings.flatMap(host => anchors(host.offsetLeft, host.offsetLeft + host.offsetWidth)), x - left, tolerance);
        const [my, vy] = event.shiftKey ? [y - top] : snapAxis(
          anchors(Math.min(...boxes.map(b => b.top)), Math.max(...boxes.map(b => b.bottom))),
          siblings.flatMap(host => anchors(host.offsetTop, host.offsetTop + host.offsetHeight)), y - top, tolerance);
        drag.guides ??= [overlay(parent, "guide"), overlay(parent, "guide")];
        drag.guides[0].hidden = vx === undefined;
        drag.guides[1].hidden = vy === undefined;
        if (vx !== undefined) showRect(drag.guides[0], vx, 0, 0, Math.max(parent.offsetHeight, y + 24));
        if (vy !== undefined) showRect(drag.guides[1], 0, vy, Math.max(parent.offsetWidth, x + 24), 0);
        for (const item of boxes) {
          item.host.style.left = item.left + Math.round(mx) + "px";
          item.host.style.top = item.top + Math.round(my) + "px";
        }
        drag.next = [Math.round(mx), Math.round(my)];
      }
      return;
    }
    if (kind === "grid") {
      const columns = model.columns ?? 2;
      const rows = model.rows ?? 2;
      let column = gridTrack(parent, x, "x");
      let row = gridTrack(parent, y, "y");
      const next = handle
        ? { ...area, columns: clamp(column - area.column + 1, 1, columns - area.column + 1),
          rows: clamp(row - area.row + 1, 1, rows - area.row + 1) }
        : { ...area, column: clamp(area.column + column - gridTrack(parent, left, "x"), 1, columns - area.columns + 1),
          row: clamp(area.row + row - gridTrack(parent, top, "y"), 1, rows - area.rows + 1) };
      node.style.gridColumn = next.column + " / span " + next.columns;
      node.style.gridRow = next.row + " / span " + next.rows;
      drag.next = next;
      return;
    }
    const horizontal = kind === "horizontal-flow";
    const siblings = childHosts(parent).filter(host => !items.includes(host));
    const before = siblings.find(host => horizontal ? x < host.offsetLeft + host.offsetWidth / 2
      : y < host.offsetTop + host.offsetHeight / 2);
    const neighbor = before ?? siblings.at(-1);
    if (!neighbor) return;
    drag.marker ??= overlay(parent, "guide");
    drag.next = { before: before?.dataset.blockId };
    if (horizontal) showRect(drag.marker, neighbor.offsetLeft + (before ? 0 : neighbor.offsetWidth), 0, 0, parent.offsetHeight);
    else showRect(drag.marker, 0, neighbor.offsetTop + (before ? 0 : neighbor.offsetHeight), parent.offsetWidth, 0);
  });

  function end(event, canceled) {
    if (drag?.pointerId !== event.pointerId) return;
    const finished = drag;
    drag = undefined;
    const { kind, id, node, next, marker, guides, initial, parent, bounds, items } = finished;
    marker?.remove();
    guides?.forEach(guide => guide.remove());
    for (const item of initial ?? []) item.host.style.cssText = item.css;
    if (finished.moved) {
      workspace.dataset.gestureClick = "";
      setTimeout(() => delete workspace.dataset.gestureClick, 0);
    }
    if (kind === "pan") {
      workspace.removeAttribute("data-panning");
      if (canceled) { camera.x = finished.x; camera.y = finished.y; updateCamera(); }
      return;
    }
    if (canceled) return;
    if (kind === "marquee") {
      if (!bounds && finished.extend && node) { activate(node.dataset.blockId, true); return; }
      select(bounds ? childHosts(parent).filter(host =>
        host.offsetLeft < bounds.right && host.offsetLeft + host.offsetWidth > bounds.left
        && host.offsetTop < bounds.bottom && host.offsetTop + host.offsetHeight > bounds.top).map(host => host.dataset.blockId) : []);
      return;
    }
    if (!next) {
      if (node && selected().length > 1) activate(id);
      return;
    }
    changeDocument(data => {
      const entry = locate(data.root, id);
      if (kind === "grid" || (kind === "freeform" && finished.handle)) {
        entry.block.placement ??= {};
        entry.block.placement[kind === "grid" ? "grid" : "free"] = next;
        return;
      }
      const ids = new Set(items.map(host => host.dataset.blockId));
      if (kind === "freeform") {
        for (const [index, block] of entry.parent.children.entries()) {
          if (!ids.has(block.id)) continue;
          const box = freePlacement(block, index);
          block.placement ??= {};
          block.placement.free = { ...box, x: box.x + next[0], y: box.y + next[1] };
        }
      } else {
        const moving = entry.parent.children.filter(block => ids.has(block.id));
        const rest = entry.parent.children.filter(block => !ids.has(block.id));
        const index = rest.findIndex(block => block.id === next.before);
        rest.splice(index < 0 ? rest.length : index, 0, ...moving);
        entry.parent.children = rest;
      }
    });
  }
  workspace.addEventListener("pointerup", event => end(event, false));
  workspace.addEventListener("pointercancel", event => end(event, true));
  workspace.addEventListener("lostpointercapture", event => end(event, true));
}
