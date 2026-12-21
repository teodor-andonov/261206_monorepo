import { panelNames } from "./presets.js";
import { sizeModes } from "./spatial.js";
import { validateResources } from "./resources.js";

export const contentModules = new Map();
export const layouts = new Map();
export const views = new Map();

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function record(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function identifier(value) {
  return typeof value === "string" && value.trim() !== "";
}

export function validateDocument(document) {
  return validate(document);
}

function validate(document, verifiedResources) {
  requireValue(record(document) && document.format === "penbook" && document.version === 1,
    "Expected a Penbook version 1 document.");
  requireValue(identifier(document.id) && identifier(document.title), "The document needs an ID and title.");
  requireValue(record(document.preset) && views.has(document.preset.view), "Unsupported document view.");
  const { mode, panels, pageTemplate, documentTemplate, newContainer } = document.preset;
  requireValue(mode === undefined || ["composition", "content"].includes(mode), "Unsupported editing mode.");
  requireValue(panels === undefined || (record(panels) && Object.entries(panels).every(([key, value]) =>
    panelNames.includes(key) && typeof value === "boolean")), "Invalid preset panels.");
  requireValue(newContainer === undefined || (record(newContainer)
    && Object.entries(newContainer).every(([key, value]) => Number.isFinite(value)
      && (["gap", "padding"].includes(key) ? value >= 0 : ["width", "height"].includes(key) && value > 0))), "Invalid defaults for new containers.");
  for (const template of [pageTemplate, documentTemplate]) {
    if (template === undefined) continue;
    validateDocument({ format: "penbook", version: 1, id: "template", title: "Template",
      preset: { view: "scroll" }, root: template });
  }
  if (pageTemplate !== undefined) {
    requireValue(Number.isFinite(pageTemplate.width) && Number.isFinite(pageTemplate.height),
      "A page template requires a fixed width and height.");
  }
  requireValue(record(document.root) && document.root.kind === "container", "The root must be a container.");

  if (document.resources !== undefined) {
    requireValue(record(document.resources), "Resources must be keyed by ID.");
    validateResources(document.resources, verifiedResources);
  }
  const seen = new Set();
  const pending = [{ block: document.root, depth: 0 }];
  while (pending.length) {
    const { block, depth } = pending.pop();
    requireValue(depth <= 64, "The composition exceeds 64 levels of nesting.");
    requireValue(record(block) && identifier(block.id), "Every block needs an ID.");
    requireValue(!seen.has(block.id), "Duplicate block ID: " + block.id + ".");
    seen.add(block.id);

    for (const axis of ["width", "height"]) {
      requireValue(block[axis] === undefined || sizeModes.includes(block[axis])
        || (Number.isFinite(block[axis]) && block[axis] > 0),
        "Invalid " + axis + " for block " + block.id + ".");
    }
    for (const key of ["gap", "padding"]) {
      requireValue(block[key] === undefined || (Number.isFinite(block[key]) && block[key] >= 0),
        key[0].toUpperCase() + key.slice(1) + " must be a nonnegative number.");
    }
    for (const key of ["background", "border"]) {
      requireValue(block[key] === undefined || /^#[a-f\d]{6}$/i.test(block[key]), "Choose a six-digit hex " + key + ".");
    }
    requireValue(block.align === undefined || ["start", "center", "end", "stretch"].includes(block.align),
      "Unsupported alignment.");
    requireValue(block.clip === undefined || typeof block.clip === "boolean", "Invalid clipping setting.");
    requireValue(block.z === undefined || Number.isInteger(block.z), "Draw order must be an integer.");
    requireValue(block.placement === undefined || record(block.placement), "Invalid child placement.");
    if (block.kind === "container") {
      const layout = layouts.get(block.layout);
      requireValue(layout, "Unsupported layout in block " + block.id + ".");
      requireValue(Array.isArray(block.children), "Container " + block.id + " needs a children array.");
      layout.validate?.(block);
      for (const child of block.children) pending.push({ block: child, depth: depth + 1 });
      continue;
    }

    requireValue(block.kind === "content" && identifier(block.type) && record(block.data),
      "Invalid content block: " + block.id + ".");
    requireValue(!Object.hasOwn(block, "children"), "Content block " + block.id + " cannot own children.");
    contentModules.get(block.type)?.validate(block.data);
  }
  return document;
}

export function contentBlocks(block) {
  if (block.kind === "content") return [block];
  return block.children.flatMap(contentBlocks);
}

function sameResources(a = {}, b = {}) {
  const ids = Object.keys(a);
  return ids.length === Object.keys(b).length && ids.every(id =>
    Object.hasOwn(b, id) && a[id].mime === b[id].mime && a[id].bytes === b[id].bytes);
}

export class DocumentHistory {
  #past = [];
  #future = [];
  #lastTyping;
  #current;
  #saved;

  constructor(document, saved = false) {
    this.#current = validateDocument(document);
    if (saved) this.#saved = document;
  }

  get current() { return this.#current; }
  get dirty() { return this.#current !== this.#saved; }
  get canUndo() { return this.#past.length > 0; }
  get canRedo() { return this.#future.length > 0; }

  commit(change, typingBlock) {
    const next = structuredClone(this.#current);
    change(next);
    validate(next, this.#current.resources);
    const { resources, ...composition } = next;
    const { resources: oldResources, ...oldComposition } = this.#current;
    if (JSON.stringify(composition) === JSON.stringify(oldComposition) && sameResources(resources, oldResources)) return false;

    const now = performance.now();
    if (!typingBlock || typingBlock !== this.#lastTyping?.block || now - this.#lastTyping.time > 750) {
      this.#past.push(this.#current);
    }
    this.#lastTyping = typingBlock ? { block: typingBlock, time: now } : undefined;
    this.#future = [];
    this.#current = next;
    return true;
  }

  endTyping() { this.#lastTyping = undefined; }

  markSaved(snapshot) {
    this.#saved = snapshot;
    if (snapshot === this.#current) this.endTyping();
  }

  undo() {
    this.endTyping();
    if (!this.canUndo) return false;
    this.#future.push(this.#current);
    this.#current = this.#past.pop();
    return true;
  }

  redo() {
    this.endTyping();
    if (!this.canRedo) return false;
    this.#past.push(this.#current);
    this.#current = this.#future.pop();
    return true;
  }
}
