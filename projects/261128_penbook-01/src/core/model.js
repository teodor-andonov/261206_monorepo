import { invariant, record, own, identifier, number, assertJson, copyJson, snapshot, freshId } from './json.js';
import { extent, defaultPlacement, placement } from '../layouts/model.js';
import { validatePresetShape } from '../presets/schema.js';
import { mimeType, ResourceStore } from '../resources/store.js';

function makeContainer({
  id = freshId(),
  common = {},
  placement: pos = defaultPlacement(),
  layout = { type: "flow", direction: "vertical", gap: 8, padding: 0 },
  extent: dimensions = { x: { mode: "fixed", value: 800 }, y: { mode: "auto" } },
  appearance = {},
  children = []
} = {}) {
  return copyJson({
    id, kind: "container", common, placement: pos, layout,
    extent: dimensions, appearance, children
  });
}

function makeContent(registry, type, {
  id = freshId(),
  common = {},
  placement: pos = defaultPlacement(),
  properties = {},
  data
} = {}) {
  const module = registry.require("content", type);
  return copyJson({
    id, kind: "content", type, common, placement: pos, properties,
    data: data === undefined ? copyJson(module.defaultData) : data
  });
}

function makeDocument({
  id = freshId(),
  title = "Untitled",
  metadata = {},
  root,
  preset = { view: "scroll", mode: "composition" },
  resources = {}
} = {}) {
  const r = copyJson(root ?? makeContainer());
  r.placement = null;
  return copyJson({ format: "penbook", schemaVersion: 1, id, title, metadata, root: r, preset, resources });
}

function walk(root, visit, parent = null) {
  visit(root, parent);
  if (root.kind === "container") {
    for (const child of root.children) walk(child, visit, root);
  }
}

function indexBlocks(doc) {
  const index = new Map();
  walk(doc.root, (block, parent) => {
    invariant(!index.has(block.id), `block.${block.id}`, "duplicate block ID");
    index.set(block.id, { block, parent });
  });
  return index;
}

function effectiveProperties(registry, block) {
  if (block.kind === "content") {
    return snapshot({ ...registry.get("content", block.type)?.defaultProperties, ...block.properties });
  }
  return snapshot(block.appearance);
}

function effectiveCommon(block) {
  return snapshot({ visible: true, locked: false, ...block.common });
}

function effectiveModuleProperties(module, block) {
  return snapshot({ ...module.defaultProperties, ...block.properties });
}

function moduleReferences(module, block) {
  if (!module?.references) return { resources: [], blocks: [] };

  const refs = module.references({
    data: block.data, properties: effectiveModuleProperties(module, block)
  }) ?? {};
  record(refs, `${block.id}.references`);

  const result = { resources: refs.resources ?? [], blocks: refs.blocks ?? [] };
  for (const [key, ids] of Object.entries(result)) {
    invariant(Array.isArray(ids), `${block.id}.references.${key}`, "expected array");
    for (const id of ids) identifier(id, `${block.id}.references.${key}`);
  }
  return result;
}

