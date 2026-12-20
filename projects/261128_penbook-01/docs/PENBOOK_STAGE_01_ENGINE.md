# Penbook — Stage 01 engine

**Status:** Implemented model checkpoint, experimental schema version 1.
**Scope authority:** [Prototype 01](PENBOOK_PROTOTYPE_01.md). The architecture remains the target system definition, not a backlog. This document describes actual choices in the current implementation and what is still unverified.

## 1. Boundaries and implementation

Vanilla ECMAScript modules, no runtime dependencies, no DOM requirement for the composition model. The public model-level entry point is `src/index.js`. No previous implementation was consulted or migrated.

| Module | Responsibility |
|---|---|
| `core/json.js` | Strict JSON-tree validation, safe copies, immutable snapshots, IDs and path-aware invariant errors |
| `core/registry.js` | Explicit content, layout, view and format registry |
| `core/model.js` | Factories, tree/index lookup, stored/effective properties, complete document validation |
| `core/operations.js` | Generic insertion, removal, reordering/reparenting and subtree duplication |
| `core/engine.js` | Single document transaction/history owner; dirty state; scoped module context |
| `layouts/model.js` | Independent extent/placement validation and freeform, flow, grid model definitions; view IDs |
| `resources/store.js` | Binary store, immutable bytes, deduplication, copy-on-map-fork, object URL leases |
| `tests/smoke-module.js` | Test-only atomic type, default data/property declaration, reference enumeration/remap, scoped command and inert presentation hook |

No actual user-facing content modules, view implementations, renderer, format adapters or shell yet. The registry categories exist because the following stages need them, but no speculative dynamic plugin runtime or inter-module event bus exists.

## 2. Authored model and schema

`format: "penbook"` identifies the logical composition. `schemaVersion: 1` is experimental and deliberately not compatible with any previous experiment. A document is a JSON tree. A binary resource catalog holds only metadata; actual bytes belong to the runtime store.

A simplified source-only example using the test-only content type (see the complete [fixture](../tests/fixtures/source-only.json)):

```json
{
  "format": "penbook",
  "schemaVersion": 1,
  "id": "document-one",
  "title": "Model test",
  "metadata": { "tags": ["test"] },
  "root": {
    "id": "root",
    "kind": "container",
    "common": {},
    "placement": null,
    "layout": { "type": "flow", "direction": "vertical", "gap": 8 },
    "extent": { "x": { "mode": "fixed", "value": 800 }, "y": { "mode": "auto" } },
    "appearance": {},
    "children": [
      {
        "id": "note",
        "kind": "content",
        "type": "test-note",
        "common": { "name": "Note" },
        "placement": {
          "drawOrder": 0,
          "size": { "x": { "mode": "fit" }, "y": { "mode": "fit" } },
          "byLayout": { "flow": {} }
        },
        "properties": {},
        "data": { "text": "Hello", "asset": null, "target": null }
      }
    ]
  },
  "preset": { "view": "scroll", "mode": "composition" },
  "resources": {}
}
```

| Field | Meaning |
|---|---|
| Document `id`, `title`, `metadata` | Stable document identity, display title, basic metadata. Optional tags are strings. |
| Block `id`, `kind`, `common` | Stable identity unique within the document's authored tree; either container or atomic content. Common name optional, visible/locked default to true/false, respectively. |
| `placement` | Parent-context record. Root alone has null. Structural order is the parent children array, not draw order or grid coordinates. |
| Container `layout`, `extent`, `appearance`, `children` | Immediate-child arrangement, independent axis constraints, basic appearance, recursive ordered children. No atomic content fields. |
| Atomic `type`, `properties`, `data` | Module identity, explicit properties and native JSON-representable payload. No composition children or container fields. |
| `preset` | Initial preferred view and mode. Full preset library, snapshot editing, settings, templates and creation semantics belong to Stage 04. |
| `resources` | Map of resource ID to metadata including lowercase MIME and exact byte length; additional JSON metadata is retained. |

The initial factory uses a fixed-width, auto-height vertical flow root. IDs default to cryptographic UUIDs in secure browser contexts; tests can supply an ID factory. IDs are nonempty ASCII identifiers starting with an alphanumeric character, up to 128 characters, with dots, underscores and hyphens allowed. Resource IDs and document/block IDs are separate namespaces. Automatic block insertion and duplication retry collisions against the current tree; explicit source edits can deliberately change block identities. The document ID cannot change in a transaction. Opening another document will create another engine.

