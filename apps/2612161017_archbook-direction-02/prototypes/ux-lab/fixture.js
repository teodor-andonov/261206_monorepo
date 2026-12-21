export const copy = structuredClone;
export const pair = (prop = "", op = "is", value = "") => ({ prop, op, value });

const definition = (id, name, inputs, output, operation, parameters = []) =>
  ({ id, name, inputs, output, operation, parameters });
const number = (key, label, value, min, max, step = 1, unit = "") =>
  ({ key, label, type: "number", value, min, max, step, unit });
const text = (key, label, value) => ({ key, label, type: "text", value });
export const definitions = [
  definition("boundary", "Boundary curves", [], "curves", "curves", [
    number("bow", "Facade bow", 2.4, 0, 4, 0.1, "m"),
  ]),
  definition("surface", "Host surface", [["curves", "curves"]], "surface", "surface"),
  definition("grid", "Subdivision grid", [["host", "surface"]], "grid", "grid", [
    number("bays", "Bays", 6, 3, 10), number("floors", "Floors", 3, 1, 5),
  ]),
  definition("cells", "Panel cells", [["grid", "grid"]], "cells", "cells"),
  definition("measure", "Panel analysis", [["cells", "cells"]], "analysis", "analysis", [
    number("limit", "Cold-bent threshold", 85, 26, 150, 1, "mm"),
  ]),
  definition("assembly", "Panel assembly", [["analysis", "analysis"]], "panels", "panels", [
    number("joint", "Joint width", 32, 10, 350, 1, "mm"),
  ]),
  definition("frame", "Mullions and transoms", [["grid", "grid"]], "frame", "frame", [
    number("profile", "Profile width", 75, 30, 220, 1, "mm"),
  ]),
  definition("anchors", "Perimeter anchors", [["frame", "frame"], ["cells", "cells"]], "anchors", "anchors"),
  definition("check", "Clearance check", [["panels", "panels"], ["frame", "frame"]], "checks", "checks", [
    number("clearance", "Required clearance", 125, 5, 250, 1, "mm"),
  ]),
  definition("detail", "Detail extraction", [["panels", "panels"], ["anchors", "anchors"]], "details", "details"),
  definition("drawing", "Drawing generator", [["panels", "panels"], ["frame", "frame"], ["analysis", "analysis"], ["details", "details"]], "sheets", "sheets"),
  definition("shade", "Solar screen", [["panels", "panels"]], "screen", "screen"),
];
export const connectors = [
  ["boundary", {}], ["surface", { curves: "boundary" }], ["grid", { host: "surface" }],
  ["cells", { grid: "grid" }], ["measure", { cells: "cells" }],
  ["assembly", { analysis: "measure" }], ["frame", { grid: "grid" }],
  ["anchors", { frame: "frame", cells: "cells" }], ["check", { panels: "assembly", frame: "frame" }],
  ["detail", { panels: "assembly", anchors: "anchors" }],
  ["drawing", { panels: "assembly", frame: "frame", analysis: "measure", details: "detail" }],
];

export function newInstance(def, id, inputs = {}, name = def.name, planned = false) {
  return {
    id, name, def: def.id, inputs, inputQueries: {}, outputQuery: pair(), authoredByResult: {}, planned,
    values: Object.fromEntries(def.parameters.map(field => [field.key, field.value])),
  };
}

export const properties = {
  Kind: { values: ["Boundary", "Surface", "Grid", "Cell", "Analysis", "Panel", "Frame", "Anchor", "Detail", "Screen"] },
  Class: { values: ["Flat", "Cold bent", "Formed"] },
  Material: { values: ["Glazing", "Opaque"] },
  Variant: { values: ["Primary", "Option"] },
  Floor: { unit: "", numeric: true },
  Bay: { unit: "", numeric: true },
  Area: { unit: "m²", numeric: true },
  Deviation: { unit: "mm", numeric: true },
  Mark: { text: true },
};

export const presets = [
  { id: "assembly", name: "Final assembly", tab: "Model", query: pair("Variant", "is", "Primary"), group: "Floor", nested: "", sort: "Bay", columns: "Material" },
  { id: "intermediate", name: "Intermediate results", tab: "Model", query: pair("Kind", "is not", "Panel"), group: "Kind", nested: "", sort: "Name", columns: "" },
  { id: "cold", name: "Cold-bent panels", tab: "Model", query: pair("Class", "is", "Cold bent"), group: "Floor", nested: "", sort: "Bay", columns: "Deviation" },
  { id: "analysis", name: "Planarity by floor", tab: "Model", query: pair("Kind", "is", "Panel"), group: "Class", nested: "Floor", sort: "Deviation", columns: "Deviation" },
];
export const defaultBrowse = { tab: "All", query: pair(), group: "", nested: "", sort: "Name", columns: "" };

const view = (id, name, projection, yaw, pitch, scale, target = [0, 5.4, 0]) =>
  ({ id, name, projection, yaw, pitch, scale, target, distance: 36, fov: 38 });
