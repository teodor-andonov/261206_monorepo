import "../../src/app/theme.css";
import { copy, createProject, defaultBrowse, definitions, newInstance } from "./fixture.js";
import { appearance, duplicateDefinition, runtime } from "./domain.js";
import { renderBrowser } from "./browser.js";
import { renderGraph, updateGraphSelection } from "./graph.js";
import { renderInspector, updateInspectorDraft } from "./inspector.js";
import { frameView, renderCanvas, renderModel } from "./representations.js";
import { bar, btn, dock, h } from "./ui.js";

const find = (list, id) => list.find(entity => entity.id === id);
const idFor = () => crypto.randomUUID();
const panels = Object.fromEntries(["project", "inspector", "viewer", "canvas", "definition"].map(id =>
  [id, h("div", { class: "panel-body", "data-panel": id })]));
const header = document.querySelector("#header");
const menu = document.querySelector("#menu");
const palette = document.querySelector("#palette");
const workspace = dock(document.querySelector("#workspace"), panels);
const project = createProject();
const rt = runtime(project);
rt.evaluate(project.nodes.map(n => n.id));
rt.invalidate(["options"]);

const model = {
  viewId: project.defaultView, view: copy(find(project.views, project.defaultView)),
  sceneId: project.defaultScene, scene: copy(find(project.scenes, project.defaultScene)),
  hidden: new Set(), shown: new Set(), isolate: null,
};
const browse = { config: copy(defaultBrowse), search: "", expanded: new Map(), preset: "", configure: false };
const renderers = {
  browser: () => renderBrowser(app), inspector: () => renderInspector(app), canvas: () => renderCanvas(app),
  graph: () => renderGraph(app), model: () => renderModel(app), header: renderHeader,
};
let autoTimer, evalTimer, forcePending = false;
const pending = new Set();
const app = {
  project, rt, panels, model, browse, selection: { type: "component", id: "assembly" }, canvasId: "analysis",
  graph: { mode: "Layered", view: null, trace: true }, drafts: new Map(), running: new Set(), auto: false,
  notice: "",
  refresh(...names) {
    if (!names.length) names = Object.keys(renderers);
    for (const name of names) renderers[name]();
  },
  message(text) { app.notice = text; renderHeader(); },
  key(entity) { return JSON.stringify([entity?.type, entity?.id, entity?.key]); },
  generator() { return rt.node("drawing") ?? project.nodes.find(n => rt.def(n).operation === "sheets"); },
  object(id) { return rt.output(id?.split("/")[0]).find(o => o.id === id); },
  resource(entity) {
    if (!entity) return null;
    const { type, id, key } = entity;
    switch (type) {
      case "component": case "input": case "output": return rt.node(id);
      case "definition": return find(project.definitions, id);
      case "object": return app.object(id);
      case "collection": return entity;
      case "view": return find(project.views, id);
      case "scene": return find(project.scenes, id);
      case "lens": return app.editValue({ type: "scene", id })?.lenses.find(l => l.id === key);
      case "canvas": return find(project.sheets, id);
      case "element": return find(project.sheets, id)?.elements.find(el => el.id === key);
      case "preset": return find(project.presets, id);
    }
  },
  name(entity) {
    if (entity.type === "input") return (rt.node(entity.id)?.name ?? "Missing") + " · " + entity.key;
    if (entity.type === "output") return rt.def(rt.node(entity.id))?.output ?? "Missing output";
    return app.resource(entity)?.name ?? entity.name ?? "Missing target";
  },
  ids(entity) {
    switch (entity?.type) {
      case "component": case "output": return rt.output(entity.id).map(o => o.id);
      case "input": return rt.input(entity.id, entity.key).map(o => o.id);
      case "object": return app.object(entity.id) ? [entity.id] : [];
      case "collection": return entity.refs.filter(id => app.object(id));
      default: return [];
    }
  },
  isSelected(entity) { return app.key(app.selection) === app.key(entity); },
  select(entity, stablePanel) {
    if (app.isSelected(entity)) return;
    app.selection = entity;
    app.refresh(...["browser", "inspector", "graph", "model", "canvas"].filter(name => name !== stablePanel));
    if (stablePanel === "browser") panels.project.querySelectorAll("[data-selection-key]").forEach(row => {
      const selected = row.dataset.selectionKey === app.key(entity);
      row.classList.toggle("selected", selected);
      row.querySelector(".tree-label").setAttribute("aria-pressed", String(selected));
    });
    if (stablePanel === "graph") updateGraphSelection(app);
  },
  bindEntity(node, entity, canOpen, stablePanel) {
    node.onclick = e => {
      e.stopPropagation();
      app.select(entity, stablePanel);
    };
    if (canOpen) node.ondblclick = e => {
      e.stopPropagation();
      app.open(entity);
    };
    node.oncontextmenu = e => { e.stopPropagation(); app.context(e, entity); };
    node.onkeydown = e => {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) app.context(e, entity);
      else if (node.namespaceURI !== "http://www.w3.org/1999/xhtml" && ["Enter", " "].includes(e.key)) {
        e.preventDefault();
        app.select(entity, stablePanel);
      }
    };
  },
  open(entity) {
    if (!app.resource(entity)) return;
    switch (entity.type) {
      case "view": case "scene": app.activate(entity.type, entity.id); workspace.reveal("viewer"); break;
      case "canvas": case "element": app.canvasId = entity.id; workspace.reveal("canvas"); app.refresh("browser", "canvas"); break;
      case "component": case "input": case "output": case "definition":
        app.select(entity); workspace.reveal("inspector"); break;
      case "object": case "collection": case "lens": app.select(entity); workspace.reveal("inspector"); break;
      case "preset": app.applyPreset(entity.id); workspace.reveal("project"); break;
    }
  },
  activate(type, id) {
    const item = find(type === "view" ? project.views : project.scenes, id);
    if (!item) return;
    if (type === "view") {
      model.viewId = id;
      model.view = copy(item);
    } else {
      model.sceneId = id;
      model.scene = copy(item);
    }
    app.refresh("model", "browser");
  },
  isVisible(id) {
    if (model.isolate) return model.isolate.has(id);
    if (model.hidden.has(id)) return false;
    if (model.shown.has(id)) return true;
    const o = app.object(id);
    return Boolean(o && appearance(o, app.representationScene(model.scene)).visible);
  },
  representationScene(scene) {
    return { ...scene, presetQuery: find(project.presets, scene.preset)?.query };
  },
  toggleVisibility(entity) {
    const ids = app.ids(entity);
    const hide = ids.some(app.isVisible);
    for (const id of ids) {
      if (model.isolate) {
        if (hide) model.isolate.delete(id);
        else model.isolate.add(id);
      } else if (hide) {
        model.shown.delete(id);
        model.hidden.add(id);
      } else {
        model.hidden.delete(id);
        model.shown.add(id);
      }
    }
    app.refresh("model", "browser");
  },
  isolate(entity) {
    const ids = app.ids(entity);
    if (!ids.length) return;
    model.isolate = new Set(ids);
    app.refresh("model", "browser");
  },
  exitIsolation() { model.isolate = null; app.refresh("model", "browser"); },
  showAll() {
    model.isolate = null;
    model.hidden.clear();
    model.shown.clear();
    app.refresh("model", "browser");
    app.message("Temporary visibility cleared. Scene inclusion is restored.");
  },
  frame(entity) {
    if (frameView(model, app.ids(entity).map(app.object).filter(Boolean))) {
      app.refresh("model");
    }
  },
  viewChanged() { return JSON.stringify(model.view) !== JSON.stringify(find(project.views, model.viewId)); },
  sceneChanged() { return JSON.stringify(model.scene) !== JSON.stringify(find(project.scenes, model.sceneId)); },
  setDefault(entity) {
    if (entity.type === "view") project.defaultView = entity.id;
    else project.defaultScene = entity.id;
    app.refresh("browser", "inspector");
    app.message(app.name(entity) + " is the session default.");
  },
  saveWorking(type, asNew = false) {
    const key = type === "view" ? "viewId" : "sceneId";
    const list = type === "view" ? project.views : project.scenes;
    const item = copy(model[type]);
    if (asNew) {
      const name = prompt("Name for the new " + (type === "view" ? "View" : "Scene"), item.name + " copy")?.trim();
      if (!name) return;
      item.id = idFor();
      item.name = name;
      list.push(item);
      model[key] = item.id;
    } else {
      list.splice(list.findIndex(el => el.id === model[key]), 1, item);
      app.drafts.delete(app.key({ type, id: item.id }));
    }
    model[type] = copy(item);
    app.notice = "Saved " + item.name + " for this session.";
    app.refresh();
  },
  viewCommands() {
    const entity = { type: "view", id: model.viewId };
    return [["Inspect active View", () => app.select(entity)], ["Save working View", () => app.saveWorking("view")],
      ["Save View as new", () => app.saveWorking("view", true)], ["Restore saved camera", () => app.activate("view", model.viewId)],
      ["Set as default View", () => app.setDefault(entity)]];
  },
  sceneCommands() {
    const entity = { type: "scene", id: model.sceneId };
    return [["Inspect active Scene", () => app.select(entity)], ["Save working Scene", () => app.saveWorking("scene")],
      ["Save Scene as new", () => app.saveWorking("scene", true)], ["Restore saved appearance", () => app.activate("scene", model.sceneId)],
      ["Set as default Scene", () => app.setDefault(entity)]];
  },
  editValue(entity) {
    const draft = app.drafts.get(app.key(entity));
    if (draft) return draft;
    const source = app.resource(entity);
    if (!source) return null;
    if (entity.type === "object") return { Mark: rt.node(source.owner).authoredByResult[source.key]?.Mark ?? source.props.Mark };
    if (entity.type === "element") {
      const values = app.generator()?.authoredByResult["canvas/" + entity.id + "/" + entity.key];
      return { ...source.values, ...values };
    }
    return source;
  },
  stage(entity, mutate, redraw) {
    const previous = app.editValue(entity);
    const edited = copy(previous);
    mutate(edited);
    app.drafts.set(app.key(entity), edited);
    if (entity.type === "view" && model.viewId === entity.id) {
      for (const key of ["projection", "yaw", "pitch", "scale", "fov", "target"]) {
        if (JSON.stringify(edited[key]) !== JSON.stringify(previous[key])) model.view[key] = copy(edited[key]);
      }
      app.refresh("model");
    }
    if (entity.type === "scene" && model.sceneId === entity.id) {
      model.scene = copy(edited);
      app.refresh("model", "browser");
    }
    if (entity.type === "element") app.refresh("canvas");
    if (redraw) app.refresh("inspector");
    else updateInspectorDraft(app);
  },
  discard(entity) {
    app.drafts.delete(app.key(entity));
    if ((entity.type === "view" && model.viewId === entity.id) || (entity.type === "scene" && model.sceneId === entity.id)) {
      app.activate(entity.type, entity.id);
    }
    if (app.selection?.type === "lens" && !app.resource(app.selection)) app.selection = { type: "scene", id: entity.id };
    app.refresh();
    app.message("Draft discarded.");
  },
  save(entity) {
    const key = app.key(entity);
    const value = app.drafts.get(key);
    if (!value) return;
    if (Object.hasOwn(value, "name") && !value.name) { app.message("Enter a name before saving."); return; }
    if (entity.type === "scene" && value.lenses.some(l => !l.name || (l.mode === "Numeric" && l.max <= l.min))) {
      app.message("Each Lens needs a name and gradients need an end greater than the start.");
      return;
    }
    const source = app.resource(entity);
    let affected;
    if (entity.type === "component") {
      affected = ["values", "inputs", "inputQueries", "outputQuery"].some(k => JSON.stringify(source[k]) !== JSON.stringify(value[k])) ? [source.id] : null;
      for (const [role, from] of Object.entries(value.inputs)) {
        if (from) {
          const error = rt.validConnection(from, source.id, role);
          if (error) { app.message(error); return; }
        }
      }
      if (value.interface) {
        const { role, input, output } = value.interface;
        const def = rt.def(source);
        if (input && !role) { app.message("Name the planned input before saving."); return; }
        const oldRole = def.inputs[0]?.[0];
        const connected = value.inputs[oldRole];
        if (connected && (!input || rt.def(rt.node(connected))?.output !== input)) {
          app.message("Disconnect the current input before changing its type.");
          return;
        }
        if (output !== def.output && project.nodes.some(n => Object.values(n.inputs).includes(source.id))) {
          app.message("Disconnect consumers before changing the planned output type.");
          return;
        }
        def.inputs = input ? [[role, input]] : [];
        def.output = output;
        value.inputs = connected ? { [role]: connected } : {};
        value.inputQueries = input && value.inputQueries[oldRole] ? { [role]: value.inputQueries[oldRole] } : {};
      }
      Object.assign(source, value, { authoredByResult: source.authoredByResult, def: source.def });
    } else if (entity.type === "object") {
      if (!value.Mark) { app.message("Enter a panel mark before saving."); return; }
      rt.node(source.owner).authoredByResult[source.key] = value;
      affected = [source.owner];
    } else if (entity.type === "element") {
      const owner = app.generator();
      if (!owner) { app.message("Add a drawing generator before saving Canvas element properties."); return; }
      owner.authoredByResult["canvas/" + entity.id + "/" + entity.key] = value;
    } else {
      Object.assign(source, value);
      if (entity.type === "view" && model.viewId === entity.id) model.view = copy(source);
      if (entity.type === "scene" && model.sceneId === entity.id) model.scene = copy(source);
      if (entity.type === "preset" && browse.preset === entity.id) browse.config = copy(source);
    }
    app.drafts.delete(key);
    if (affected) app.commit(affected);
    else {
      app.notice = "Saved for this session.";
      app.refresh();
    }
  },
  commit(ids) {
    const affected = rt.invalidate(ids);
    app.notice = app.auto ? "Saved. Automatic evaluation queued." : "Saved. Affected results are stale.";
    app.refresh();
    if (app.auto) {
      affected.forEach(id => pending.add(id));
      clearTimeout(autoTimer);
      autoTimer = setTimeout(() => {
        const work = [...pending];
        pending.clear();
        app.evaluate(work);
      }, 160);
    }
  },
  evaluate(ids, force = false) {
    const work = [...new Set([...app.running, ...ids])].filter(id => rt.node(id) && !rt.node(id).planned);
    if (!work.length) return;
    app.running.clear();
    work.forEach(id => app.running.add(id));
    forcePending ||= force;
    clearTimeout(evalTimer);
    app.notice = "Evaluating " + work.length + (work.length === 1 ? " component…" : " components…");
    app.refresh();
    evalTimer = setTimeout(() => {
      app.running.clear();
      const visited = rt.evaluate(work, forcePending);
      forcePending = false;
      const failed = visited.filter(id => ["error", "blocked"].includes(rt.status(id))).length;
      app.notice = failed ? "Evaluation finished · " + failed + " error or blocked." : "Evaluation finished.";
      app.refresh();
    }, 240);
  },
  connect(from, to, role) {
    if (from) {
      const error = rt.validConnection(from, to, role);
      if (error) { app.message(error); return; }
    }
    const node = rt.node(to);
    if ((node.inputs[role] ?? null) === from) return;
    node.inputs[role] = from;
    const existing = app.drafts.get(app.key({ type: "component", id: to }));
    if (existing) existing.inputs[role] = from;
    app.commit([to]);
  },
  addInstance(def) {
    const instance = newInstance(def, idFor(), {}, def.name + " · new");
    project.nodes.push(instance);
    app.select({ type: "component", id: instance.id });
    app.commit([instance.id]);
    workspace.reveal("definition");
  },
  createPlanned() {
    const name = prompt("Name for the planned component", "Facade option")?.trim();
    if (!name) return;
    const template = find(definitions, "shade");
    const def = { ...copy(template), id: idFor(), name: name + " definition" };
    project.definitions.push(def);
    const n = newInstance(def, idFor(), {}, name, true);
    n.purpose = "";
    n.interface = { role: "panels", input: "panels", output: "screen" };
    project.nodes.push(n);
    app.select({ type: "component", id: n.id });
    workspace.reveal("inspector");
    workspace.reveal("definition");
    app.message("Planned component created. Describe it in Inspector.");
  },
  duplicateInstance(id, independent = false) {
    const source = rt.node(id);
    const n = { ...copy(source), id: idFor(), name: source.name + (independent ? " · independent" : " · linked") };
    if (independent) n.def = duplicateDefinition(project, rt.def(source), source.name + " definition copy");
    project.nodes.push(n);
    app.select({ type: "component", id: n.id });
    app.commit([n.id]);
  },
  makeIndependent(id) {
    const n = rt.node(id);
    n.def = duplicateDefinition(project, rt.def(n), n.name + " definition copy");
    const draft = app.drafts.get(app.key({ type: "component", id }));
    if (draft) draft.def = n.def;
    app.refresh();
    app.message("Instance now uses an independent definition.");
  },
  removeInstance(id) {
    const node = rt.node(id);
    if (!node) return;
    const consumers = project.nodes.filter(n => Object.values(n.inputs).includes(id));
    if (consumers.length && !confirm("Remove " + node.name + " and disconnect " + consumers.length + " consumer(s)? Its definition remains available.")) return;
    project.nodes.splice(project.nodes.indexOf(node), 1);
    for (const n of consumers) {
      const draft = app.drafts.get(app.key({ type: "component", id: n.id }));
      for (const role of Object.keys(n.inputs).filter(r => n.inputs[r] === id)) {
        n.inputs[role] = null;
        if (draft) draft.inputs[role] = null;
      }
    }
    app.drafts.delete(app.key({ type: "component", id }));
    if (!app.resource(app.selection)) app.selection = null;
    app.commit(consumers.map(n => n.id));
    app.message("Instance removed. Its definition remains available.");
  },
  deleteDefinition(def) {
    const references = project.nodes.filter(n => n.def === def.id).length;
    if (references) { app.message("Definition is used by " + references + " instance(s)."); return; }
    if (!confirm("Delete the unused definition " + def.name + " from this lab session?")) return;
    project.definitions.splice(project.definitions.indexOf(def), 1);
    if (app.selection?.id === def.id) app.selection = null;
    app.refresh();
  },
  applyPreset(id) {
    browse.preset = id;
    browse.config = copy(find(project.presets, id) ?? defaultBrowse);
    browse.search = "";
    browse.expanded.clear();
    app.refresh("browser");
  },
  createPreset(source = browse.config) {
    const save = { ...copy(source), id: idFor(), name: source.name ? source.name + " copy" : "New preset" };
    project.presets.push(save);
    app.applyPreset(save.id);
    app.select({ type: "preset", id: save.id });
    workspace.reveal("inspector");
    panels.inspector.querySelector('[aria-label="Preset name"]')?.select();
  },
  saveBrowsePreset() {
    const preset = find(project.presets, browse.preset);
    if (!preset) return;
    const { tab, query, group, nested, sort, columns } = browse.config;
    Object.assign(preset, copy({ tab, query, group, nested, sort, columns }));
    app.message("Saved Browser configuration to " + preset.name + ".");
    app.refresh("inspector", "model", "canvas", "browser");
  },
  deletePreset(id) {
    const at = project.presets.findIndex(p => p.id === id);
    if (at < 0 || !confirm("Delete the preset " + project.presets[at].name + "?")) return;
    project.presets.splice(at, 1);
    app.drafts.delete(app.key({ type: "preset", id }));
    if (browse.preset === id) app.applyPreset("");
    app.selection = null;
    app.refresh();
  },
  commands(entity) {
    const commands = [];
    if (app.resource(entity)) {
      commands.push(["Inspect " + app.name(entity), () => { app.select(entity); workspace.reveal("inspector"); }]);
      if (["view", "scene", "canvas", "element", "preset"].includes(entity.type))
        commands.push([entity.type === "view" || entity.type === "scene" ? "Activate" : "Open", () => app.open(entity)]);
    }
    const ids = app.ids(entity);
    if (ids.length) commands.push(
      [ids.some(app.isVisible) ? "Hide" : "Show", () => app.toggleVisibility(entity)],
      ["Isolate", () => app.isolate(entity)], ["Frame selection", () => app.frame(entity)]);
    if (entity?.type === "component" && rt.node(entity.id)) {
      const n = rt.node(entity.id);
      if (!n.planned) commands.push(["Evaluate", () => app.evaluate([n.id])], ["Force evaluate", () => app.evaluate([n.id], true)]);
      commands.push(["Inspect definition", () => app.select({ type: "definition", id: n.def })],
        ["Duplicate linked", () => app.duplicateInstance(n.id)], ["Duplicate independent", () => app.duplicateInstance(n.id, true)],
        ["Make independent", () => app.makeIndependent(n.id)], ["Remove instance", () => app.removeInstance(n.id)]);
    }
    if (entity?.type === "input" && rt.node(entity.id)?.inputs[entity.key])
      commands.push(["Disconnect " + entity.key, () => app.connect(null, entity.id, entity.key)]);
    if (entity?.type === "definition") {
      const def = app.resource(entity);
      if (def) commands.push(["Add to Graph", () => app.addInstance(def)], ["Delete definition", () => app.deleteDefinition(def)]);
    }
    if (model.isolate) commands.push(["Exit isolation", () => app.exitIsolation()]);
    commands.push(["Show all", () => app.showAll()]);
    return commands;
  },
  context(event, entity, commands = app.commands(entity)) {
    event.preventDefault();
    const origin = event.currentTarget;
    const rect = origin?.getBoundingClientRect();
    menu.replaceChildren(...commands.map(([label, action]) => btn(label, () => { menu.hidden = true; action(); })));
    menu.hidden = false;
    const [x, y] = event.type === "contextmenu" && (event.clientX || event.clientY)
      ? [event.clientX, event.clientY] : [rect?.left ?? 0, rect?.bottom ?? 0];
    menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + "px";
    menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + "px";
    menu.querySelector("button")?.focus();
  },
  openPalette(initial = "") {
    if (palette.open) return;
    const search = h("input", { type: "search", placeholder: "Find an action", "aria-label": "Find command" });
    const list = h("div", { class: "command-list" });
    const commands = [...app.commands(app.selection),
      ["Evaluate all", () => app.evaluate(project.nodes.map(n => n.id))],
      ["Force evaluate all", () => app.evaluate(project.nodes.map(n => n.id), true)],
      ["Reset docking", () => workspace.reset()],
      ...[["Browser", "project"], ["Inspector", "inspector"], ["Model", "viewer"], ["Canvas", "canvas"], ["Graph", "definition"]]
        .map(([name, id]) => ["Reveal " + name, () => workspace.reveal(id)]),
      ...project.definitions.map(def => ["Add " + def.name, () => app.addInstance(def)])];
    const update = () => {
      const visible = commands.filter(([label]) => label.toLowerCase().includes(search.value.toLowerCase()));
      list.replaceChildren(...visible.map(([label, run]) => btn(label, () => { palette.close(); run(); })));
    };
    search.value = initial;
    search.oninput = update;
    search.onkeydown = e => { if (e.key === "Enter") list.querySelector("button")?.click(); };
    palette.replaceChildren(h("header", {}, h("strong", {}, "Commands"), btn("Close", () => palette.close())), search, list);
    palette.showModal();
    update();
    search.focus();
    search.setSelectionRange(search.value.length, search.value.length);
  },
};

function renderHeader() {
  const auto = h("input", { type: "checkbox" });
  auto.checked = app.auto;
  auto.onchange = () => {
    app.auto = auto.checked;
    if (!app.auto) { clearTimeout(autoTimer); pending.clear(); }
    app.message(app.auto ? "Automatic evaluation enabled for future committed edits." : "Automatic evaluation paused.");
  };
  header.replaceChildren(
    h("div", { class: "identity" }, h("strong", {}, "Archbook"), h("span", { class: "identity-project" }, "Curved facade"), h("span", { class: "lab-tag" }, "UX lab")),
    h("div", { class: "app-notice", role: "status" }, app.notice || "Synthetic data · Simulated evaluation · Session saves"),
    bar(h("label", { class: "auto" }, auto, " Auto-evaluate"), btn("Evaluate all", () => app.evaluate(project.nodes.map(n => n.id))),
      btn("Commands", () => app.openPalette(), { title: "Open command palette (Ctrl+K)" })));
}

document.addEventListener("pointerdown", e => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; });
document.addEventListener("keydown", e => {
  if (e.key === "Escape") menu.hidden = true;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    app.openPalette();
  }
});
app.refresh();
