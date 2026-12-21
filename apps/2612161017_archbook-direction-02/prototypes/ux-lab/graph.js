import { bar, btn, h, select, svg } from "./ui.js";

const nodeWidth = 144;
const nodeHeight = n => 54 + Math.max(1, n.inputs.length) * 16;
const portY = index => 49 + index * 16;
const outputY = 40;

export function layoutGraph(nodes, mode = "Layered") {
  const map = new Map(nodes.map(n => [n.id, n]));
  const rank = new Map();
  function depth(id) {
    if (!rank.has(id)) rank.set(id, Math.max(0, ...map.get(id).inputs.filter(p => map.has(p.from)).map(p => depth(p.from) + 1)));
    return rank.get(id);
  }
  const layers = [];
  nodes.forEach(n => (layers[depth(n.id)] ??= []).push(n));
  function geometry(order) {
    const positions = new Map();
    const edges = [];
    let bottom = 0;
    order.forEach((layer, x) => {
      let y = 32;
      layer.forEach(n => {
        positions.set(n.id, [24 + x * 176, y]);
        y += nodeHeight(n) + 26;
      });
      bottom = Math.max(bottom, y);
    });
    for (const to of nodes) {
      to.inputs.forEach(({ from, role }, index) => {
        if (!positions.has(from)) return;
        const a = positions.get(from), b = positions.get(to.id);
        edges.push({ from, to: to.id, role, a: [a[0] + nodeWidth, a[1] + outputY], b: [b[0], b[1] + portY(index)] });
      });
    }
    const det = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let crossings = 0, distance = 0;
    edges.forEach((p, index) => {
      distance += Math.abs(p.b[1] - p.a[1]);
      for (const q of edges.slice(index + 1)) {
        if (p.from === q.from || p.to === q.to) continue;
        if (det(p.a, p.b, q.a) * det(p.a, p.b, q.b) < 0 && det(q.a, q.b, p.a) * det(q.a, q.b, p.b) < 0) crossings++;
      }
    });
    return { positions, edges, crossings, distance, width: 48 + Math.max(0, order.length - 1) * 176 + nodeWidth, height: bottom };
  }
  let best = geometry(layers);
  if (mode === "Depth") return best;

  const downstream = id => nodes.filter(n => n.inputs.some(p => p.from === id)).map(n => n.id);
  for (let pass = 0; pass < 6; pass++) {
    const forward = pass % 2 === 0;
    const indexes = layers.map((_, i) => i);
    if (!forward) indexes.reverse();
    for (const x of indexes) {
      const positions = geometry(layers).positions;
      const meanY = id => {
        const peers = (forward ? map.get(id).inputs.map(p => p.from) : downstream(id)).filter(peer => positions.has(peer));
        return peers.length ? peers.reduce((sum, peer) => sum + positions.get(peer)[1], 0) / peers.length : positions.get(id)[1];
      };
      layers[x].sort((a, b) => meanY(a.id) - meanY(b.id));
    }
    const candidate = geometry(layers);
    if (candidate.crossings < best.crossings || (candidate.crossings === best.crossings && candidate.distance < best.distance)) best = candidate;
  }
  return best;
}

const linePath = (a, b) => {
  const bend = Math.min(105, Math.max(35, (b[0] - a[0]) * 0.53));
  return "M" + a.join(",") + " C" + (a[0] + bend) + "," + a[1] + " " + (b[0] - bend) + "," + b[1] + " " + b.join(",");
};

