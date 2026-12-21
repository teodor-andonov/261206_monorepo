import { appearance, center, cross, dot, length, legend, minus, plus, times } from "./domain.js";
import { copy } from "./fixture.js";
import { bar, btn, h, note, select, svg } from "./ui.js";

const radians = degrees => degrees * Math.PI / 180;
function camera(view, width, height) {
  const yaw = radians(view.yaw), pitch = radians(view.pitch);
  const normal = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const up = [-Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), -Math.cos(yaw) * Math.sin(pitch)];
  const pixels = Math.min(width, height * 1.85) / view.scale;
  const fovFactor = Math.tan(radians(19)) / Math.tan(radians(view.fov / 2));
  function project(point) {
    const p = minus(point, view.target);
    const depth = dot(p, normal);
    const perspective = view.projection === "Perspective" ? fovFactor * view.distance / Math.max(2, view.distance - depth) : 1;
    return [width / 2 + dot(p, right) * pixels * perspective,
      height / 2 - dot(p, up) * pixels * perspective, depth];
  }
  return { project, right, up, pixels };
}
const kindColor = { Boundary: "#a77452", Grid: "#547a89", Detail: "#986753", Screen: "#67775b" };
const coord = p => p.slice(0, 2).map(n => n.toFixed(1)).join(",");
const pointsString = points => points.map(coord).join(" ");
function faceColor(shape, style) {
  if (shape.line) return "none";
  if (!style.shade || style.colorLens) return style.fill;
  const [a, b, c] = shape.points;
  const normal = cross(minus(b, a), minus(c, a));
  const lit = Math.abs(dot(normal, [-0.38, 0.5, 0.78])) / Math.max(0.0001, length(normal));
  return "color-mix(in srgb, " + style.fill + " " + Math.round(72 + lit * 28) + "%, #27333b)";
}

export function renderGeometry(host, view, scene, objects, options = {}) {
  const { width = 760, height = 360, selected = new Set(), interactive, construction = false } = options;
  const { project } = camera(view, width, height);
  const drawing = svg("svg", { viewBox: [0, 0, width, height].join(" "), class: "geometry", "aria-label": "Facade representation" });
  drawing.style.background = scene.background;
  if (construction) {
    const ground = svg("g", { class: "ground", "pointer-events": "none" });
    for (let coordinate = -20; coordinate <= 20; coordinate += 2) {
      for (const [a, b] of [[[coordinate, -0.25, -10], [coordinate, -0.25, 10]], [[-20, -0.25, coordinate], [20, -0.25, coordinate]]]) {
        ground.append(svg("polyline", { points: pointsString([project(a), project(b)]), opacity: coordinate === 0 ? 0.26 : 0.12 }));
      }
    }
    drawing.append(ground);
  }
  const faces = [];
  for (const o of objects) {
    const style = appearance(o, scene);
    if (options.visibility ? !options.visibility(o.id) : !style.visible) continue;
    for (const [i, shape] of o.geometry.entries()) {
      const projected = shape.points.map(project);
      faces.push({ o, shape, projected, style, i, depth: projected.reduce((sum, p) => sum + p[2], 0) / projected.length });
    }
  }
  const selectedOutlines = [];
  faces.sort((a, b) => a.depth - b.depth).forEach(({ o, shape, projected, style, i }) => {
    const picked = selected.has(o.id);
    const fill = faceColor(shape, style);
    const edge = shape.line ? kindColor[o.props.Kind] ?? style.stroke : style.edges ? style.stroke : "none";
    const strokeWidth = (shape.line ? Math.max(1.1, style.weight) : style.weight).toFixed(2);
    const node = svg(shape.line ? "polyline" : "polygon", { points: pointsString(projected), fill, stroke: edge,
      "stroke-width": strokeWidth, opacity: style.opacity, "stroke-linejoin": "round",
      "data-object": o.id, class: "drawn-object", "data-kind": o.props.Kind,
      "data-selected": String(picked) });
    if (interactive) {
      node.append(svg("title", {}, o.name));
      if (!i) {
        node.setAttribute("tabindex", "0");
        node.setAttribute("aria-label", o.name);
        node.setAttribute("role", "button");
      }
    }
    drawing.append(node);
    if (picked && (!i || shape.line)) selectedOutlines.push(svg(shape.line ? "polyline" : "polygon", {
      points: pointsString(projected), fill: "none", stroke: "var(--viewer-selection)",
      "stroke-width": 2, opacity: 0.95, "pointer-events": "none", "stroke-linejoin": "round",
    }));
  });
  drawing.append(...selectedOutlines);
  host.replaceChildren(drawing);
  return { drawing, camera: camera(view, width, height) };
}

