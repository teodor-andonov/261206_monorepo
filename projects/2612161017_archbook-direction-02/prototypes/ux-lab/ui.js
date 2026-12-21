import { Box, Camera, ChevronDown, ChevronRight, CircleDashed, Eye, EyeOff, Focus, GitBranch, Layers3,
  ListTree, PanelRight, SlidersHorizontal, Square, Shapes, Workflow } from "lucide";
import { icon } from "../../src/app/dom.js";
import { activatePanel, movePanel, stackContaining } from "../../src/app/docking/layout-core.js";
import { zoneAt } from "../../src/app/docking/dock-target.js";
import { pair, properties } from "./fixture.js";

export { icon, Box, Camera, ChevronDown, ChevronRight, CircleDashed, Eye, EyeOff, Focus, GitBranch,
  Layers3, ListTree, PanelRight, SlidersHorizontal, Square, Shapes, Workflow };
export const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (value === true) el.setAttribute(key, "");
    else if (value !== false && value != null) el.setAttribute(key, value);
  }
  el.append(...children.flat(Infinity).filter(value => value != null && value !== false));
  return el;
};
export const svg = (tag, attrs = {}, ...children) => {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  el.append(...children.flat(Infinity).filter(value => value != null && value !== false));
  return el;
};
export const btn = (label, fn, attrs = {}) => h("button", { type: "button", onclick: fn, ...attrs }, label);
export const iconBtn = (glyph, label, fn, attrs = {}) =>
  btn(icon(glyph), fn, { "aria-label": label, title: label, class: "icon-button", ...attrs });

export function select(label, options, value, onChange) {
  const field = h("select", { "aria-label": label, title: label,
    onchange: e => onChange(e.target.value) },
    options.map(option => Array.isArray(option) ? h("option", { value: option[0] }, option[1]) : h("option", { value: option }, option)));
  field.value = value ?? "";
  return field;
}
export const labeled = (label, child, unit) =>
  h("label", { class: "field" }, h("span", {}, label), child, unit && h("span", { class: "unit" }, unit));
export function field(label, value, onChange, options = {}) {
  const { type = "text", unit, min, max, step, choices } = options;
  if (choices) return labeled(label, select(label, choices, value, onChange), unit);
  const control = h("input", { type, "aria-label": label, min, max, step, required: type === "number" });
  if (type === "checkbox") control.checked = value;
  else control.value = value ?? "";
  control.addEventListener(type === "checkbox" ? "change" : "input", () => {
    if (!control.checkValidity()) return;
    onChange(type === "checkbox" ? control.checked : type === "number" ? Number(control.value) : control.value.trim());
  });
  return labeled(label, control, unit);
}
export const read = (label, value) => h("div", { class: "field readonly" }, h("span", {}, label),
  h("span", {}, value ?? "—"));
export const note = content => h("p", { class: "note" }, content);
export const bar = (...children) => h("div", { class: "toolbar" }, children);
export const section = (title, ...children) => h("section", { class: "section" }, h("h3", {}, title), children);

export function queryEditor(query = pair(), onChange, label = "Query", keys = Object.keys(properties)) {
  const prop = properties[query.prop];
  const operators = ["is", "is not", ...(prop?.numeric ? ["≥", "≤"] : ["contains"]), "missing"];
  const value = h("input", { "aria-label": label + " value", type: prop?.numeric ? "number" : "text", step: "any",
    oninput: e => onChange({ ...query, value: e.target.value }, false) });
  value.value = query.value;
  return h("div", { class: "query", role: "group", "aria-label": label },
    select(label + " property", [["", "Any object"], ...keys.map(k => [k, k + (properties[k].unit ? " (" + properties[k].unit + ")" : "")])],
      query.prop, key => onChange(pair(key, "is", properties[key]?.values?.[0] ?? ""))),
    prop && select(label + " operator", operators, query.op, op => onChange({ ...query, op })),
    prop && query.op !== "missing" && (prop.values && query.op !== "contains"
      ? select(label + " value", prop.values, query.value, next => onChange({ ...query, value: next })) : value));
}

const panelLabels = { project: ["Browser", ListTree], inspector: ["Inspector", PanelRight],
  viewer: ["Model", Box], canvas: ["Canvas", Square], definition: ["Graph", Workflow] };
