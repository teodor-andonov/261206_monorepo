import { cloneBlock } from "./blocks.js";

const paragraph = { id: "text", kind: "content", type: "markdown", data: { markdown: "" } };
const note = { id: "note", kind: "container", layout: "vertical-flow", width: 680, children: [paragraph] };
const page = { id: "page", kind: "container", layout: "vertical-flow", width: 660, height: 860, padding: 50,
  background: "#fffefa", clip: true, children: [paragraph] };
export const panelNames = ["hierarchy", "properties", "tools", "explorer"];

export const builtInPresets = new Map([
  ["Standard", { view: "scroll", mode: "content" }],
  ["Text note", { view: "scroll", mode: "content", documentTemplate: note }],
  ["Freeform board", { view: "canvas", mode: "composition", documentTemplate: {
    id: "board", kind: "container", layout: "freeform", width: "unbounded", height: "unbounded", children: [],
  } }],
  ["Grid sheet", { view: "scroll", mode: "composition", documentTemplate: {
    id: "sheet", kind: "container", layout: "grid", width: 840, height: 520,
    columns: 3, rows: 3, gap: 14, padding: 24, children: [],
  } }],
  ["Paged notebook", { view: "paged", mode: "content", pageTemplate: page }],
]);

const settingsKey = "penbook.app-presets";

export function appPresets() {
  try { return new Map(JSON.parse(localStorage.getItem(settingsKey) ?? "[]")); }
  catch { return new Map(); }
}

export function storePreset(name, preset) {
  const current = appPresets();
  current.set(name, preset);
  localStorage.setItem(settingsKey, JSON.stringify([...current]));
}

export function configuredDocument(preset, title) {
  const root = cloneBlock(preset.documentTemplate ?? (preset.view === "paged"
    ? { id: "pages", kind: "container", layout: "vertical-flow", children: [preset.pageTemplate ?? page] }
    : note));
  return { format: "penbook", version: 1, id: crypto.randomUUID(), title, root, preset: structuredClone(preset) };
}

export function newPage(root, preset) {
  const copy = cloneBlock(preset.pageTemplate ?? page);
  root.children.push(copy);
  return copy;
}

export function documentFromTemplate(document) {
  return {
    ...document,
    id: crypto.randomUUID(),
    title: document.title + " copy",
    root: cloneBlock(document.root),
  };
}