export function frameView(model, objects) {
  const pts = objects.flatMap(o => o.geometry.flatMap(shape => shape.points));
  if (!pts.length) return false;
  const target = center(pts);
  const scale = Math.max(...pts.map(p => length(minus(p, target)))) * 3;
  model.view = { ...model.view, target, scale: Math.max(3.2, scale) };
  return true;
}

function renderLegend(scene, objects, compact = false) {
  const groups = legend(scene, objects);
  if (!groups.length) return note("No active mapping Lens.");
  return h("div", { class: "legend" + (compact ? " compact" : "") },
    groups.map(group => h("section", {}, h("strong", {}, group.name),
      group.gradient
        ? [h("div", { class: "gradient" }), h("div", { class: "legend-scale" },
          h("span", {}, group.range[0]), h("span", {}, group.range[1] + " " + group.unit)),
          h("small", {}, group.count + " mapped" + (group.missing ? " · " + group.missing + " missing" : ""))]
        : group.entries.map(entry => {
          const dot = h("span", { class: "swatch" });
          dot.style.backgroundColor = entry.color;
          return h("div", { class: "legend-entry" }, dot, h("span", {}, entry.label), h("span", {}, entry.count));
        }))));
}

export function renderModel(app) {
  const panel = app.panels.viewer;
  if (!panel.modelSurface) {
    panel.modelSurface = h("div", { class: "model-surface" });
    panel.modelTools = h("div", { class: "model-tools" });
    panel.modelViewport = h("div", { class: "model-viewport" }, panel.modelSurface);
    panel.modelFooter = h("footer", { class: "panel-footer" });
    panel.replaceChildren(panel.modelTools, panel.modelViewport, panel.modelFooter);
    const surface = panel.modelSurface;
    new ResizeObserver(() => drawModel(app)).observe(surface);
    let drag, moved = false;
    surface.onpointerdown = e => {
      if (e.button !== 0 && e.button !== 1) return;
      const object = e.target.closest("[data-object]")?.dataset.object;
      drag = { x: e.clientX, y: e.clientY, view: copy(app.model.view), pan: e.shiftKey || e.button === 1, object };
      moved = false;
      surface.setPointerCapture(e.pointerId);
    };
    surface.onpointermove = e => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.hypot(dx, dy) < 3 && !moved) return;
      moved = true;
      const view = copy(drag.view);
      if (drag.pan) {
        const { right, up, pixels } = camera(view, surface.clientWidth, surface.clientHeight);
        view.target = plus(view.target, plus(times(right, -dx / pixels), times(up, dy / pixels)));
      } else {
        view.yaw += dx * 0.35;
        view.pitch = Math.max(-85, Math.min(85, view.pitch + dy * 0.35));
      }
      app.model.view = view;
      drawModel(app);
      updateModelFooter(app);
    };
    surface.onpointerup = e => {
      if (drag && !moved && e.button === 0) app.select(drag.object ? { type: "object", id: drag.object } : null);
      drag = undefined;
    };
    surface.onpointercancel = () => { drag = undefined; };
    surface.onwheel = e => {
      e.preventDefault();
      app.model.view.scale = Math.max(1, Math.min(200, app.model.view.scale * Math.exp(e.deltaY * 0.0012)));
      drawModel(app);
      updateModelFooter(app);
    };
    surface.oncontextmenu = e => {
      const object = e.target.closest("[data-object]")?.dataset.object;
      app.context(e, object ? { type: "object", id: object } : app.selection);
    };
    surface.onkeydown = e => {
      const object = e.target.closest("[data-object]")?.dataset.object;
      if (object && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        app.select({ type: "object", id: object });
      }
    };
  }
  const model = app.model;
  panel.modelTools.replaceChildren(
    bar(select("Model View", app.project.views.map(item => [item.id, item.name]), model.viewId, id => app.activate("view", id)),
      select("Model Scene", app.project.scenes.map(item => [item.id, item.name]), model.sceneId, id => app.activate("scene", id)),
      btn("View ⋯", e => app.context(e, { type: "view", id: model.viewId }, app.viewCommands()), { title: "Working View commands" }),
      btn("Scene ⋯", e => app.context(e, { type: "scene", id: model.sceneId }, app.sceneCommands()), { title: "Working Scene commands" })),
    bar(btn("Frame selection", () => app.frame(app.selection), { disabled: !app.ids(app.selection).length }),
      btn("Show all", () => app.showAll()), model.isolate && btn("Exit isolation", () => app.exitIsolation())));
  drawModel(app);
  updateModelFooter(app);
}