export function renderGraph(app) {
  const panel = app.panels.definition, graph = app.graph;
  if (!panel.graphSvg) {
    panel.graphSvg = svg("svg", { class: "graph-surface", "aria-label": "Component dependency graph" });
    panel.graphTools = h("div");
    panel.graphFooter = h("footer", { class: "panel-footer" });
    panel.replaceChildren(panel.graphTools, panel.graphSvg, panel.graphFooter);
    installGestures(app);
  }
  const host = panel.graphSvg;
  const components = app.project.nodes.map(n => ({
    ...n, inputs: app.rt.def(n).inputs.map(([role]) => ({ role, from: n.inputs[role] })),
  }));
  const layout = layoutGraph(components, graph.mode);
  graph.layout = layout;
  const layer = svg("g", { class: "graph-layer" });
  const wireLayer = svg("g", { class: "graph-wires" });
  for (const edge of layout.edges) {
    const paths = svg("g", { class: "wire",
      "data-edge-from": edge.from, "data-edge-to": edge.to, "data-edge-role": edge.role });
    const d = linePath(edge.a, edge.b);
    paths.append(svg("path", { d, class: "wire-hit" }), svg("path", { d, class: "wire-line" }),
      svg("title", {}, app.rt.node(edge.from).name + " → " + app.rt.node(edge.to).name + " · " + edge.role));
    wireLayer.append(paths);
  }
  layer.append(wireLayer);
  const activate = (element, entity, open) => {
    element.setAttribute("tabindex", "0");
    element.setAttribute("role", "button");
    element.dataset.selectionKey = app.key(entity);
    app.bindEntity(element, entity, open, "graph");
  };
  for (const n of components) {
    const [x, y] = layout.positions.get(n.id);
    const node = svg("g", { class: "graph-node",
      transform: "translate(" + x + "," + y + ")", "data-node": n.id });
    const head = svg("g", { class: "graph-node-head", "aria-label": n.name });
    const status = app.running.has(n.id) ? "running" : app.rt.status(n.id);
    head.append(svg("rect", { class: "node-body", width: nodeWidth, height: nodeHeight(n), rx: 2 }),
      svg("circle", { class: "node-status " + status, cx: 10, cy: 13, r: 3 }),
      svg("text", { class: "node-name", x: 19, y: 16 }, n.name.length > 24 ? n.name.slice(0, 23) + "…" : n.name),
      svg("text", { class: "node-caption", x: 10, y: 30 }, status + (app.rt.output(n.id).length ? " · " + app.rt.output(n.id).length + " objects" : "")),
      svg("title", {}, n.name + " · " + status));
    activate(head, { type: "component", id: n.id }, true);
    node.append(head);
    const d = app.rt.def(n);
    const addPort = (type, role, x, y, caption, linked) => {
      const entity = { type, id: n.id, ...(type === "input" ? { key: role } : {}) };
      const label = n.name + " " + type + " " + role;
      const port = svg("g", { class: "port " + type + (linked ? " linked" : ""),
        "aria-label": label, "data-port-node": n.id, "data-port-type": type, "data-port-role": role,
        transform: "translate(" + x + "," + y + ")" });
      port.append(svg("rect", { class: "port-hit", x: type === "input" ? -9 : -70, y: -7, width: 80, height: 15 }),
        svg("circle", { r: 4 }), svg("text", { x: type === "input" ? 8 : -8, y: 3, "text-anchor": type === "input" ? "start" : "end" }, caption),
        svg("title", {}, label + (type === "output" ? " · Drag to an input to connect" : "")));
      activate(port, entity, false);
      if (type === "output") port.onpointerdown = e => beginWire(app, e, n.id);
      node.append(port);
    };
    addPort("output", d.output, nodeWidth, outputY, d.output, true);
    n.inputs.forEach(({ role, from }, i) => addPort("input", role, 0, portY(i), role, Boolean(from)));
    layer.append(node);
  }
  graph.layer = layer;
  host.replaceChildren(layer);
  const frame = btn("Frame", () => frameGraph(app, graphFocus(app)), { "data-frame-selection": "" });
  panel.graphTools.replaceChildren(bar(btn("Fit", () => fitGraph(app)), frame,
    btn("Trace", () => { graph.trace = !graph.trace; app.refresh("graph"); }, { "aria-pressed": String(graph.trace) }),
    select("Graph layout", ["Layered", "Depth"], graph.mode, value => { graph.mode = value; graph.view = null; app.refresh("graph"); }),
    h("span", { class: "toolbar-spacer" }),
    btn("+ Add", e => app.openPalette("Add ", e.currentTarget)),
    btn("+ Planned", () => app.createPlanned())));
  panel.graphFooter.replaceChildren(h("span", {}, components.length + " components · " + layout.edges.length + " connections"),
    h("span", { class: "footer-right" }, layout.crossings + " estimated crossings"));
  if (graph.view) applyView(app);
  else fitGraph(app);
  updateGraphSelection(app);
}

function graphFocus(app) {
  const entity = app.selection;
  if (["input", "output", "component"].includes(entity?.type)) return entity.id;
  if (entity?.type === "object") return app.object(entity.id)?.owner;
  if (["canvas", "element"].includes(entity?.type)) return app.generator()?.id;
  return null;
}

export function updateGraphSelection(app) {
  const host = app.panels.definition.graphSvg;
  if (!host) return;
  const focus = graphFocus(app);
  const trace = app.graph.trace && Boolean(focus);
  const upstream = focus ? app.rt.upstream(focus) : new Set();
  const downstream = focus ? app.rt.downstream([focus]) : new Set();
  const key = app.key(app.selection);
  host.querySelectorAll(".wire").forEach(wire => {
    const { edgeFrom, edgeTo } = wire.dataset;
    const up = trace && upstream.has(edgeFrom) && upstream.has(edgeTo);
    const down = trace && downstream.has(edgeFrom) && downstream.has(edgeTo);
    wire.classList.toggle("upstream", up);
    wire.classList.toggle("downstream", down);
    wire.classList.toggle("muted-wire", trace && !up && !down);
  });
  host.querySelectorAll(".graph-node").forEach(node => {
    const id = node.dataset.node;
    node.classList.toggle("selected", app.isSelected({ type: "component", id }));
    node.classList.toggle("muted-node", trace && !upstream.has(id) && !downstream.has(id));
  });
  host.querySelectorAll("[data-selection-key]").forEach(control => {
    const selected = control.dataset.selectionKey === key;
    control.classList.toggle("selected", selected);
    control.setAttribute("aria-pressed", String(selected));
  });
  app.panels.definition.querySelector("[data-frame-selection]").disabled = !focus;
}