Authored source contains only explicit properties; `effectiveProperties()` overlays registered module defaults with stored overrides, shallowly, without modifying either. Common defaults are similarly derived. No named styles or reusable component resolution is implemented. Runtime selection, view, measurement, editing state and generated presentation do not belong in this model.

## 3. Spatial model choices

The model validates independent axis constraints and stores placements before the actual CSS rendering exists.

- Extent axes: `fixed` (positive finite value in logical CSS pixels), `auto`, `available`, `unbounded`. Only layouts declaring unbounded support may use that mode. Freeform is the built-in layout that does.
- Child size axes: `fixed` (positive finite value), `fit`, `fill`. Non-fixed axes do not carry a value. Ambiguous nested sizing/fill fallbacks and finite render bounds are decisions for the Stage 02 layout implementation.
- Freeform: `byLayout.freeform = { x, y, rotation? }`; coordinates are finite, may be negative. Rotation is only a stored optional field at this stage.
- Flow: `layout.direction` is vertical or horizontal. Placement follows structural sequence; its optional placement slot is an object. Grid: positive equal-track counts, one-based column/row starts, positive column/row spans; active spans must fit the parent grid. Counts/spans are capped at 10,000 per dimension at validation.
- Draw order is an independent signed safe integer. It does not reorder the tree. Ties and visual stacking will be resolved by Stage 02 rendering.
- `byLayout` retains placements for other registered layouts. Inactive placement records must be intrinsically valid but are not checked against the active parent grid. Conversion can restore retained coordinates; actual conversion and its approximation policy are Stage 02 work.
- Moving within one parent retains placement; reparenting to another container resets the active layout slot to that layout's default unless the caller supplies a valid full placement. Other slots, size and draw order remain. Stage 03 may compute transformed coordinates and pass them explicitly; this is not yet a coordinate-preserving geometric reparent operation.
- Appearance supports basic background/border strings and clipping flags. Rendering must apply a safe supported property vocabulary rather than injecting arbitrary active markup or unrestricted CSS. No HTML/CSS sanitisation claim is made at this checkpoint.

## 4. Module contracts

Register bundled modules before constructing an engine. The registry seals on successful engine construction, ensuring history is validated against a stable set of implementations.

### Content

Required fields: `id`, `defaultData` (JSON), `validate({data, properties, path})`. Default properties and property declarations are JSON objects, copied and frozen at registration. Validators receive resolved properties, not parent placement, and should be pure; throwing a path-aware error rejects the edit.

Optional callbacks: `references({data, properties})` returns resource/block ID arrays; `remapReferences({data, properties}, remap)` returns updated native data and stored properties when duplicating a subtree; `commands(context)` declares scoped commands. Mount/update/unmount and renderPresentation hooks can be registered, but DOM lifecycle and real presentation signatures are deliberately not finalised until actual renderer consumers exist.

```js
import { makeRegistry, makeDocument, Engine } from './src/index.js';

const registry = makeRegistry();
registry.register('content', {
  id: 'example',
  defaultData: { text: '' },
  defaultProperties: { tone: 'plain' },
  properties: { tone: { type: 'enum', options: ['plain', 'accent'] } },
  validate({ data, properties, path }) {
    if (typeof data.text !== 'string') throw Error(path + ': invalid text');
    if (!['plain', 'accent'].includes(properties.tone)) throw Error(path + ': invalid tone');
  }
});

const engine = new Engine({ document: makeDocument(), registry });
const id = engine.transact('Insert', tx =>
  tx.addContent(engine.document.root.id, 'example')
).value;
const context = engine.context(id);
context.commit('Write', payload => { payload.data.text = 'A note'; });
engine.undo();
engine.redo();
```

This example demonstrates extensibility; it is not a fourth user-facing content module. The real test module is registered only from tests. Its presentation hook returns an inert descriptor as evidence of generic dispatch, not HTML and not a visual browser test.

Context exposes the block's ID/type, frozen data, stored and effective properties, shared read-only resource access/URL leases, and a scoped commit. The commit callback edits only cloned `{data, properties}` and may import resource bytes through the scoped service. It cannot directly mutate another block, the document tree, history or disk. Bundled modules are trusted application code, not sandboxed third-party plugins. Transient internal editor state and UI host services will be introduced with the actual lifecycle.