function drawModel(app) {
  const panel = app.panels.viewer, host = panel.modelSurface;
  if (!host?.clientWidth || !host.clientHeight) return;
  const { width, height } = host.getBoundingClientRect();
  const { view } = app.model;
  const scene = app.representationScene(app.model.scene);
  renderGeometry(host, view, scene, app.rt.all(), { width, height, selected: new Set(app.ids(app.selection)),
    interactive: true, construction: true, visibility: id => app.isVisible(id) });
  panel.modelLegend?.remove();
  const hasLegend = scene.lenses.some(lens => lens.enabled && lens.mode !== "Fixed");
  if (hasLegend && width >= 360 && height >= 160) {
    panel.modelLegend = h("div", { class: "model-legend" }, renderLegend(scene, app.rt.all(), true));
    panel.modelViewport.append(panel.modelLegend);
  }
  panel.axes?.remove();
  if (height >= 100) {
    const axes = svg("svg", { viewBox: "0 0 58 51", class: "axes", "aria-hidden": "true" });
    const project = camera({ ...view, projection: "Orthographic", scale: 3, target: [0, 0, 0] }, 58, 51).project;
    const origin = project([0, 0, 0]);
    [[0.9, 0, 0], [0, 0.9, 0], [0, 0, 0.9]].forEach((dir, i) => {
      const end = project(dir);
      axes.append(svg("polyline", { points: pointsString([origin, end]), stroke: ["#a45c54", "#568b68", "#55738f"][i] }),
        svg("text", { x: end[0] + 3, y: end[1] + 2, "font-size": 8 }, ["X", "Y", "Z"][i]));
    });
    panel.axes = axes;
    panel.modelViewport.append(axes);
  }
}

function updateModelFooter(app) {
  const visible = app.rt.all().filter(o => app.isVisible(o.id)).length;
  const working = app.viewChanged() || app.model.hidden.size || app.model.shown.size || app.model.isolate
    || app.sceneChanged();
  app.panels.viewer.modelFooter.replaceChildren(
    h("span", {}, visible + " visible" + (app.ids(app.selection).length ? " · " + app.ids(app.selection).length + " selected" : "")),
    h("span", { class: "footer-right" }, working ? "Working state" : "Drag to orbit · Shift-drag to pan · Scroll to zoom"));
}

