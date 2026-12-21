import { copy, elementFields, newLens, pair, properties } from "./fixture.js";
import { lensMatches } from "./domain.js";
import { bar, btn, field, h, note, queryEditor, read, section } from "./ui.js";

const displayStatus = s => s[0].toUpperCase() + s.slice(1);
const scopeTitles = {
  component: "Component", definition: "Available definition", input: "Named input", output: "Output collection",
  collection: "Browser group", object: "Model object", view: "Camera View", scene: "Scene",
  lens: "Scene Lens", canvas: "Generated Canvas", element: "Canvas element", preset: "Browser Preset",
};
const kinds = properties.Kind.values;
const propertyNames = Object.keys(properties);

export function renderInspector(app) {
  const panel = app.panels.inspector;
  const entity = app.selection;
  const resource = app.resource(entity);
  const scroll = panel.querySelector(".inspector-body")?.scrollTop ?? 0;
  const previous = document.activeElement;
  const focusLabel = panel.contains(previous) ? previous.getAttribute("aria-label") : null;
  const body = h("div", { class: "inspector-body" });
  const footer = h("div", { class: "inspector-footer" });
  panel.draftAuthor = null;
  panel.replaceChildren(body, footer);
  if (!entity) {
    body.append(note("Select an entity in Browser, Graph, Model or Canvas to inspect it."));
    return;
  }
  body.append(h("div", { class: "inspector-title" }, h("div", { class: "muted" }, scopeTitles[entity.type]),
    h("h2", {}, app.name(entity))));
  if (!resource) {
    body.append(note("This target is missing from the current results."));
    return;
  }
  const { type, id, key } = entity;
  const { project, rt } = app;
  const activeScene = type === "scene" || type === "lens";
  const author = activeScene ? { type: "scene", id } : type === "input" ? { type: "component", id } : entity;
  const value = app.editValue(author);
  const draft = (mutate, redraw = false) => app.stage(author, mutate, redraw);
  const prop = (label, key, options = {}) => field(label, value[key], next => draft(v => { v[key] = next; }, Boolean(options.choices)), options);
  const command = (label, fn, attrs) => btn(label, fn, attrs);
  let editable = false;
  function summary(objects) {
    const kindCounts = new Map();
    objects.forEach(o => kindCounts.set(o.props.Kind, (kindCounts.get(o.props.Kind) ?? 0) + 1));
    return [read("Objects", objects.length), ...[...kindCounts].map(([key, count]) => read(key, count))];
  }

  if (type === "component" || type === "input") {
    const n = rt.node(id), d = rt.def(n);
    const status = app.running.has(id) ? "running" : rt.status(id);
    const links = project.nodes.filter(n => n.def === d.id).length;
    editable = true;
    function inputEditor(role, required) {
      const candidates = project.nodes.filter(node => !rt.validConnection(node.id, id, role));
      return h("div", { class: "input-editor" },
        field(role, value.inputs[role] ?? "", next => draft(v => {
          v.inputs[role] = next || null;
        }, true), { choices: [["", "Disconnected"], ...candidates.map(n => [n.id, n.name])] }),
        read("Received", rt.input(id, role).length + " " + required),
        queryEditor(value.inputQueries[role] ?? pair(), (next, redraw = true) =>
          draft(v => { v.inputQueries[role] = next; }, redraw), role + " filter"));
    }
    if (type === "component") {
      body.append(section("Configuration", prop("Instance name", "name"),
        read("Definition", d.name + (links > 1 ? " · " + links + " linked instances" : "")),
        ...d.parameters.map(f => field(f.label, value.values[f.key], next => draft(v => { v.values[f.key] = next; }), f)),
        n.planned && prop("Intended behaviour", "purpose"),
        n.planned && note("Planned interface. Evaluation is disabled until implemented.")));
      if (value.interface && links === 1) {
        const types = [...new Set(project.definitions.map(def => def.output))].sort();
        const setting = (label, key, options) => field(label, value.interface[key], next => draft(v => {
          v.interface[key] = next;
        }, Boolean(options?.choices)), options);
        body.append(section("Planned interface", setting("Input name", "role"),
          setting("Input collection type", "input", { choices: [["", "No input"], ...types] }),
          setting("Output collection type", "output", { choices: types })));
      }
      if (d.inputs.length) body.append(section("Named inputs", ...d.inputs.map(([role, required]) => inputEditor(role, required))));
      body.append(section("Output", read("Collection", d.output), ...summary(rt.output(id)),
        queryEditor(value.outputQuery, (next, redraw = true) => draft(v => { v.outputQuery = next; }, redraw), "Output filter")),
        section("Evaluation", read("Status", displayStatus(status)), rt.error(id) && note(rt.error(id)),
          bar(command("Evaluate", () => app.evaluate([id]), { disabled: n.planned || app.running.has(id) }),
            command("Definition", () => app.select({ type: "definition", id: d.id })),
            command("Actions", e => app.context(e, entity)))));
    } else {
      const required = d.inputs.find(([role]) => role === key)?.[1];
      body.append(section("Connection", read("Receiver", n.name), read("Required kind", required), inputEditor(key, required),
        bar(command("Inspect component", () => app.select({ type: "component", id })))));
    }
  } else if (type === "definition") {
    const d = resource;
    const linked = project.nodes.filter(n => n.def === d.id);
    body.append(section("Interface", read("Output", d.output), read("Inputs", d.inputs.map(([role]) => role).join(", ") || "None"),
      read("Linked instances", linked.length), ...d.parameters.map(f => read(f.label, f.value + (f.unit ? " " + f.unit : ""))),
      bar(command("Add to Graph", () => app.addInstance(d)), command("Delete definition", () => app.deleteDefinition(d)))));
    body.append(section("Prototype operation", note("The lab uses a built-in operation for this interface."),
      h("code", {}, d.operation)));
  } else if (type === "output" || type === "collection") {
    const ids = new Set(app.ids(entity));
    body.append(section("Collection", ...summary(rt.all().filter(o => ids.has(o.id))),
      type === "output" && read("Source", rt.node(id)?.name),
      bar(command("Isolate", () => app.isolate(entity), { disabled: !ids.size }),
        command("Frame", () => app.frame(entity), { disabled: !ids.size }))));
  } else if (type === "object") {
    const object = resource;
    const instance = rt.node(object.owner);
    body.append(section("Provenance", read("Producer", instance?.name), read("Output", rt.def(instance)?.output),
      bar(command("Inspect producer", () => app.select({ type: "component", id: instance.id })),
        command("Frame", () => app.frame(entity)))));
    if (object.props.Kind === "Panel") {
      editable = true;
      body.append(section("Authored properties", prop("Panel mark", "Mark"), note("Saved to this panel's owning instance. Evaluate the instance to update the result.")));
    }
    body.append(section("Computed properties", Object.entries(object.props).map(([k, v]) => read(k,
      String(v) + (properties[k]?.unit ? " " + properties[k].unit : "")))));
  } else if (type === "view") {
    editable = true;
    body.append(section("Camera", prop("Name", "name"), prop("Projection", "projection", { choices: ["Perspective", "Orthographic"] }),
      prop("Yaw", "yaw", { type: "number", min: -360, max: 360, step: 0.1, unit: "°" }),
      prop("Pitch", "pitch", { type: "number", min: -85, max: 85, step: 0.1, unit: "°" }),
      prop("View extent", "scale", { type: "number", min: 1, max: 200, step: 0.1, unit: "m" }),
      value.projection === "Perspective" && prop("Field of view", "fov", { type: "number", min: 12, max: 100, step: 1, unit: "°" }),
      ["X", "Y", "Z"].map((axis, i) => field("Target " + axis, value.target[i], next => draft(v => { v.target[i] = next; }),
        { type: "number", step: 0.1, unit: "m" })),
      bar(command("Activate", () => app.open(entity)), command("Set default", () => app.setDefault(entity),
        { disabled: project.defaultView === id }))));
  } else if (activeScene) {
    editable = true;
    const updateLens = (lens, change, redraw = false) => draft(s => change(s.lenses.find(l => l.id === lens.id)), redraw);
    const lens = type === "lens" ? value.lenses.find(l => l.id === key) : null;
    if (type === "scene") {
      body.append(section("Appearance", prop("Name", "name"), prop("Background", "background", { type: "color" }),
        prop("Panel colour", "panel", { type: "color" }), prop("Frame colour", "frame", { type: "color" }),
        prop("Edge colour", "edges", { type: "color" }), prop("Show edges", "showEdges", { type: "checkbox" }),
        prop("Shaded materials", "shading", { type: "checkbox" }),
        prop("Opacity", "opacity", { type: "number", min: 0, max: 1, step: 0.05 }),
        prop("Line weight", "lineWeight", { type: "number", min: 0.1, max: 6, step: 0.1 }),
        bar(command("Activate", () => app.open(entity)), command("Set default", () => app.setDefault(entity),
          { disabled: project.defaultScene === id }))));
      body.append(section("Included by default", h("div", { class: "kind-grid" }, kinds.map(kind =>
        field(kind, value.kinds.includes(kind), on => draft(s => {
          s.kinds = on ? [...s.kinds, kind] : s.kinds.filter(k => k !== kind);
        }), { type: "checkbox" }))),
      prop("Preset filter", "preset", { choices: [["", "No preset"], ...project.presets.map(p => [p.id, p.name])] })));
      body.append(section("Ordered Lenses", value.lenses.length ? value.lenses.map((l, i) => h("div", { class: "lens-row" },
        field("Enable " + l.name, l.enabled, enabled => updateLens(l, item => { item.enabled = enabled; }, true), { type: "checkbox" }),
        command(l.name, () => app.select({ type: "lens", id, key: l.id })),
        h("small", {}, app.rt.all().filter(o => lensMatches(o, l)).length + " matches"),
        command("↑", () => moveLens(l.id, -1), { "aria-label": "Move " + l.name + " up", disabled: !i }),
        command("↓", () => moveLens(l.id, 1), { "aria-label": "Move " + l.name + " down", disabled: i === value.lenses.length - 1 })))
        : note("No Lenses. This Scene uses its appearance and inclusion settings."),
      bar(command("+ Lens", () => {
        const l = newLens();
        draft(s => s.lenses.push(l));
        app.select({ type: "lens", id, key: l.id });
      })), note("Later matching Lenses win for each property.")));
    } else if (lens) {
      const setting = (label, key, options = {}) => field(label, lens[key], next => updateLens(lens, item => {
        item[key] = next;
        if (key === "mode") item.mapping = next === "Numeric" ? "Deviation" : "Class";
      }, Boolean(options.choices)), options);
      const index = value.lenses.findIndex(l => l.id === key);
      const objects = app.rt.all().filter(o => ["Panel", "Frame", "Cell"].includes(o.props.Kind));
      body.append(section("Target", setting("Lens name", "name"), setting("Enabled", "enabled", { type: "checkbox" }),
        queryEditor(lens.query, (query, redraw = true) => updateLens(lens, l => { l.query = query; }, redraw), "Lens target"),
        read("Matches", h("span", { "data-lens-count": "" })), read("Explicit references", lens.refs.length || "Any object"),
        field("Add object reference", "", ref => updateLens(lens, l => {
          if (ref && !l.refs.includes(ref)) l.refs.push(ref);
        }, true), { choices: [["", "Choose result"], ...objects.map(o => [o.id, o.name + " · " + app.rt.node(o.owner).name])] }),
        lens.refs.length > 0 && bar(command("Clear references", () => updateLens(lens, l => { l.refs = []; }, true)))));
      body.append(section("Appearance override", setting("Mapping mode", "mode", { choices: ["Fixed", "Categorical", "Numeric"] }),
        lens.mode === "Fixed" ? [setting("Override property", "property", { choices: ["Colour", "Visibility", "Opacity", "Line weight"] }),
          lens.property === "Colour" ? setting("Fixed colour", "color", { type: "color" })
            : lens.property === "Visibility" ? setting("Visible", "visible", { type: "checkbox" })
              : lens.property === "Opacity" ? setting("Opacity", "opacity", { type: "number", min: 0, max: 1, step: 0.05 })
                : setting("Line weight", "lineWeight", { type: "number", min: 0.1, max: 6, step: 0.1 })]
          : setting("Map property", "mapping", { choices: propertyNames.filter(k => lens.mode !== "Numeric" || properties[k].numeric) }),
        lens.mode === "Numeric" && [setting("Gradient start", "min", { type: "number", step: 0.1 }),
          setting("Gradient end", "max", { type: "number", step: 0.1 })],
        lens.mode !== "Fixed" && note("Missing values use grey.")),
        section("Order", read("Position", (index + 1) + " of " + value.lenses.length),
          bar(command("Move up", () => moveLens(key, -1), { disabled: index === 0 }),
            command("Move down", () => moveLens(key, 1), { disabled: index === value.lenses.length - 1 })),
          bar(command("Inspect Scene", () => app.select({ type: "scene", id })), command("Delete Lens", () => {
            draft(s => { s.lenses = s.lenses.filter(l => l.id !== key); });
            app.select({ type: "scene", id });
          }))));
    }
    function moveLens(lensId, direction) {
      draft(s => {
        const index = s.lenses.findIndex(l => l.id === lensId);
        const next = index + direction;
        if (next < 0 || next >= s.lenses.length) return;
        [s.lenses[index], s.lenses[next]] = [s.lenses[next], s.lenses[index]];
      }, true);
    }
  } else if (type === "canvas") {
    const gen = app.generator();
    body.append(section("Composition", read("Sheet", resource.code), read("Elements", resource.elements.length),
      read("Source", gen?.name ?? "Missing generator"), bar(command("Open Canvas", () => app.open(entity)),
        gen && command("Inspect generator", () => app.select({ type: "component", id: gen.id }))),
      resource.elements.map(el => command(el.name, () => app.select({ type: "element", id, key: el.id }), { class: "inspector-link" }))));
  } else if (type === "element") {
    editable = Boolean(app.generator());
    body.append(section("Generated element", read("Type", resource.type), read("Canvas", app.project.sheets.find(s => s.id === id).name),
      note("These fields are declared by the drawing generator.")));
    if (editable) body.append(section("Authored layout", ...elementFields.filter(f => Object.hasOwn(resource.values, f.key))
      .map(f => prop(f.label, f.key, f)),
    Object.hasOwn(value, "view") && prop("Referenced View", "view", { choices: project.views.map(v => [v.id, v.name]) }),
    Object.hasOwn(value, "scene") && prop("Referenced Scene", "scene", { choices: project.scenes.map(s => [s.id, s.name]) })));
    else body.append(note("The drawing generator is missing."));
  } else if (type === "preset") {
    editable = true;
    body.append(section("Browser configuration", prop("Preset name", "name"),
      prop("Perspective", "tab", { choices: ["All", "Model", "Canvases", "Components", "Views", "Scenes"] }),
      queryEditor(value.query, (query, redraw = true) => draft(v => { v.query = query; }, redraw), "Preset filter"),
      prop("Group by", "group", { choices: [["", "None"], ...propertyNames] }),
      prop("Then group by", "nested", { choices: [["", "None"], ...propertyNames] }),
      prop("Sort by", "sort", { choices: ["Name", ...propertyNames] }),
      prop("Displayed property", "columns", { choices: [["", "None"], ...propertyNames] }),
      bar(command("Apply", () => app.applyPreset(id)), command("Duplicate", () => app.createPreset(copy(resource))),
        command("Delete", () => app.deletePreset(id)))));
  }
  if (editable) {
    const status = h("span", { class: "draft-status" });
    footer.append(bar(command("Save", () => {
      const invalid = [...body.querySelectorAll("input")].find(input => !input.checkValidity());
      if (invalid) { invalid.reportValidity(); return; }
      app.save(author);
    }, { class: "primary", "data-save": "" }),
    command("Discard", () => app.discard(author), { "data-discard": "" }), status));
    panel.draftAuthor = author;
    updateInspectorDraft(app);
  } else panel.draftAuthor = null;
  body.scrollTop = scroll;
  if (focusLabel) [...body.querySelectorAll("[aria-label]")].find(el => el.getAttribute("aria-label") === focusLabel)?.focus({ preventScroll: true });
}

export function updateInspectorDraft(app) {
  const panel = app.panels.inspector;
  const entry = panel.draftAuthor;
  if (!entry) return;
  const dirty = app.drafts.has(app.key(entry));
  panel.querySelector("[data-save]").disabled = !dirty;
  panel.querySelector("[data-discard]").disabled = !dirty;
  panel.querySelector(".draft-status").textContent = dirty ? "Unsaved draft" : "Saved for this session";
  const count = panel.querySelector("[data-lens-count]");
  if (count) {
    const lens = app.resource(app.selection);
    count.textContent = app.rt.all().filter(object => lensMatches(object, lens)).length + " objects";
  }
}