Unknown content types are preserved as opaque JSON with an `unsupported-content` diagnostic. Generic operations continue to work; no unknown payload is executed or interpreted. Stage 02 must display the safe placeholder. A known module declares its references so validation can reject missing resources/blocks. Duplicating a subtree assigns fresh IDs, remaps declared internal block references, preserves references outside the subtree and shares asset IDs. Incorrect remapping or an absent required remapper is rejected. Opaque unknown payloads cannot be reference-remapped semantically; their raw data is preserved unchanged.

### Layout, view and format

Layout registration owns `validate(layout, path)`, `validatePlacement(record, path)`, `validateChild(parent, child, path)`, `defaultPlacement(parent, block)`, and optional `supportsUnbounded`. Core dispatch is by registration, not a layout-name-specific extent test. Stage 02 adds real placement/rendering behaviour to these definitions.

View registration has an ID and optional preset validation. Scroll, canvas and paged IDs exist without navigation implementations. Format registration requires encode/decode callbacks; the registry currently contains no production formats. Source JSON is ordinary model data; Stage 05 supplies actual adapters.

## 5. Transactions, history and resources

The engine owns one immutable current snapshot and one chronological undo/redo sequence. All source and visual changes must go through one synchronous `transact(label, callback)` or a scoped module commit. The engine copies only JSON and forks the resource entry map for an edit. After the callback it validates a frozen candidate against the draft resources. Any thrown error, invalid model, nested history operation or asynchronous callback aborts; neither live state nor resource additions change. A callback cannot retain a mutable live reference: escaped drafts are disconnected from the committed snapshot and the transaction closes.

A transaction returns `{ changed, value, document }`. No-op edits do not add history or clear redo. Successful edits record one labelled history step, clear redo, and mark the document dirty relative to its saved snapshot. Undo/redo restores the same immutable historical document snapshot; the default in-memory history limit is 100 undo entries. `markSaved(snapshot)` marks the actual saved snapshot (which may be older than the current edit); use after successful file writing in Stage 05, not before. History is not persisted. A new equivalent-but-separately-committed snapshot remains dirty rather than guessing disk equality. There is no renderer notification or keyed update policy yet: Stage 02/03 must consume committed snapshots by stable ID without full remounts.

Generic transaction operations:

| API | Semantics |
|---|---|
| `add(parentId, block, index?)` | Insert an independent block or subtree, ensure IDs do not collide, prepare active placement. |
| `addContent(parentId, type, options?, index?)` / `addContainer(...)` | Factory + insertion. |
| `move(id, parentId, index?, { placement }?)` | Reorder or reparent; index is final sequence after removal; absent index appends. Reject root moves, invalid destination or cycle. |
| `duplicate(id, { parentId, index }?)` | Copy subtree and remap identities/references. Default destination is next to original. |
| `remove(id)` | Remove subtree; final transaction must resolve known dangling references. |
| `block(id)` / `draft` / `replaceSource(doc)` | Core-level draft editing and full source replacement, validated atomically. Not exposed to content modules. |
| `importResource(bytes, mime, { id }?)` / `removeResource(id)` | Transactional catalog changes with shared resource bytes. |

The resource service stores original bytes as private Uint8Array values; accepts ArrayBuffer and typed array views. It copies on insertion and public read, so neither caller nor history can mutate stored bytes. MIME and length are validated against the document catalog. Deduplication uses MIME, a fast non-cryptographic hash and exact byte equality. Explicit IDs when loading files preserve resource identity, and an existing ID cannot be rebound to different bytes. Repeated imports preserve existing catalog metadata. The hash is only a candidate filter, not identity or a security mechanism.

A transaction forks only the map, not all binary payloads. History stores JSON snapshots and references, not repeated images. Bytes once committed remain available for undo/redo even if removed from the current catalog; public access only exposes current catalog entries. Conservative retention until engine disposal avoids premature data loss; garbage collection of resources no longer reachable from current document or history is deferred and must be revisited for long sessions. Map scanning and JSON snapshots are intentionally simple; measure before introducing indexes, patches or workers.

