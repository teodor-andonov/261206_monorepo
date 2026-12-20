import { invariant, record, number, own } from '../core/json.js';
import { Registry } from '../core/registry.js';

function axis(value, path, modes) {
  record(value, path);
  invariant(modes.includes(value.mode), `${path}.mode`, "unsupported sizing mode");
  if (value.mode === "fixed") number(value.value, `${path}.value`, { min: Number.EPSILON });
  else invariant(!own(value, "value"), `${path}.value`, "only fixed sizing has a value");
}

function extent(value, path) {
  record(value, path);
  for (const key of ["x", "y"]) {
    axis(value[key], `${path}.${key}`, ["fixed", "auto", "available", "unbounded"]);
  }
}

function defaultPlacement() {
  return {
    drawOrder: 0,
    size: { x: { mode: "fit" }, y: { mode: "fit" } },
    byLayout: {}
  };
}

function placement(value, path, registry) {
  record(value, path);
  number(value.drawOrder, `${path}.drawOrder`, { integer: true });
  record(value.size, `${path}.size`);
  for (const key of ["x", "y"]) {
    axis(value.size[key], `${path}.size.${key}`, ["fixed", "fit", "fill"]);
  }
  record(value.byLayout, `${path}.byLayout`);
  for (const [id, p] of Object.entries(value.byLayout)) {
    registry.require("layout", id).validatePlacement(p, `${path}.byLayout.${id}`);
  }
}

function spacing(layout, path) {
  for (const key of ["gap", "padding"]) {
    if (own(layout, key)) number(layout[key], `${path}.${key}`, { min: 0 });
  }
  if (own(layout, "align")) {
    invariant(["start", "center", "end", "stretch"].includes(layout.align),
      `${path}.align`, "unsupported alignment");
  }
}

function installSpatial(registry, { layouts = {}, views = {} } = {}) {
  // Model contracts optionally receive their registered visual implementations.
  registry.register("layout", {
    id: "freeform",
    visual: layouts.freeform,
    supportsUnbounded: true,
    validate(layout, path) {
      spacing(layout, path);
    },
    validatePlacement(value, path) {
      record(value, path);
      number(value.x, `${path}.x`);
      number(value.y, `${path}.y`);
      if (own(value, "rotation")) number(value.rotation, `${path}.rotation`);
    },
    validateChild(parent, child, path) {
      invariant(own(child.placement.byLayout, "freeform"), path, "missing freeform placement");
    },
    defaultPlacement() {
      return { x: 0, y: 0 };
    }
  });

  registry.register("layout", {
    id: "flow",
    visual: layouts.flow,
    validate(layout, path) {
      spacing(layout, path);
      invariant(["vertical", "horizontal"].includes(layout.direction),
        `${path}.direction`, "expected vertical or horizontal");
    },
    validatePlacement(value, path) {
      record(value, path);
    },
    validateChild() {},
    defaultPlacement() {
      return {};
    }
  });

  registry.register("layout", {
    id: "grid",
    visual: layouts.grid,
    validate(layout, path) {
      spacing(layout, path);
      for (const key of ["columns", "rows"]) {
        number(layout[key], `${path}.${key}`, { integer: true, min: 1, max: 10000 });
      }
    },
    validatePlacement(value, path) {
      record(value, path);
      for (const key of ["column", "row", "columnSpan", "rowSpan"]) {
        number(value[key], `${path}.${key}`, { integer: true, min: 1, max: 10000 });
      }
    },
    validateChild(parent, child, path) {
      const v = child.placement.byLayout.grid;
      invariant(v, path, "missing grid placement");
      invariant(
        v.column + v.columnSpan - 1 <= parent.layout.columns &&
        v.row + v.rowSpan - 1 <= parent.layout.rows,
        path, "grid span exceeds active grid"
      );
    },
    defaultPlacement() {
      return { column: 1, row: 1, columnSpan: 1, rowSpan: 1 };
    }
  });

  for (const id of ["scroll", "canvas", "paged"]) registry.register("view", { id, visual: views[id] });
  return registry;
}

function makeRegistry(visuals) {
  return installSpatial(new Registry(), visuals);
}

export { axis, extent, defaultPlacement, placement, spacing, installSpatial, makeRegistry };
