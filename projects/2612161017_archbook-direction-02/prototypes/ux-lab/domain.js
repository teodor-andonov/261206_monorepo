import { copy, properties } from "./fixture.js";

export function matches(object, query) {
  if (!query?.prop) return true;
  const value = object.props[query.prop];
  if (query.op === "missing") return value == null;
  if (value == null) return false;
  const numeric = properties[query.prop]?.numeric;
  const wanted = numeric ? Number(query.value) : query.value;
  if (numeric && (query.value === "" || !Number.isFinite(wanted))) return false;
  switch (query.op) {
    case "is": return value === wanted;
    case "is not": return value !== wanted;
    case "contains": return String(value).toLowerCase().includes(String(wanted).toLowerCase());
    case "≥": return value >= wanted;
    case "≤": return value <= wanted;
    default: return true;
  }
}

export const plus = (a, b) => a.map((n, i) => n + b[i]);
export const minus = (a, b) => a.map((n, i) => n - b[i]);
export const times = (a, n) => a.map(x => x * n);
export const dot = (a, b) => a.reduce((sum, n, i) => sum + n * b[i], 0);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = a => Math.hypot(...a);
export const center = points => times(points.reduce(plus, [0, 0, 0]), 1 / points.length);
const round = (value, precision = 1) => Number(value.toFixed(precision));
const point = (u, v, bow) => [
  24 * (u - 0.5) + v * 0.24 * Math.sin(u * Math.PI),
  10.8 * v,
  bow * (1 - (u * 2 - 1) ** 2) + 0.65 * v * Math.sin((u - 0.5) * Math.PI),
];
const patch = (u, v, du, dv, bow) =>
  [point(u, v, bow), point(u + du, v, bow), point(u + du, v + dv, bow), point(u, v + dv, bow)];
const face = points => ({ points });
const line = points => ({ points, line: true });
const along = (getPoint, count = 18) => Array.from({ length: count + 1 }, (_, i) => getPoint(i / count));
const byId = (list, id) => list.find(item => item.id === id);
const triArea = (a, b, c) => length(cross(minus(b, a), minus(c, a))) / 2;