const stack = (id, ...tabs) => ({ kind: "stack", id, tabs, active: tabs[0] });
const split = (axis, ratio, a, b) => ({ kind: "split", axis, ratio, a, b });
const initialDock = () => split("x", 0.20, stack("s1", "project"),
  split("x", 0.72, split("y", 0.60, stack("s2", "viewer"), stack("s4", "definition")),
    split("y", 0.55, stack("s3", "inspector"), stack("s5", "canvas"))));

export function dock(host, contents) {
  let layout = initialDock();
  let dragged, hovered, maximized;
  const clear = () => {
    hovered?.removeAttribute("data-zone");
    hovered = undefined;
  };
  function render() {
    function renderNode(node) {
      if (node.kind === "split") {
        const first = renderNode(node.a);
        const grip = h("div", { class: "split-grip", role: "separator", tabindex: "0",
          title: "Resize panels", "aria-orientation": node.axis === "x" ? "vertical" : "horizontal" });
        const wrap = h("div", { class: "split " + node.axis }, first, grip, renderNode(node.b));
        function resize(ratio) {
          node.ratio = Math.max(0.14, Math.min(0.86, ratio));
          first.style.flex = "0 0 calc(" + node.ratio * 100 + "% - 3px)";
          grip.setAttribute("aria-valuenow", Math.round(node.ratio * 100));
        }
        resize(node.ratio);
        grip.onpointerdown = event => {
          event.preventDefault();
          grip.setPointerCapture(event.pointerId);
          const box = wrap.getBoundingClientRect();
          grip.onpointermove = e => resize(node.axis === "x" ? (e.clientX - box.left) / box.width : (e.clientY - box.top) / box.height);
          grip.onlostpointercapture = () => { grip.onpointermove = null; };
        };
        grip.onkeydown = e => {
          const index = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].indexOf(e.key);
          if (index < 0) return;
          e.preventDefault();
          resize(node.ratio + (index % 2 ? 0.04 : -0.04));
        };
        return wrap;
      }
      const tabs = h("div", { class: "dock-tabs" });
      const wrapper = h("section", { class: "dock-stack", "aria-label": panelLabels[node.active][0] + " panel",
        "data-dock": node.active }, tabs, contents[node.active]);
      node.tabs.forEach(id => {
        const [name, glyph] = panelLabels[id];
        const tab = btn([icon(glyph), name], () => { layout = activatePanel(layout, id); render(); },
          { class: id === node.active ? "active" : "", draggable: "true", "aria-pressed": String(id === node.active),
            title: "Drag " + name + " to dock it elsewhere" });
        tab.ondragstart = e => {
          if (maximized) { e.preventDefault(); return; }
          e.dataTransfer.setData("application/x-archbook-panel", id);
          e.dataTransfer.effectAllowed = "move";
          dragged = id;
        };
        tab.ondragend = () => { dragged = undefined; clear(); };
        tabs.append(tab);
      });
      tabs.append(btn(maximized ? "↙" : "↗", () => { maximized = maximized ? null : node.active; render(); },
        { class: "icon-button maximize", title: maximized ? "Restore layout" : "Maximize " + panelLabels[node.active][0],
          "aria-label": maximized ? "Restore layout" : "Maximize " + panelLabels[node.active][0] }));
      wrapper.ondragover = e => {
        if (!dragged) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        const zone = zoneAt(wrapper.getBoundingClientRect(), e.clientX, e.clientY);
        if (hovered !== wrapper) clear();
        hovered = wrapper;
        wrapper.dataset.zone = zone;
      };
      wrapper.ondragleave = e => { if (!wrapper.contains(e.relatedTarget)) clear(); };
      wrapper.ondrop = e => {
        if (!dragged) return;
        e.preventDefault();
        layout = movePanel(layout, dragged, node.id, wrapper.dataset.zone ?? "center");
        dragged = undefined;
        clear();
        render();
      };
      return wrapper;
    }
    host.replaceChildren(renderNode(maximized ? stackContaining(layout, maximized) : layout));
  }
  render();
  return {
    reveal(id) {
      const target = stackContaining(layout, id);
      if (!target || (target.active === id && (!maximized || maximized === id))) return;
      if (maximized) maximized = id;
      layout = activatePanel(layout, id);
      render();
    },
    reset() { maximized = null; layout = initialDock(); render(); },
  };
}