Image-like consumers may call `acquireResourceUrl(id)` to get `{url, release()}`. One URL per resource is reference-counted; release on unmount, idempotent release, revoke on last consumer or engine disposal. URL leases are runtime state. The actual browser URL/Blob integration is unverified; tests use an injected platform mock.

## 6. Validation and safety boundaries

The validator rejects non-JSON types, non-finite numbers, cyclic/shared object graphs, sparse/decorated arrays, non-enumerable/accessor properties, unsafe keys (`__proto__`, `constructor`, `prototype`), excessive JSON depth (>160), unsupported schema/layout/view, invalid tree/IDs/geometry, known invalid module data and missing resource/block references. Unsupported content payloads are preserved only when they are otherwise safe valid JSON. A missing binary payload is a clear validation error, not a silent deletion. Source parsing/diagnostics UI and presentation escaping are later stages. Script-closing text is retained literally in JSON; nothing here evaluates imported payloads.

These are model invariants and a conservative input policy, not a hardened hostile-file parser or browser security sandbox. Real Markdown/SVG sanitisation, CSS application, size-limit review, HTML source escaping and offline execution must be tested in their respective stages.

## 7. Evidence and checkpoint

Commands in a local checkout with Node 22+:

```sh
cd 261128_penbook-01
npm test
npm run check
```

The portable regression suite is `tests/cases.js` and the Node wrapper is `tests/core.test.js`. At this checkpoint 29 regression cases plus the checked-in fixture equality check (30 total) passed. Tests cover:

- Recursive schema, IDs, unknown payload preservation, malformed JSON and data boundaries, effective defaults and registry contracts.
- Native layout model validation (including negative freeform coordinates, active grid bounds, remembered placement, declared unbounded support and independent sizing).
- Generic insertion, reordering, reparenting, cycle rejection, subtree duplication, internal reference remapping, rejection of incorrect remapping and dangling references.
- Scoped module commands, property validation, native payload updates, chronological cross-operation history, rollback, no-op and async rejection, escaped-draft isolation, saved revision/dirty semantics.
- Immutable resource copies, exact-byte deduplication, resource metadata, shared asset duplication, asset-dependent undo, missing assets, rollback of failed imports, URL lease lifecycle with a mock, and disposal.
- Source-only JSON parse/stringify round-trip and exact fixture/generator equality.

**Verification environment:** JavaScript V8 execution environment, with the actual module source loaded via a small import/export binding adapter; named imports/re-exports checked. The code was also executed as authored definitions in the initial regression run. Node's native ESM loader and `node:test` runner could not be executed from the GitHub-connected environment (the local Node container could not reach GitHub). Do not report `npm test` as actually run here. The portable tests themselves did execute. No Chromium, DOM, actual Blob/object URL browser API, user permission, offline or file workflow verification occurred. No build or deployed Penbook app exists at Stage 01.

| Acceptance ID | Stage 01 evidence |
|---|---|
| F01 | Model portion passed: recursive schema, IDs, validation, unsupported payload preservation. Visual placeholder and visual operations pending. |
| F02 | Initial model contract passed: registration, insertion, declared properties, scoped edit, reference handling and inert presentation dispatch. Real renderer and adapters pending. |
| F03 / F04 | Model constraints and independent draw order tested. Actual layout, overlap and selection not verified. |
| F06 | Model operations and identity/reference semantics passed. Visual manipulation pending. |
| F07 | View ID validation only; no navigation or layout-independence browser evidence yet. |
| F09 | Model transaction/history, resource-dependent undo and rollback passed. Cross-mode interaction pending. |
| F12 | Source-only ordinary JSON round-trip tested, not a file adapter or asset-bearing JSON round-trip. |
| F18 | Model rejection and literal script-closing source text tested. Markup safety and HTML encoding/browser checks pending. |
| F05, F08, F10, F11, F13–F17, F19, F20 | Pending: actual conversion, authoring, targeted DOM updates, presets, persistence, file/browser tests, demos and performance evaluation. |

No full F01–F20 acceptance claims yet. The Stage 01 exit is at the model/registration level only. This checkpoint satisfies the initial foundation tests needed to begin Stage 02. The next stage should exercise the same core with actual text/image/SVG modules and spatial renderer, not expand the feature list. Revisit implementation details when evidence requires it; do not change the founding architecture silently.