function sizeDrawing(canvasElement, stored, value) {
  for (const [key, css] of [["x", "left"], ["y", "top"], ["w", "width"], ["h", "height"]]) {
    canvasElement.style[css] = (value[key] ?? stored[key]) + "%";
  }
}
function detailSection(joint = 32, profile = 75) {
  const d = Math.max(9, Math.min(45, joint / 2));
  return svg("svg", { viewBox: "0 0 440 210", class: "section-drawing", "aria-label": "Diagram of panel joint" },
    svg("path", { d: "M20 54H420 M20 158H420", stroke: "#9b9b9b", "stroke-dasharray": "6 5", fill: "none" }),
    svg("path", { d: "M35 78H" + (220 - d) + "V97H35z M" + (220 + d) + " 78H405V97H" + (220 + d) + "z", fill: "#c5dbe4", stroke: "#4d636d", "stroke-width": 1.4 }),
    svg("path", { d: "M" + (220 - profile / 2) + " 112H" + (220 + profile / 2) + "V152H" + (220 - profile / 2) + "Z M193 108V94H247V108Z", fill: "#e0e0dd", stroke: "#373b3b", "stroke-width": 1.4 }),
    svg("path", { d: "M" + (220 - d) + " 75V44 M" + (220 + d) + " 75V44 M" + (220 - d - 20) + " 47H" + (240 + d), fill: "none", stroke: "#555", "stroke-width": 0.9 }),
    svg("text", { x: 220, y: 39, "text-anchor": "middle", "font-size": 11 }, joint + " mm joint"),
    svg("text", { x: 40, y: 69, "font-size": 11 }, "Insulated glazing"),
    svg("text", { x: 220, y: 177, "text-anchor": "middle", "font-size": 11 }, "Aluminium mullion · " + profile + " mm"));
}
function schedule(objects) {
  const items = objects.filter(o => o.props.Kind === "Panel").sort((a, b) => a.key.localeCompare(b.key, "en", { numeric: true }));
  const columns = [["Mark", ""], ["Floor", ""], ["Bay", ""], ["Material", ""], ["Class", ""], ["Area", "m²"], ["Deviation", "mm"]];
  return h("table", { class: "schedule" },
    h("thead", {}, h("tr", {}, columns.map(([name, unit]) => h("th", { scope: "col" }, name + (unit ? " (" + unit + ")" : ""))))),
    h("tbody", {}, items.map(o => h("tr", {}, columns.map(([key]) => h("td", {}, o.props[key] ?? "—"))))));
}

export function renderCanvas(app) {
  const panel = app.panels.canvas;
  const sheet = app.project.sheets.find(s => s.id === app.canvasId);
  const generator = app.generator();
  const generated = app.rt.drawing(generator?.id);
  const objects = generated?.objects ?? [];
  const paper = h("div", { class: "paper", "aria-label": sheet.name + " generated sheet" });
  const sheetBody = h("div", { class: "sheet-scroll" }, paper);
  const footer = h("div", { class: "paper-footer" }, h("span", {}, "CURVED FACADE  /  DESIGN STUDY"), h("span", {}, sheet.code));
  paper.append(h("div", { class: "paper-meta" }, sheet.subtitle), footer);
  for (const element of sheet.elements) {
    const entity = { type: "element", id: sheet.id, key: element.id };
    const original = element.values;
    const value = app.editValue(entity);
    const node = h("div", { class: "paper-element paper-" + element.type.toLowerCase() + (app.isSelected(entity) ? " selected" : ""),
      tabindex: "0", role: "button", "aria-label": element.name, "aria-pressed": String(app.isSelected(entity)),
      onclick: () => app.select(entity), oncontextmenu: e => app.context(e, entity),
      onkeydown: e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); app.select(entity); } } });
    sizeDrawing(node, original, value);
    if (element.type === "Representation") {
      const view = app.project.views.find(v => v.id === value.view);
      const scene = app.project.scenes.find(s => s.id === value.scene);
      if (view && scene) {
        const art = h("div", { class: "paper-art" });
        const isDetail = view.id === "detail";
        const nominal = isDetail ? 20 : 100;
        renderGeometry(art, { ...view, scale: view.scale * (value.scale / nominal) }, app.representationScene(scene), objects,
          { width: value.w * 9, height: value.h * 6, selected: new Set(app.ids(app.selection)) });
        node.append(art, h("div", { class: "paper-caption" }, h("span", {}, element.name), h("span", {}, "1:" + value.scale + " (nominal)")));
      }
    } else if (element.type === "Legend") {
      const scene = app.project.scenes.find(s => s.id === value.scene);
      if (scene) node.append(renderLegend(app.representationScene(scene), objects));
    } else if (element.type === "Section") {
      node.append(detailSection(generated?.joint, generated?.profile));
    } else if (element.type === "Schedule") node.append(schedule(objects));
    else node.append(value.text);
    paper.append(node);
  }
  const previous = panel.querySelector(".sheet-scroll")?.scrollTop ?? 0;
  panel.replaceChildren(bar(select("Open Canvas", app.project.sheets.map(s => [s.id, s.name]), sheet.id, id => app.open({ type: "canvas", id })),
    h("span", { class: "toolbar-spacer" }), h("span", { class: "muted" }, generator ? app.rt.status(generator.id) : "Generator missing")),
    sheetBody);
  sheetBody.scrollTop = previous;
}