export function runtime(project) {
  const results = new Map();
  const states = new Map();
  const node = id => byId(project.nodes, id);
  const def = instance => byId(project.definitions, instance?.def);
  const output = id => results.get(id)?.objects ?? [];
  const dependencies = id => Object.values(node(id)?.inputs ?? {}).filter(Boolean);
  const walk = (roots, neighbors) => {
    const visited = new Set();
    function visit(id) {
      if (visited.has(id)) return;
      visited.add(id);
      neighbors(id).forEach(visit);
    }
    roots.forEach(visit);
    return visited;
  };
  const upstream = id => walk([id], dependencies);
  const downstream = roots => walk(roots, id => project.nodes.filter(n => dependencies(n.id).includes(id)).map(n => n.id));
  const input = (id, role) => output(node(id)?.inputs[role]).filter(o => matches(o, node(id)?.inputQueries[role]));
  const all = () => project.nodes.flatMap(n => output(n.id));
  const status = id => node(id)?.planned ? "planned" : states.get(id) ?? "stale";
  const validConnection = (from, to, role) => {
    const expected = def(node(to))?.inputs.find(([key]) => key === role)?.[1];
    if (!node(from) || !expected) return "A component or input is missing.";
    if (upstream(from).has(to)) return "That connection would create a cycle.";
    if (def(node(from)).output !== expected) return "This input requires " + expected + ".";
    return "";
  };
  function invalidate(ids) {
    const affected = downstream(ids);
    for (const id of affected) states.set(id, "stale");
    return affected;
  }

  function calculate(n) {
    const d = def(n);
    const received = role => input(n.id, role);
    const required = role => {
      const objects = received(role);
      if (!objects.length) throw Error("The " + role + " input has no matching results.");
      return objects;
    };
    const inherited = Object.assign({}, ...dependencies(n.id).map(id => results.get(id)?.settings));
    const settings = { ...inherited, ...n.values };
    const { bow = 2.4, bays = 6, floors = 3, limit = 85, joint = 32, profile = 75 } = settings;
    const objects = [];
    function add(key, name, kind, geometry, props = {}, data = {}) {
      objects.push({ id: n.id + "/" + key, key, owner: n.id, name,
        props: { ...props, Kind: kind }, geometry, ...data });
    }
    function addCells(kind, make) {
      for (let floor = 0; floor < floors; floor++) {
        for (let bay = 0; bay < bays; bay++) {
          const key = (floor + 1) + "." + (bay + 1);
          const u = bay / bays, v = floor / floors;
          const points = patch(u, v, 1 / bays, 1 / floors, bow);
          make(key, { Floor: floor + 1, Bay: bay + 1 }, { u, v, points }, kind);
        }
      }
    }
    switch (d.operation) {
      case "curves":
        for (const [i, name] of ["Sill boundary", "Head boundary"].entries()) {
          add(String(i), name, "Boundary", [line(along(u => point(u, i, bow)))]);
        }
        break;
      case "surface": {
        required("curves");
        const faces = along(u => u, 24).slice(0, 24).map(u => face(patch(u, 0, 1 / 24, 1, bow)));
        add("host", "Curved host surface", "Surface", faces);
        break;
      }
      case "grid":
        required("host");
        for (let i = 0; i <= bays; i++) {
          add("v" + i, "Bay grid " + (i + 1), "Grid", [line(along(v => point(i / bays, v, bow), 2))], { Bay: i + 1 });
        }
        for (let i = 0; i <= floors; i++) {
          add("h" + i, "Floor grid " + (i + 1), "Grid", [line(along(u => point(u, i / floors, bow)))], { Floor: i + 1 });
        }
        break;
      case "cells":
        required("grid");
        addCells("Cell", (key, props, data, kind) => add(key, "Cell " + key, kind, [face(data.points)], props, data));
        break;
      case "analysis":
        for (const cell of required("cells")) {
          const [a, b, c, dPoint] = cell.points;
          const normal = cross(minus(b, a), minus(dPoint, a));
          const deviation = Math.abs(dot(minus(c, a), normal)) / length(normal) * 1000;
          const classification = deviation <= 25 ? "Flat" : deviation <= limit ? "Cold bent" : "Formed";
          const area = triArea(a, b, c) + triArea(a, c, dPoint);
          add(cell.key, "Analysis " + cell.key, "Analysis", cell.geometry, {
            ...cell.props, Area: round(area, 2), Deviation: round(deviation), Class: classification,
            Material: cell.props.Floor === 1 && cell.props.Bay % 2 === 0 ? "Opaque" : "Glazing",
          }, { u: cell.u, v: cell.v, points: cell.points });
        }
        break;
      case "panels":
        for (const item of required("analysis")) {
          const du = joint / 1000 / 24, dv = joint / 1000 / 10.8;
          const points = patch(item.u + du, item.v + dv, 1 / bays - 2 * du, 1 / floors - 2 * dv, bow)
            .map(p => plus(p, [0, 0, 0.045]));
          const back = points.map(p => plus(p, [0, 0, -0.14]));
          const sides = points.map((p, i) => face([p, points[(i + 1) % 4], back[(i + 1) % 4], back[i]]));
          const mark = n.authoredByResult[item.key]?.Mark ?? "P-" + item.key;
          add(item.key, mark, "Panel", [face(points), face(back), ...sides],
            { ...item.props, Mark: mark, Variant: n.id === "assembly" ? "Primary" : "Option" }, { points, u: item.u, v: item.v });
        }
        break;
      case "frame": {
        const grid = required("grid");
        for (const g of grid) {
          const width = profile / 2000;
          const directions = g.key.startsWith("v") ? [width, 0, 0] : [0, width, 0];
          const pts = g.geometry[0].points.map(p => plus(p, [0, 0, 0.01]));
          const strips = pts.slice(1).map((p, i) => face([
            minus(pts[i], directions), minus(p, directions), plus(p, directions), plus(pts[i], directions),
          ]));
          add(g.key, (g.key.startsWith("v") ? "Mullion " : "Transom ") + (Number(g.key.slice(1)) + 1),
            "Frame", strips, g.props);
        }
        break;
      }
      case "anchors":
        required("frame");
        for (const cell of required("cells").filter(o => o.props.Bay === 1 || o.props.Bay === bays)) {
          const p = plus(cell.points[cell.props.Bay === 1 ? 0 : 1], [0, 0.1, 0.16]);
          add(cell.key, "Anchor " + cell.key, "Anchor",
            [face([plus(p, [-0.12, -0.1, 0]), plus(p, [0.12, -0.1, 0]), plus(p, [0.12, 0.1, 0]), plus(p, [-0.12, 0.1, 0])])],
            { Floor: cell.props.Floor, Bay: cell.props.Bay });
        }
        break;
      case "checks":
        required("panels");
        required("frame");
        if (settings.clearance > 100) throw Error("Requested clearance exceeds the available 100 mm.");
        break;
      case "details": {
        const panels = required("panels");
        required("anchors");
        const sample = panels.find(o => o.props.Bay === 4 && o.props.Floor === 2) ?? panels[0];
        add("joint", "Typical glazed joint", "Detail", [line([...sample.points, sample.points[0]])]);
        break;
      }
      case "sheets":
        for (const role of ["analysis", "details"]) required(role);
        return { settings, objects, drawing: { objects: [...required("panels"), ...required("frame")],
          joint: results.get(n.inputs.panels)?.settings.joint, profile: results.get(n.inputs.frame)?.settings.profile } };
      case "screen":
        for (const panel of required("panels")) {
          const pts = panel.points.map(p => plus(p, [0, 0, 0.45]));
          add(panel.key, "Screen " + panel.key, "Screen", [line([pts[0], pts[2]]), line([pts[1], pts[3]])], panel.props);
        }
        break;
    }
    return { settings, objects: objects.filter(object => matches(object, n.outputQuery)) };
  }

  function evaluate(ids, force = false) {
    const evaluated = new Set();
    function run(id) {
      if (evaluated.has(id) || !node(id) || node(id).planned) return;
      evaluated.add(id);
      const instance = node(id);
      const missing = def(instance).inputs.some(([role]) => !instance.inputs[role] || !node(instance.inputs[role]));
      dependencies(id).forEach(run);
      if (missing || dependencies(id).some(parent => status(parent) !== "ready")) {
        states.set(id, "blocked");
        return;
      }
      if (!force && status(id) === "ready") return;
      try {
        results.set(id, calculate(instance));
        states.set(id, "ready");
      } catch (error) {
        results.set(id, { ...results.get(id), error: error.message });
        states.set(id, "error");
      }
    }
    ids.forEach(run);
    return [...evaluated];
  }
  function error(id) {
    if (status(id) === "blocked") {
      const missing = def(node(id))?.inputs.find(([role]) => !node(node(id).inputs[role]));
      return missing ? "Connect the " + missing[0] + " input." : "One or more prerequisites are unavailable.";
    }
    return status(id) === "error" ? results.get(id)?.error : "";
  }
  const drawing = id => results.get(id)?.drawing;
  return { node, def, output, input, all, dependencies, upstream, downstream, status, validConnection, invalidate, evaluate, error, drawing };
}

