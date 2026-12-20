import { invariant, copyJson } from '../core/json.js';

function spatialOrder(children, type) {
  if (type === "flow") return [...children];
  const coordinate = b => {
    const p = b.placement.byLayout[type];
    return type === "grid" ? [p.row,p.column] : [p.y,p.x];
  };
  return children.map((b,i)=>({b,i,xy:coordinate(b)}))
    .sort((a,b)=>a.xy[0]-b.xy[0] || a.xy[1]-b.xy[1] || a.i-b.i).map(x=>x.b);
}

// Conversion is one ordinary transaction. It never changes content or resource IDs.
function convertLayout(tx, id, requested, { gap = 16, columns = 3, measured = {} } = {}) {
  const container = tx.block(id);
  invariant(container.kind === "container", id, "layout conversion requires a container");
  const old = container.layout.type, next = requested.type;
  invariant(["freeform","flow","grid"].includes(next), id, "unsupported conversion");
  const warnings = [];
  const children = old === next ? [...container.children] : spatialOrder(container.children, old);
  const layout = copyJson(requested);
  layout.gap ??= container.layout.gap ?? gap;
  layout.padding ??= container.layout.padding ?? 0;
  if (next === "flow") layout.direction ??= "vertical";
  if (next === "grid") {
    layout.columns ??= columns;
    layout.rows ??= Math.max(1, Math.ceil(children.length / layout.columns));
    invariant(Number.isSafeInteger(layout.columns) && layout.columns > 0 && Number.isSafeInteger(layout.rows) && layout.rows > 0,
      id, "invalid grid conversion dimensions");
    if (layout.rows*layout.columns < children.length) warnings.push("Grid has fewer cells than blocks; remaining blocks share the last cell.");
  }
  let cursor = 0, approximated = false;
  children.forEach((child,i)=>{
    const slots = child.placement.byLayout;
    if (next === "grid") {
      const p = slots.grid;
      if (p && p.column+p.columnSpan-1 <= layout.columns && p.row+p.rowSpan-1 <= layout.rows) return;
      const cell = Math.min(i, layout.columns*layout.rows-1);
      slots.grid = { column: cell%layout.columns+1, row: Math.floor(cell/layout.columns)+1, columnSpan:1, rowSpan:1 };
      approximated = true;
    } else if (next === "freeform") {
      if (!slots.freeform) {
        const m = measured[child.id];
        slots.freeform = m && Number.isFinite(m.x) && Number.isFinite(m.y)
          ? {x:m.x,y:m.y} : {x:0,y:cursor};
        cursor += (m && Number.isFinite(m.height) && m.height>0 ? m.height : 120) + gap;
        approximated = true;
      }
    } else {
      slots.flow ??= {};
    }
  });
  if (next !== "freeform") for (const key of ["x","y"]) {
    if (container.extent[key].mode === "unbounded") {
      container.extent[key] = { mode: "auto" };
      warnings.push("Unbounded " + key.toUpperCase() + " extent converted to content-driven sizing.");
    }
  }
  if (old !== next) {
    if (old !== "flow") warnings.push("Structural sequence follows spatial row-major order; previous layout coordinates are retained.");
    if (next === "flow") warnings.push("Flow does not preserve overlap or explicit spatial placement.");
  }
  if (approximated) warnings.push("New placements are approximations; valid remembered placements are reused.");
  container.layout = layout;
  container.children = children;
  return warnings;
}
function changeExtent(tx, id, extent) {
  const block=tx.block(id);
  invariant(block.kind==="container", id, "extent requires a container");
  block.extent=copyJson(extent);
}

export { spatialOrder, convertLayout, changeExtent };
