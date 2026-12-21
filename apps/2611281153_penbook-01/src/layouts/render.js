import { px, safeColor, safeBorder } from '../render/style.js';

// The parent allocates the outer block; the container resolves its own extent inside it.
// A definite available axis is inherited only through an explicit allocation.
function axisAllocation(axis, parentDefinite, isRoot = false) {
  if (isRoot) return { css: "100%", definite: parentDefinite };
  if (axis.mode === "fixed") return { css: px(axis.value), definite: true };
  if (axis.mode === "fill" && parentDefinite) return { css: "100%", definite: true };
  return { css: "max-content", definite: false };
}

function resolveExtent(axis, allocation, isRoot = false) {
  if (axis.mode === "fixed") return { css: px(axis.value), definite: true };
  if (axis.mode === "available" && allocation.definite) return { css: "100%", definite: true };
  return { css: "max-content", definite: false };
}

function childBox(child, parent, context) {
  const p = child.placement;
  const x = axisAllocation(p.size.x, context.definite.x);
  const y = axisAllocation(p.size.y, context.definite.y);
  return {
    allocation: { x, y },
    styles: {
      position: "relative", minWidth: "0", minHeight: "0",
      width: x.css, height: y.css, zIndex: String(p.drawOrder),
      maxWidth: p.size.x.mode === "fit" && context.definite.x && parent.layout.type !== "freeform" ? "100%" : "none",
      display: child.common.visible === false ? "none" : "block"
    }
  };
}

function containerBox(block, allocation, isRoot) {
  const x = resolveExtent(block.extent.x, allocation.x, isRoot);
  const y = resolveExtent(block.extent.y, allocation.y, isRoot);
  return {
    definite: { x: x.definite, y: y.definite },
    styles: {
      width: x.css, height: y.css, minWidth: "0", minHeight: "0",
      boxSizing: "border-box", position: "relative", isolation: "isolate",
      backgroundColor: safeColor(block.appearance.background),
      border: safeBorder(block.appearance.border),
      overflow: block.appearance.clip ? "hidden" : "visible"
    }
  };
}

function alignCSS(value) {
  return ({ start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" })[value] || "flex-start";
}
function flowContainer(block) {
  const l = block.layout;
  return { display: "flex", flexDirection: l.direction === "horizontal" ? "row" : "column",
    gap: px(l.gap || 0), padding: px(l.padding || 0), alignItems: alignCSS(l.align) };
}
function flowChild(child, parent, context) {
  const box = childBox(child, parent, context);
  const main = parent.layout.direction === "horizontal" ? "x" : "y";
  const cross = main === "x" ? "y" : "x";
  const p = child.placement.size;
  const dim = main === "x" ? "width" : "height";
  const crossDim = cross === "x" ? "width" : "height";
  if (p[main].mode === "fill" && context.definite[main]) {
    box.styles[dim] = "0px";
    box.styles.flex = "1 1 0px";
  } else {
    box.styles.flex = "0 0 auto";
  }
  if (p[cross].mode === "fill" && context.definite[cross]) {
    box.styles[crossDim] = "auto";
    box.styles.alignSelf = "stretch";
  } else if (p[cross].mode === "fit") {
    // Explicit fit beats stretch; alignment controls position, not authored size.
    if (parent.layout.align === "stretch") box.styles.alignSelf = "flex-start";
  }
  return box;
}

function gridContainer(block, context) {
  const l = block.layout;
  return {
    display: "grid", gap: px(l.gap || 0), padding: px(l.padding || 0),
    gridTemplateColumns: "repeat(" + l.columns + ", " + "minmax(0,1fr)" + ")",
    gridTemplateRows: "repeat(" + l.rows + ", " + "minmax(0,1fr)" + ")",
    alignItems: l.align === "center" ? "center" : l.align === "end" ? "end" : "start",
    justifyItems: l.align === "center" ? "center" : l.align === "end" ? "end" : "start"
  };
}
function gridChild(child, parent, context) {
  const box = childBox(child, parent, context), p = child.placement.byLayout.grid;
  box.styles.gridColumn = p.column + " / span " + p.columnSpan;
  box.styles.gridRow = p.row + " / span " + p.rowSpan;
  for (const [key, dim, align] of [["x","width","justifySelf"],["y","height","alignSelf"]]) {
    if (child.placement.size[key].mode === "fill" && context.definite[key]) {
      box.styles[dim] = "auto";
      box.styles[align] = "stretch";
    }
  }
  return box;
}

function freeContainer() {
  return { display: "block", padding: "0px" };
}
function freeChild(child, parent, context) {
  const box = childBox(child, parent, context);
  const p = child.placement.byLayout.freeform;
  const pad = parent.layout.padding || 0;
  const origin = context.origin || { x: 0, y: 0 };
  box.styles.position = "absolute";
  box.styles.left = px(p.x - origin.x + pad);
  box.styles.top = px(p.y - origin.y + pad);
  if (p.rotation) {
    box.styles.transform = "rotate(" + p.rotation + "deg)";
    box.styles.transformOrigin = "0 0";
  }
  for (const [key, dim] of [["x","width"],["y","height"]]) {
    if (child.placement.size[key].mode === "fill" && context.definite[key]) {
      box.styles[dim] = "max(0px, calc(100% - " + px(2 * pad) + "))";
    }
  }
  return box;
}

// Include the origin and each visible direct child's untransformed logical size.
// Rotation expands bounds using the same top-left origin as CSS.
function freeBounds(items, definite, padding = 0) {
  let minX = 0, minY = 0, maxX = 0, maxY = 0;
  for (const item of items) {
    if (item.visible === false) continue;
    const angle = (item.rotation || 0) * Math.PI / 180;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const [x,y] of [[0,0],[item.width,0],[0,item.height],[item.width,item.height]]) {
      const px = item.x + x*c - y*s, py = item.y + x*s + y*c;
      minX = Math.min(minX,px); minY = Math.min(minY,py);
      maxX = Math.max(maxX,px); maxY = Math.max(maxY,py);
    }
  }
  const x = definite.x ? 0 : Math.floor(minX);
  const y = definite.y ? 0 : Math.floor(minY);
  return { x, y, width: Math.max(1, Math.ceil(maxX - x + 2*padding)),
    height: Math.max(1, Math.ceil(maxY - y + 2*padding)) };
}

const layoutVisuals = {
  freeform: { container: freeContainer, child: freeChild, bounds: freeBounds },
  flow: { container: flowContainer, child: flowChild },
  grid: { container: gridContainer, child: gridChild }
};

export { axisAllocation, resolveExtent, childBox, containerBox, freeBounds, layoutVisuals };