const palette = ["#6096a5", "#e1af59", "#b96d5c", "#779269", "#9280b2", "#6b93bf"];
const missingColor = "#929393";
const colorFor = (prop, value) => {
  if (value == null) return missingColor;
  const known = properties[prop]?.values?.indexOf(value) ?? -1;
  const hash = Array.from(String(value)).reduce((a, c) => (31 * a + c.codePointAt(0)) >>> 0, 0);
  return palette[(known >= 0 ? known : hash) % palette.length];
};
const ramp = t => {
  const low = [73, 134, 172], high = [183, 85, 57];
  return "rgb(" + low.map((n, i) => Math.round(n + (high[i] - n) * t)).join(",") + ")";
};
export const lensMatches = (object, lens) =>
  (!lens.refs?.length || lens.refs.includes(object.id)) && matches(object, lens.query);

export function appearance(object, scene) {
  const kind = object.props.Kind;
  const base = { visible: scene.kinds.includes(kind), opacity: scene.opacity, weight: scene.lineWeight,
    fill: ({ Panel: object.props.Material === "Opaque" && scene.shading ? "#b8a99a" : scene.panel,
      Frame: scene.frame, Anchor: "#766d5f", Cell: "#a4aeac", Analysis: "#aeb9bf", Surface: "#b3c3c7" })[kind] ?? scene.panel,
    stroke: scene.edges, edges: scene.showEdges, shade: scene.shading };
  for (const lens of scene.lenses) {
    if (!lens.enabled || !lensMatches(object, lens)) continue;
    const value = object.props[lens.mapping];
    if (lens.mode === "Categorical") {
      base.fill = colorFor(lens.mapping, value);
      base.colorLens = lens.id;
    }
    else if (lens.mode === "Numeric") {
      base.fill = typeof value === "number"
        ? ramp(Math.max(0, Math.min(1, (value - lens.min) / Math.max(0.001, lens.max - lens.min)))) : missingColor;
      base.colorLens = lens.id;
    }
    else if (lens.property === "Visibility") base.visible = lens.visible;
    else if (lens.property === "Opacity") base.opacity = lens.opacity;
    else if (lens.property === "Line weight") base.weight = lens.lineWeight;
    else {
      base.fill = lens.color;
      base.colorLens = lens.id;
    }
  }
  if (scene.presetQuery && !matches(object, scene.presetQuery)) base.visible = false;
  return base;
}

export function legend(scene, objects) {
  const groups = [];
  for (const lens of scene.lenses.filter(l => l.enabled && l.mode !== "Fixed")) {
    const found = objects.filter(o => {
      const style = appearance(o, scene);
      return style.visible && style.colorLens === lens.id;
    });
    if (lens.mode === "Numeric") {
      const unit = properties[lens.mapping]?.unit ?? "";
      const missing = found.filter(o => o.props[lens.mapping] == null).length;
      groups.push({ name: lens.name, gradient: true, range: [lens.min, lens.max], unit,
        count: found.length - missing, missing });
    } else {
      const counts = new Map();
      found.forEach(o => {
        const value = o.props[lens.mapping];
        counts.set(value, (counts.get(value) ?? 0) + 1);
      });
      const entries = [...counts].sort(([a], [b]) => String(a).localeCompare(String(b)))
        .map(([value, count]) => ({ label: value ?? "Missing", count, color: colorFor(lens.mapping, value) }));
      groups.push({ name: lens.name, entries });
    }
  }
  return groups;
}

export function duplicateDefinition(project, definition, name) {
  const duplicated = { ...copy(definition), id: crypto.randomUUID(), name };
  project.definitions.push(duplicated);
  return duplicated.id;
}
