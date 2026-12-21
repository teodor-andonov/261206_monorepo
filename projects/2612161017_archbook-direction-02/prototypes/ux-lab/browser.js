import { matches } from "./domain.js";
import { properties } from "./fixture.js";
import { h, bar, btn, icon, iconBtn, select, note, queryEditor, Box, Camera, ChevronDown, ChevronRight,
  Eye, EyeOff, Focus, GitBranch, Layers3, ListTree, Shapes, SlidersHorizontal, Square, Workflow } from "./ui.js";

const perspectives = ["All", "Model", "Canvases", "Components", "Views", "Scenes"];
const glyphs = { object: Box, component: Workflow, input: GitBranch, output: Layers3, collection: Layers3,
  canvas: Square, element: Square, view: Camera, scene: Layers3, lens: Focus, definition: Shapes, preset: ListTree };

export function renderBrowser(app) {
  const { browse, rt, project, selection } = app;
  const scroll = app.panels.project.querySelector(".tree")?.scrollTop ?? 0;
  const set = (patch, focus) => {
    Object.assign(browse.config, patch);
    app.refresh("browser");
    if (focus) {
      const replacement = app.panels.project.querySelector('[aria-label="' + focus.label + '"]');
      replacement?.focus();
      if (focus.position != null) replacement?.setSelectionRange(focus.position, focus.position);
    }
  };
  const config = browse.config;
  const tabs = h("div", { class: "browser-tabs", role: "group", "aria-label": "Browser perspectives" },
    perspectives.map(tab => btn(tab, () => set({ tab }), { "aria-pressed": String(config.tab === tab) })));
  const preset = select("Browser preset", [["", "Working configuration"], ...project.presets.map(p => [p.id, p.name])],
    browse.preset, id => app.applyPreset(id));
  const search = h("input", { type: "search", "aria-label": "Search Browser", placeholder: "Search " + config.tab.toLowerCase() });
  search.value = browse.search;
  search.oninput = () => {
    browse.search = search.value;
    set({}, { label: "Search Browser", position: search.selectionStart });
  };
  const controls = h("div", { class: "browser-controls" },
    bar(preset, iconBtn(SlidersHorizontal, "Configure Browser", () => { browse.configure = !browse.configure; app.refresh("browser"); },
      { "aria-expanded": String(browse.configure) }),
    btn("+ Preset", () => app.createPreset(), { title: "Create preset from working configuration" })),
    bar(search));

  const keys = Object.keys(properties);
  if (browse.configure) {
    controls.append(h("div", { class: "browser-query" },
      queryEditor(config.query, (query, redraw = true) => {
        const input = document.activeElement;
        set({ query }, redraw ? null : { label: "Browser filter value", position: input.selectionStart });
      }, "Browser filter", keys),
      bar(select("Group by", [["", "No grouping"], ...keys], config.group, group => set({ group })),
        select("Then group by", [["", "No subgroup"], ...keys], config.nested, nested => set({ nested }))),
      bar(select("Sort by", ["Name", ...keys], config.sort, sort => set({ sort })),
        select("Displayed property", [["", "No property column"], ...keys], config.columns, columns => set({ columns }))),
      bar(btn("Inspect preset", () => app.select({ type: "preset", id: browse.preset }), { disabled: !browse.preset }),
        btn("Save to preset", () => app.saveBrowsePreset(), { disabled: !browse.preset }))));
  }
  const tree = h("div", { class: "tree", role: "group", "aria-label": "Project entities" });
  const needle = browse.search.trim().toLowerCase();
  const searching = label => !needle || label.toLowerCase().includes(needle);
  const target = (type, id, extra = {}) => ({ type, id, ...extra });
  const r = (name, entity, children = [], options = {}) => ({ name, entity, children, options });
  const category = (name, children, open = true) => r(name, null, children, { key: name, open });
  const modelObjects = rt.all().filter(o => matches(o, config.query) &&
    searching([o.name, ...Object.values(o.props)].join(" ")));
  const order = (a, b) => {
    const get = o => config.sort === "Name" ? o.name : o.props[config.sort];
    return String(get(a) ?? "").localeCompare(String(get(b) ?? ""), "en", { numeric: true });
  };
  const objects = list => list.map(o => r(o.name, target("object", o.id), [],
    { meta: config.columns ? (o.props[config.columns] ?? "—") : o.props.Kind }));
  function grouped(list, keys, trail = []) {
    if (!keys.length) return objects(list);
    const [key, ...rest] = keys, buckets = new Map();
    list.forEach(o => {
      const value = o.props[key] ?? "Missing";
      if (!buckets.has(value)) buckets.set(value, []);
      buckets.get(value).push(o);
    });
    return [...buckets].sort(([a], [b]) => String(a).localeCompare(String(b), "en", { numeric: true }))
      .map(([value, items]) => {
        const name = key + " · " + value;
        const path = [...trail, name];
        return r(name, target("collection", JSON.stringify(path), { name, refs: items.map(o => o.id) }),
          grouped(items, rest, path), { meta: items.length });
      });
  }
  function onlySearch(nodes) {
    if (!needle) return nodes;
    return nodes.flatMap(entry => {
      if (searching(entry.name)) return [entry];
      const children = onlySearch(entry.children);
      return children.length ? [{ ...entry, children }] : [];
    });
  }
  const instanceRows = project.nodes.map(n => {
    const d = rt.def(n);
    const status = app.running.has(n.id) ? "running" : rt.status(n.id);
    return r(n.name, target("component", n.id), [
      ...d.inputs.map(([role]) => r("Input · " + role, target("input", n.id, { key: role }), objects(rt.input(n.id, role)),
        { meta: rt.input(n.id, role).length })),
      r("Output · " + d.output, target("output", n.id), objects(rt.output(n.id)), { meta: rt.output(n.id).length }),
    ], { meta: status, status });
  });
  const views = project.views.map(v => r(v.name, target("view", v.id), [], {
    meta: app.model.viewId === v.id ? "Active" : project.defaultView === v.id ? "Default" : "",
  }));
  const scenes = project.scenes.map(s => r(s.name, target("scene", s.id),
    s.lenses.map(l => r(l.name, target("lens", s.id, { key: l.id }))),
    { meta: app.model.sceneId === s.id ? "Active" : project.defaultScene === s.id ? "Default" : "" }));
  const canvases = project.sheets.map(s => r(s.name, target("canvas", s.id),
    s.elements.map(e => r(e.name, target("element", s.id, { key: e.id }), [], { meta: e.type })),
    { meta: app.canvasId === s.id ? "Open" : s.code }));
  const defRows = project.definitions.map(d => {
    const count = project.nodes.filter(n => n.def === d.id).length;
    return r(d.name, target("definition", d.id), [], { meta: count ? count + " linked" : "Unused" });
  });
  const presets = project.presets.map(p => r(p.name, target("preset", p.id)));
  const groups = {
    Model: grouped(modelObjects.sort(order), [config.group, config.nested].filter(Boolean)),
    Canvases: onlySearch(canvases),
    Components: [category("Instances", onlySearch(instanceRows)), category("Available definitions", onlySearch(defRows), config.tab === "Components")],
    Views: onlySearch(views), Scenes: onlySearch(scenes), "Browser presets": onlySearch(presets),
  };
  const rows = config.tab === "All" ? Object.entries(groups).map(([label, entries]) =>
    category(label, entries, label === "Components" || Boolean(needle)))
    : config.tab === "Components" ? groups.Components : groups[config.tab];

  function append(entry, depth, branch) {
    const { name, entity, children, options } = entry;
    const path = branch + "/" + (entity ? [entity.type, entity.id, entity.key].join("/") : options.key ?? name);
    const expanded = browse.expanded.get(path) ?? (options.open || Boolean(needle));
    const row = h("div", { class: "tree-row" + (entity && app.isSelected(entity) ? " selected" : ""),
      "data-type": entity?.type ?? "category", "data-selection-key": entity ? app.key(entity) : null });
    row.style.setProperty("--depth", depth);
    const toggle = () => { browse.expanded.set(path, !expanded); app.refresh("browser"); };
    row.append(children.length || !entity
      ? iconBtn(expanded ? ChevronDown : ChevronRight, (expanded ? "Collapse " : "Expand ") + name, toggle,
        { "aria-expanded": String(Boolean(expanded)) })
      : h("span", { class: "tree-spacer" }));
    const label = btn([entity && glyphs[entity.type] ? icon(glyphs[entity.type]) : null,
      h("span", { class: "tree-name" }, name), options.meta != null && h("small", { class: "tree-meta " + (options.status ?? "") }, options.meta)],
      entity ? () => {} : toggle, { class: "tree-label", title: name,
        "aria-label": name, "aria-pressed": entity ? String(app.isSelected(entity)) : null });
    if (entity) {
      app.bindEntity(label, entity, true, "browser");
      row.oncontextmenu = e => app.context(e, entity);
      row.onkeydown = e => {
        if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) app.context(e, entity);
      };
    }
    row.append(label);
    const ids = entity ? app.ids(entity) : [];
    if (ids.length) {
      const shown = ids.some(id => app.isVisible(id));
      row.append(iconBtn(shown ? Eye : EyeOff, (shown ? "Hide " : "Show ") + name, () => app.toggleVisibility(entity)),
        iconBtn(Focus, "Isolate " + name, () => app.isolate(entity)));
    }
    tree.append(row);
    if (expanded) children.forEach(child => append(child, depth + 1, path));
  }
  rows.forEach(row => append(row, 0, ""));
  if (!rows.length) tree.append(note("No matching entities."));
  const count = config.tab === "Model" ? modelObjects.length + " objects" : "Project entities";
  app.panels.project.replaceChildren(tabs, controls, tree,
    h("footer", { class: "panel-footer" }, count,
      selection && selection.type === "object" ? " · Object selected" : ""));
  tree.scrollTop = scroll;
}