function applyView(app) {
  const g = app.graph;
  if (!g.view || !g.layout) return;
  const host = app.panels.definition.graphSvg;
  host.setAttribute("viewBox", "0 0 " + Math.max(1, host.clientWidth) + " " + Math.max(1, host.clientHeight));
  g.layer.setAttribute("transform", "translate(" + g.view.x + "," + g.view.y + ") scale(" + g.view.k + ")");
}
function fitGraph(app) {
  const { graph } = app;
  const host = app.panels.definition.graphSvg;
  if (!graph.layout || !host.clientWidth || !host.clientHeight) return;
  const { width, height } = graph.layout;
  const k = Math.min(1.3, (host.clientWidth - 16) / width, (host.clientHeight - 12) / height);
  graph.view = { x: (host.clientWidth - width * k) / 2, y: (host.clientHeight - height * k) / 2, k: Math.max(0.08, k) };
  graph.fitted = true;
  applyView(app);
}
function frameGraph(app, id) {
  const host = app.panels.definition.graphSvg;
  const at = app.graph.layout.positions.get(id);
  if (!at) return;
  const k = Math.max(0.9, app.graph.view?.k ?? 1);
  app.graph.view = { x: host.clientWidth / 2 - (at[0] + nodeWidth / 2) * k, y: host.clientHeight / 2 - (at[1] + 55) * k, k };
  app.graph.fitted = false;
  applyView(app);
}

function installGestures(app) {
  const host = app.panels.definition.graphSvg, graph = app.graph;
  new ResizeObserver(() => graph.view && !graph.fitted ? applyView(app) : fitGraph(app)).observe(host);
  let pan;
  host.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest(".graph-node, .wire")) return;
    if (!graph.view) fitGraph(app);
    if (!graph.view) return;
    pan = { x: e.clientX - graph.view.x, y: e.clientY - graph.view.y };
    host.setPointerCapture(e.pointerId);
  };
  host.onpointermove = e => {
    if (!pan) return;
    graph.fitted = false;
    graph.view.x = e.clientX - pan.x;
    graph.view.y = e.clientY - pan.y;
    applyView(app);
  };
  host.onlostpointercapture = () => { pan = null; };
  host.onwheel = e => {
    e.preventDefault();
    if (!graph.view) return;
    graph.fitted = false;
    const rect = host.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const before = graph.view.k;
    graph.view.k = Math.max(0.1, Math.min(2.5, before * Math.exp(-e.deltaY * 0.0015)));
    graph.view.x = mx - (mx - graph.view.x) * graph.view.k / before;
    graph.view.y = my - (my - graph.view.y) * graph.view.k / before;
    applyView(app);
  };
  host.oncontextmenu = e => {
    const edge = e.target.closest(".wire")?.dataset;
    if (edge) app.context(e, null, [["Disconnect " + edge.edgeRole, () => app.connect(null, edge.edgeTo, edge.edgeRole)]]);
    else if (!e.target.closest(".graph-node")) app.context(e, null, [
      ["Add component", () => app.openPalette("Add ")], ["Create planned component", () => app.createPlanned()], ["Fit graph", () => fitGraph(app)],
    ]);
  };
}

function beginWire(app, event, from) {
  if (event.button !== 0 || !app.graph.view) return;
  const host = app.panels.definition.graphSvg, layer = app.graph.layer;
  const graphView = app.graph.view;
  const rect = host.getBoundingClientRect();
  const a = app.graph.layout.positions.get(from);
  const start = [a[0] + nodeWidth, a[1] + outputY];
  const guide = svg("path", { class: "wire-guide" });
  let candidate, moved = false;
  function move(e) {
    if (!moved && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 4) return;
    moved = true;
    candidate?.classList.remove("connect-good", "connect-bad");
    candidate = document.elementFromPoint(e.clientX, e.clientY)?.closest('.port[data-port-type="input"]');
    if (candidate) {
      const target = candidate.dataset;
      const invalid = app.rt.validConnection(from, target.portNode, target.portRole);
      candidate.classList.add(invalid ? "connect-bad" : "connect-good");
    }
    guide.setAttribute("d", linePath(start, [(e.clientX - rect.left - graphView.x) / graphView.k, (e.clientY - rect.top - graphView.y) / graphView.k]));
    if (!guide.isConnected) layer.append(guide);
  }
  function stop(e) {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", stop);
    window.removeEventListener("pointercancel", stop);
    candidate?.classList.remove("connect-good", "connect-bad");
    guide.remove();
    if (!moved || e.type === "pointercancel") return;
    if (candidate) app.connect(from, candidate.dataset.portNode, candidate.dataset.portRole);
    else app.message("Drop on a named input to connect.");
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", stop);
  window.addEventListener("pointercancel", stop);
}