export const views = [
  view("perspective", "Facade perspective", "Perspective", -24, 13, 31),
  view("elevation", "South elevation", "Orthographic", 0, 0, 26),
  view("detail", "Bay 4 detail", "Orthographic", -16, 9, 8.5, [2, 5.4, 2.1]),
];
export const newLens = (name = "New Lens", query = pair()) =>
  ({ id: crypto.randomUUID(), name, query, enabled: true, mode: "Fixed", property: "Colour",
    color: "#4b83a2", visible: true, opacity: 0.6, lineWeight: 1, mapping: "Class", min: 0, max: 110, refs: [] });
const lens = (id, name, query, values) => ({ ...newLens(name, query), ...values, id });
const scene = (id, name, kinds, values = {}) => ({
  id, name, kinds, background: "#e4e6e8", panel: "#819ba8", frame: "#46515a",
  edges: "#47545d", showEdges: true, opacity: 1, lineWeight: 0.8, shading: true, preset: "", ...values,
  lenses: [lens("options", "Hide option panels", pair("Variant", "is", "Option"), { property: "Visibility", visible: false }), ...(values.lenses ?? [])],
});
export const scenes = [
  scene("assembly", "Shaded assembly", ["Panel", "Frame", "Anchor"]),
  scene("technical", "Technical linework", ["Panel", "Frame"], {
    background: "#ffffff", panel: "#ffffff", frame: "#d4d8da", edges: "#31373b", shading: false,
  }),
  scene("class", "Panel classification", ["Panel", "Frame"], {
    background: "#f1f1ef", shading: false, lenses: [
      lens("class", "Panel class", pair("Kind", "is", "Panel"), { mode: "Categorical", mapping: "Class" }),
      lens("opaque", "Opaque panel outline", pair("Material", "is", "Opaque"), { property: "Line weight", lineWeight: 1.6 }),
    ],
  }),
  scene("planarity", "Planarity deviation", ["Panel", "Frame"], {
    background: "#f1f1ef", shading: false, lenses: [
      lens("deviation", "Deviation (mm)", pair("Kind", "is", "Panel"), { mode: "Numeric", mapping: "Deviation" }),
    ],
  }),
  scene("study", "Construction study", ["Boundary", "Surface", "Grid", "Cell"]),
];

const element = (id, name, type, x, y, w, h, extra = {}) =>
  ({ id, name, type, values: { x, y, w, h, ...extra } });
export const sheets = [
  { id: "overview", name: "South elevation", code: "A-101", subtitle: "Bay rhythm and panel assembly", elements: [
    element("title", "Sheet title", "Title", 6, 6, 88, 8, { text: "South elevation" }),
    element("drawing", "Facade elevation", "Representation", 6, 23, 88, 53, { view: "elevation", scene: "technical", scale: 100 }),
    element("note", "Elevation note", "Annotation", 6, 80, 82, 6, { text: "Vertical grid and floor divisions shown at panel joints." }),
  ] },
  { id: "analysis", name: "Panel rationalisation", code: "A-201", subtitle: "Panel classification and measured planarity", elements: [
    element("title", "Sheet title", "Title", 6, 6, 88, 8, { text: "Panel rationalisation" }),
    element("classification", "Classification elevation", "Representation", 6, 24, 63, 54, { view: "elevation", scene: "class", scale: 100 }),
    element("legend", "Panel class legend", "Legend", 72, 24, 22, 54, { scene: "class" }),
    element("note", "Classification note", "Annotation", 6, 81, 87, 7, { text: "Class derived from the corner-to-plane deviation of each panel." }),
  ] },
  { id: "detail", name: "Typical panel joint", code: "A-401", subtitle: "Glazed assembly at vertical mullion", elements: [
    element("title", "Sheet title", "Title", 6, 6, 88, 8, { text: "Typical panel joint" }),
    element("section", "Mullion section", "Section", 7, 23, 53, 59),
    element("detail", "Bay 4 model detail", "Representation", 64, 23, 30, 43, { view: "detail", scene: "technical", scale: 20 }),
    element("note", "Assembly note", "Annotation", 64, 70, 30, 15, { text: "Glazing cassette, cover cap and aluminium mullion shown diagrammatically." }),
  ] },
  { id: "schedule", name: "Panel schedule", code: "A-601", subtitle: "Panel areas, materials and deviations", elements: [
    element("title", "Sheet title", "Title", 6, 6, 88, 8, { text: "Panel schedule" }),
    element("table", "Computed panel schedule", "Schedule", 6, 23, 88, 66),
  ] },
];
export const elementFields = [
  number("x", "Position X", 0, 0, 100, 1, "%"), number("y", "Position Y", 0, 0, 100, 1, "%"),
  number("w", "Width", 0, 1, 100, 1, "%"), number("h", "Height", 0, 1, 100, 1, "%"),
  number("scale", "Scale denominator", 100, 10, 500), text("text", "Text", ""),
];

export function createProject() {
  const nodes = connectors.map(([id, inputs]) => newInstance(definitions.find(d => d.id === id), id, inputs));
  const linked = newInstance(definitions.find(d => d.id === "assembly"), "options", { analysis: "measure" }, "Panel option · linked");
  linked.outputQuery = pair("Material", "is", "Opaque");
  nodes.push(linked, newInstance(definitions.find(d => d.id === "shade"), "screen", { panels: "assembly" }, "Solar screen", true));
  return { definitions: copy(definitions), nodes, views: copy(views), scenes: copy(scenes),
    presets: copy(presets), sheets: copy(sheets), defaultView: "perspective", defaultScene: "assembly" };
}