function validateDocument(doc, registry, resources = new ResourceStore()) {
  assertJson(doc);
  record(doc, "document");
  invariant(doc.format === "penbook", "format", "expected penbook");
  invariant(doc.schemaVersion === 1, "schemaVersion", "unsupported schema version");
  identifier(doc.id, "document.id");
  invariant(typeof doc.title === "string", "title", "expected text");
  record(doc.metadata, "metadata");
  if (own(doc.metadata, "tags")) {
    invariant(
      Array.isArray(doc.metadata.tags) && doc.metadata.tags.every(t => typeof t === "string"),
      "metadata.tags", "expected text tags"
    );
  }

  validatePresetShape(doc.preset, registry);
  record(doc.resources, "resources");

  for (const [id, meta] of Object.entries(doc.resources)) {
    identifier(id, "resources.id");
    record(meta, `resources.${id}`);
    mimeType(meta.mime, `resources.${id}.mime`);
    number(meta.byteLength, `resources.${id}.byteLength`, { integer: true, min: 0 });
    const bytes = resources.info(id);
    invariant(bytes, `resources.${id}`, "missing binary payload");
    invariant(bytes.mime === meta.mime && bytes.byteLength === meta.byteLength,
      `resources.${id}`, "binary metadata mismatch");
  }

  const ids = new Set();
  const references = [];
  const diagnostics = [];

  function validateCommon(block, path) {
    record(block.common, `${path}.common`);
    if (own(block.common, "name")) {
      invariant(typeof block.common.name === "string", `${path}.common.name`, "expected text");
    }
    for (const key of ["visible", "locked"]) {
      if (own(block.common, key)) {
        invariant(typeof block.common[key] === "boolean", `${path}.common.${key}`, "expected boolean");
      }
    }
  }

  function validateContainer(block, path) {
    invariant(!["type", "data", "properties"].some(key => own(block, key)),
      path, "container cannot own atomic content fields");
    record(block.layout, `${path}.layout`);
    const layout = registry.require("layout", block.layout.type);
    layout.validate(block.layout, `${path}.layout`);
    extent(block.extent, `${path}.extent`);

    if (["x", "y"].some(k => block.extent[k].mode === "unbounded")) {
      invariant(layout.supportsUnbounded === true, `${path}.extent`,
        "unbounded extent requires a layout declaring support");
    }

    record(block.appearance, `${path}.appearance`);
    if (own(block.appearance, "clip")) {
      invariant(typeof block.appearance.clip === "boolean", `${path}.appearance.clip`, "expected boolean");
    }
    for (const key of ["background", "border"]) {
      if (own(block.appearance, key)) {
        invariant(typeof block.appearance[key] === "string", `${path}.appearance.${key}`, "expected CSS string");
      }
    }
    invariant(Array.isArray(block.children), `${path}.children`, "expected children array");
    block.children.forEach((child, i) => validateBlock(child, `${path}.children[${i}]`, block));
  }

  function validateContent(block, path) {
    invariant(!["children", "layout", "extent", "appearance"].some(key => own(block, key)),
      path, "atomic content cannot own composition children or container fields");
    identifier(block.type, `${path}.type`);
    record(block.properties, `${path}.properties`);
    invariant(own(block, "data"), `${path}.data`, "missing payload");
    const module = registry.get("content", block.type);

    if (module) {
      module.validate({ data: block.data, properties: effectiveModuleProperties(module, block), path });
      references.push({ id: block.id, ...moduleReferences(module, block) });
      module.validateResources?.({ data: block.data, properties: effectiveModuleProperties(module, block), resources: doc.resources, path });
    } else {
      diagnostics.push({
        code: "unsupported-content",
        blockId: block.id,
        type: block.type,
        message: `Unsupported content type: ${block.type}`
      });
    }
  }

  function validateBlock(block, path, parent) {
    record(block, path);
    identifier(block.id, `${path}.id`);
    invariant(!ids.has(block.id), `${path}.id`, `duplicate ID ${block.id}`);
    ids.add(block.id);
    validateCommon(block, path);

    if (parent) {
      placement(block.placement, `${path}.placement`, registry);
      registry.require("layout", parent.layout.type).validateChild(parent, block, `${path}.placement`);
    } else {
      invariant(block.placement === null, `${path}.placement`, "root has no parent placement");
    }

    if (block.kind === "container") validateContainer(block, path);
    else if (block.kind === "content") validateContent(block, path);
    else throw new Error(`${path}.kind: unsupported block kind`);
  }

  invariant(doc.root?.kind === "container", "root", "root must be a container");
  validateBlock(doc.root, "root", null);

  for (const refs of references) {
    for (const id of refs.resources) {
      invariant(own(doc.resources, id), `block.${refs.id}.resources.${id}`, "missing resource reference");
    }
    for (const id of refs.blocks) {
      invariant(ids.has(id), `block.${refs.id}.blocks.${id}`, "missing block reference");
    }
  }
  // Reuse the normal composition validator for independent template subtrees.
  // Minimal preset prevents recursive template validation; references are scoped to each template.
  const checkTemplate = (root, label) => {
    try {
      const sample = makeDocument({id:"preset-validation", root, resources:doc.resources});
      const result = validateDocument(sample, registry, resources);
      invariant(!result.length, label, "template contains unsupported content");
    } catch (error) { throw new Error(label + ": " + error.message); }
  };
  for (const key of ["document","page"]) {
    const root = doc.preset.templates?.[key];
    if(root)checkTemplate(root,"preset.templates."+key);
  }
  const defaults=doc.preset.defaults;
  if(defaults?.container)checkTemplate(makeContainer({...defaults.container,id:"defaults-root",placement:null}),"preset.defaults.container");
  for(const [type,options] of Object.entries(defaults?.content||{})){
    const child=makeContent(registry,type,{id:"defaults-child",common:options.common||{},properties:options.properties||{},
      placement:{drawOrder:0,size:options.size||defaultPlacement().size,byLayout:{flow:{}}}});
    checkTemplate(makeContainer({id:"defaults-root",placement:null,children:[child]}),"preset.defaults.content."+type);
  }
  return diagnostics;
}

export { makeContainer, makeContent, makeDocument, walk, indexBlocks, effectiveProperties, effectiveCommon, effectiveModuleProperties, moduleReferences, validateDocument };
