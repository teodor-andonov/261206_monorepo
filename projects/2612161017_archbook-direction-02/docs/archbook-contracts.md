# Project contracts

## Project folders and identity

The root `project.json` declares `schemaVersion`, `id`, `name`, `units` and `upAxis`. New projects start with a project-owned library and reference assets. Archbook discovers component instances and any existing legacy packages from authored descriptors. Keep stable IDs when moving projects. Use explicit references wherever a property links to a target.

## Components

Each `components/<id>.json` file defines one instance. Its filename stem is the ID used by connections, requests and Object references. IDs use lowercase letters, digits, underscores and hyphens and start with a letter or digit. Preserve that stem when moving or copying the project. A typical instance is:

```json
{
  "schemaVersion": 1,
  "name": "Facade grid",
  "definition": "library/grid/definition.json",
  "inputs": { "boundaries": "boundaries" },
  "parameters": { "floors": 3, "bays": 6 }
}
```

A definition declares `schemaVersion: 1`, a `name`, a JavaScript `entry` relative to the definition folder, and a text `output` description. Connect each role declared in `inputs` to one component ID. Optional `outputType` and `inputTypes` declare collection type identifiers for connection validation. A role may accept one identifier or an array. Legacy definitions can leave the collection type unspecified. Parameters accept descriptions or typed declarations and can be omitted for defaults. Multiple instances can point to the same definition. Optional `references` map names to project-relative Rhino files under `references/`.

A planned definition uses `planned: true` and records its intended `behaviour` as text. Declare its input roles, parameters and output like any other definition. Components can reference it before the entry file exists. The missing entry marks the component planned and blocks its dependants. Saving that JavaScript file makes the definition available for evaluation without a descriptor change. A staged component can leave input roles unconnected until it is ready to evaluate.

Export an ordinary JavaScript function `evaluate({ inputs, parameters, authoredProperties, readRhino, smlib, componentRef, queryCollection })`. It may be async and can import relative `.js` files within the project. Each input value is a collection with `componentId` and `objects`. `await readRhino(name)` returns imported Rhino records and preview parts in project units and axes. Pass `{ exact: true }` as its second argument to request the existing Rhino adapter's native geometry description and per-record conversion error. Use `componentRef(inputs.grid.componentId, cell.id)` to reference an upstream Object. The Inspector can follow that reference to the evaluated result.

Return `{ objects: [...] }` with a unique, stable local `id` per Object and flat named properties. Optional `groups` map names to arrays of local Object IDs or to further named sub-collections. `type`, `layer` and other classifications are project-defined. Geometry is optional. A preview part uses `Float32Array` for XYZ `points`, XYZ line-segment endpoint pairs in `lines`, or mesh `positions` with `Uint32Array` triangle `indices`.

`await smlib()` provides `cad`, `importRhino(native)`, `shape(role, objectId)` and `publish(object, shape, tolerance?)`. Use `cad.scope` for synchronous kernel work and return the records from `publish` as members of `objects`. The default preview tessellation tolerance is two project units. Each published Object has display parts plus an in-memory SMLib shape snapshot keyed by its local ID. `shape` opens a fresh copy of the snapshot for an Object admitted by the named input's query and reports missing native geometry explicitly. Shape snapshots travel with evaluated collections across worker calls. They are excluded from Object properties, source files and JSON collection exports. Keep native results in project units and axes. The curved facade definitions show exact import, native shape passage and preview publication.

Archbook tracks saved instance and definition text, imported modules, Rhino reference bytes, project units/axis and upstream evaluation. Committed source changes invalidate affected components and their consumers. Evaluate resolves the selected component and required upstream work. Evaluate All checks every component. Force bypasses reuse throughout the selected upstream chain. Auto evaluate starts disabled per open project. When enabled it schedules affected components and their downstream consumers after computational edits. Missing sources, failed definitions and dependency cycles surface as errors or blocked dependencies. A failed component retains its previous successful collection for inspection and preview with its current status. Export Component Collection serialises a ready collection to JSON under `exports/`. Preview, inspection and export preserve the current evaluation state. Runtime collections disappear when the project is closed.

### Browser presets, input queries and authored properties

Use `inputQueries` on an instance to map named roles to queries. Each role receives its own filtered, sorted and grouped collection. `outputQuery` applies to the collection the instance publishes. A Browser preset in `project.json` has a stable ID under `browserPresets`, a `name`, a `perspective` (All, Model, Canvases, Components, Views or Scenes), an optional list of `components`, and an optional `query`. Set `defaultBrowserPreset` to the ID used at project open. Historical `objectViews` supply existing CAD export requests. Their built-in IDs are `:outputs` for components without consumers and `:all`.

```json
{
  "filter": [{ "path": ["type"], "value": "panel" }, { "path": ["floor"], "operator": "gt", "value": 1 }],
  "groupBy": [["floor"], ["bay"]],
  "sortBy": [["floor"], ["bay"]],
  "properties": [["panelClass"], ["joint"]]
}
```

Filters use the shared Object filter operators (`eq` by default, `neq`, `strictEq`, `strictNeq`, `gt`, `lt`, `in`, `contains`) and combine with AND. Group paths create nested sub-collections in order. Omit `groupBy` to preserve existing groups after filtering, or use an empty array to clear them. Sort paths use ascending order. `properties` controls the fields shown next to Object IDs in the browser. Computations can use normal JavaScript or call the same `queryCollection(collection, query)` helper.

A definition can declare `exposedProperties` for editable result fields. A typed declaration supports `type` (number, string or boolean), `description`, `unit`, and optional numerical `min` and `integer`. Parameters can declare a `default`. Result defaults may be calculated by the component. The instance stores authored values in `resultProperties` by stable local Object ID. The component reads them from `authoredProperties[objectId]` and publishes the calculated values. For example, `"resultProperties": { "panel-2-1": { "joint": 55 } }` sets the joint on one panel. Removing the assigned field restores its component default. Archbook reads legacy `overrides` and passes the combined values through the legacy JavaScript argument for older definitions. Inspector consolidates legacy values into `resultProperties` on the next authored result edit.

CAD export uses saved membership and grouping and reports unavailable or stale collections and Object-level conversion failures. The native 3DM path converts SMLib geometry through STEP and the shared Rhino adapter. It supports the fixture's NURBS curves, ruled surfaces and panel and framing B-reps, subject to the adapter's supported surface and trim types. Rhino user text and the STEP sidecar mark native geometry with `geometryFidelity: "native"`. 3DM can also include supported preview geometry, marked `"preview"`. STEP exports named native products in millimetres and Z-up. A native STEP export reports preview-only members as unsupported. Existing preview-only STEP exports convert segments to lines and triangles to individual planar faces and mark them `"preview"`. The STEP `.objects.json` sidecar records named products, Object properties, group paths and the geometry checksum. 3DM uses nested layers and Rhino groups with all group paths in Object user text. Legacy Model packages retain their own exact native exchange.

### Project Views, Scenes and Lenses

Store named definitions under `views` and `scenes` in `project.json`, keyed by stable project IDs. `defaultView` and `defaultScene` designate the independent defaults used when opening the folder. Archbook creates missing defaults on first open of a component project. For an older project with a saved `defaultObjectView`, its membership query seeds the first default Scene.

- A View has a `name` and `camera`. The camera has `position`, `target` and `up` XYZ vectors, a `projection` of `perspective` or `orthographic`, `fov` in degrees and `verticalSize` in project units.
- A Scene has a `name`, optional `include` query, optional `defaults` for appearance, optional `environment` with `ambientIntensity` and `sunIntensity`, and an ordered `lenses` array. Inclusion supplies initial visibility. A Lens can subsequently change it. Scene defaults and Lens settings use the same appearance targets as [legacy Scenes](#canvases-views-and-scenes).
- A Lens has a `name`, optional `enabled` (true by default), optional `query`, and `set`. Queries use the shared `filter` operators or explicit Object `refs`. If both are present, both must match. Empty query matches all. Later enabled matches win independently for each assigned property. For material colour, set `query.groupBy` to one property path and use `{"mode":"palette"}` for deterministic categorical colours, or `{"mode":"ramp","range":[0,100],"from":"#3165ad","to":"#d24529"}` for a clamped gradient. Add `steps` from 2 to 32 for equal-width bands. Missing values leave earlier assignments in place. Legends use the colours and counts resolved for that representation.

Saved changes to these definitions update Model and any referencing Canvases without evaluating geometry. Model navigation, isolation and visibility actions are temporary until explicitly saved. Show all bypasses Scene inclusion and Object visibility while retaining other appearance settings.

### Generated Canvases

A component Object can include a `canvas` descriptor. The Object ID and name identify the drawing. Use `schemaVersion: 1`, paper `bounds` in millimetres, `views` for model representations, `scenes: []` and `elements` for graphical content. A model representation uses a stable local `id`, `name`, `representation: { viewId, sceneId }` pointing to the project definitions, and a paper `rect: { x, y, width, height }`. Optional `paperScale` gives the denominator of an orthographic scale, for example `125` at 1:125. Otherwise the camera supplies the vertical extent. Set `legend: true` to draw the resolved Scene legend in the representation.

An optional `objects` array scopes the representation to explicit Object references from its connected, filtered inputs. Omitting it uses all those inputs. Evaluation retains those records with the Canvas so a stale drawing continues to show the geometry it was generated with. Earlier component Canvases using embedded cameras and Scenes still open.

Use stable View and element IDs within each Canvas. Optionally map an item ID to the relevant `exposedProperties` names in `canvas.edits`. Publish those values on the Canvas Object and read `authoredProperties[objectId]` as for any other Object. A facade drawing can use `"resultProperties": { "facade": { "title": "Facade study", "labelX": 25 } }` in its instance file. Save edits and evaluate the producer to update the drawing.

The Canvas panel and PDF/PNG export use the same composition and Scene rules. Views render evaluated preview meshes, sampled curves and points. PDF embeds a raster page at the requested resolution, and each page dimension is limited to 8192 pixels. Export needs a ready, bounded Canvas and valid saved View and Scene references. It uses the published evaluation without rerunning it.

### References

A reference is a JSON object with one key, `$ref`. It can appear inside a property, array or map.

| Reference value | Target |
| --- | --- |
| `{"$ref":"grid/cell-01"}` | Object ID `cell-01` in Model ID `grid` |
| `{"$ref":"component%3Agrid/cell-01"}` | Object ID `cell-01` in component ID `grid` |
| `{"$ref":"canvas%3Apanel-geometry/cell-01"}` | Object published by the Canvas computation with ID `panel-geometry` |
| `{"$ref":"model:grid"}`, `{"$ref":"canvas:panel-geometry"}` | Resource by stable descriptor ID |
| `{"$ref":"scene:review"}`, `{"$ref":"view:plan"}`, `{"$ref":"element:title"}` | Authored entity in the owning Canvas |
| `{"$ref":"file:./main.js"}`, `{"$ref":"file:/media/key.png"}` | File relative to the owning descriptor's folder or the project root, respectively |

Encode each ID or path segment with JavaScript's `encodeURIComponent`. A slash in an ID is `%2F`, a colon is `%3A` and a literal percent is `%25`. Use literal slashes between segments. File references reject empty segments, dot segments, encoded path separators and drive letters. Package build files use the `file:./` form. JavaScript imports keep their normal module-relative syntax. Keep authored inputs beside the descriptor or in optional subfolders. The project-level `exports/` directory is excluded from resource discovery.

The shared resolver uses the descriptor ID and Object ID or the owning Canvas and local ID. A qualified Object link has no folder dependency. Explicit targets that cannot be resolved are reported with their property path. An Object in a resource awaiting evaluation can be followed after that resource has published results. Plain strings and ordinary maps are treated as values.

## Models and Modules

The Model, assignment and saved Canvas contracts below describe legacy packages. A component project derives Objects and Canvases from components and uses the contracts above. Existing packages keep their own IDs and file formats.

A Model package contains `model.json` with a stable `id`, `name`, `engine`, an `entry` or `file` reference and optional parameters, assignments and named inputs. Input slots contain Model references. Parameters may be inline or loaded from a package file reference. Save `buildScope` (null for full geometry) and `previewTolerance` with the other build settings. Individual builds and Build All use the saved settings. Export a Module function `validate(parameters)` that returns a message for invalid settings when the computation needs validation.

A JavaScript Model exports `build({ cad, parameters, assignments, applyAssignments, inputs, scope, objectRef, fileRef, parseReference })`. It returns Object records with stable local IDs, optional native shape and display parts, and flat properties. Keep meaningful nested values such as material, classification and provenance. Use ordinary properties such as `derivedFrom` for links to other records. Keep Modules in their owning package and include the `.js` extension in relative imports.

Inputs provide public records and exact geometry keyed by source Object ID. Set `inputGeometry` to lists of Object references by input slot to restrict exact geometry to those Objects. Use an empty list to skip native geometry and include the slot in `inputPreviews` to receive upstream display parts.

A linked Rhino descriptor uses `engine: "rhino"` and a package-relative `file` pointing to the authoritative `.3dm`. Saving that file invalidates the Model and its dependants. Rebuild and Build All use the latest saved revision. Rhino Object GUIDs are the stable local `id` values and also appear as `rhinoGuid` source metadata. Records expose layer paths, names, groups and Object User Text. To migrate old positional references or property keys, verify the original Object-to-GUID correspondence using the source revision that created them. Unmatched authored property keys remain in their source file and are reported in Model diagnostics.

Direct exact input to SMLib covers lines, circular arcs and circles, polylines, clamped NURBS curves, and trimmed single-face clamped NURBS B-reps with 3D boundary edges. Unsupported exact input reports the Object and the reason. Existing packages can still declare a combined STEP and object sidecar using `stepCompanion: { step, objects }` or individual STEP files by GUID using `companions`. STEP companions must already use project coordinates.

## Objects and assignments

Every Model may contain a `properties.json` alongside its `model.json`. It maps stable local IDs to authored property maps, for example `{"cell-1":{"tags":["A","B"],"note":"Review"}}`. These properties merge directly into generated records for display, queries, exports and downstream inputs. Generated fields and reserved identity and geometry keys are protected. Unmatched IDs remain in the authored file. Saving a property-only change republishes effective records without repeating the accepted native computation and makes dependants stale. A Model with `usesProperties: true` receives the authored map as `properties` and rebuilds when it changes.

Object editing uses Model-owned properties and the generic Inspector. Computational assignments use an ordered array with `property` and `value` plus optional `refs` (Object references), `filter` or `groupBy` and `values`. Query paths start at the record's top-level keys.

Call `applyAssignments(records, assignments)` at the intended stage. Include `modelId` on records matched by `refs`. Rebuild leaves authored assignment files intact. Preserve source Object IDs when publishing links to them.

## Canvases, Views and Scenes

A Canvas package has a `canvas.json` descriptor with a stable ID, optional bounds in millimetres, elements and local Views and Scenes. A View holds its camera, placement, a local `scene` reference and optional Model references and spatial annotations. Scenes use ordered rules for visibility, locks and appearance. A rule has an optional shared `query` (Object refs, filters, groupBy and groupMode) and a `set` map of representation targets to property values.

```json
{"rules":[{"set":{"background":{"color":"#f8f7f3","opacity":1}}},{"query":{"filter":[{"path":["tags"],"value":"review"}]},"set":{"material":{"color":"#888888","opacity":0.5}}}]}
```

An omitted query matches all Objects. Later matching assignments win per property. Background settings apply to the whole Scene. A setting can also be a group mapping (`{"values":{"\"review\"":"#555555"}}` with a query groupBy), or a value source using the property, palette, ramp, categories or random modes. Material settings propagate to surface and curve colour and opacity. Use later geometry-specific settings to override them. Set `surfaces.unlit` to `true` when an analytical View should show its assigned surface colours independent of lighting. New legends are ordinary Canvas elements.

A Canvas descriptor may define one computation with an entry reference, named Model inputs and optional parameters. Its build uses the Model build arguments and returns `{ records?, elements? }`. Use `engine` for native CAD or omit it for record and display-part computation. Canvas Object records publish with `modelId: "canvas:<canvas ID>"`.

## Legacy computed results and exports

Build results live in the open Archbook session. Edit authored inputs and rebuild to update results. Explicit exports create the project's `exports/` directory on demand. You can delete it and rebuild from the authored inputs. Keep disposable development work under `.agents/work/`.

Export filenames start with `model-` or `canvas-` and the resource ID normalised for filenames. Scoped Model results add `.evaluation` to the stem, including Models that consume a scoped result. STEP includes a matching `.objects.json` sidecar with the geometry filename and SHA-256 digest. If any destination in an export is occupied, Archbook chooses a free numbered stem for the entire set. Earlier exports, including legacy package-local files, stay in place.

### Shared Canvas elements and legacy evaluation

Authored `elements` and computation output `elements` share one contract with `id`, `name`, `type`, `x`, `y`, `width`, `height` and optional `zIndex`. Types are text, image (`file` reference from the project root), rectangle, ellipse, line, path (`d` in local SVG path coordinates), svg (embedded SVG), and group (`children`). Group children use local millimetres and clip to the parent bounds. IDs are unique recursively within each authored or generated collection. Generated records and elements remain read-only.

Text elements may set `verticalAlign` to `"middle"` to center their text vertically inside their bounds.

Opening a visible Canvas evaluates saved missing/stale View and computation Model dependencies. Saved upstream or computation changes refresh the visible Canvas; camera, layout and unsaved edits do not invalidate computation. Failed or cancelled attempts retain prior valid results and can be retried by reopening or Rebuild Canvas. Export uses the saved descriptor and fresh published results.

### Workspace and numeric display

`workspace.json` may include `headerCommands`, an ordered list of registered command IDs. The command palette and toolbar editor remain accessible independently. Missing preferences use the default pins; unknown or contextual command IDs are ignored. The Inspector displays JSON values at their stored precision and derives read-only fields from runtime and source provenance.

### Authored draft ownership

File text and unfinished raw JSON projections (Object attributes, Canvas items and Working Scene) are owned by one Project-scoped draft session. Invalid projected JSON remains available across selections and cannot bypass project-close, move or reload protection. Applying a valid projection stages its underlying authored source; explicit Save writes that source. Existing Working Scene workspace preference persistence is retained. A projection cannot apply to a changed source snapshot or regenerated Object projection. Resolve conflicts by copying/reviewing or explicitly discarding the draft; no inferred merge. Multi-file saves use the existing individual file conflict checks and are not an atomic filesystem transaction.

### Legacy runtime publication

Runtime owns Model and Canvas evaluation state, worker lifecycle, dependency versions, freshness, cancellation and disposal. Consumers read published results through `model(id)`, `canvas(id)` and the cached `records()` collection; treat records and their geometry buffers as immutable. No worker handles or internal state maps are exposed. `needsCanvasEvaluation(id)` and `canvasExportData(id)` centralise dependency checks for automatic evaluation and export. Missing or ambiguous resource identities and engine replacements evict their published Objects and dispose workers. Ordinary edits and moves retaining the same ID and engine preserve accepted results while stale; failed or cancelled builds cannot overwrite accepted results. Reintroduced resource IDs receive a new internal incarnation, so old dependency tokens cannot match. Authored files are never rewritten by eviction.

### Project session ownership

One active Project session coordinates refresh, operation locking, file requests, visible Canvas scheduling, cancellation and teardown. The UI invokes session operations and renders published Runtime results. File requests and UI mutations share the operation gate and project browser lock; queued work cannot start after a switch. Refreshes are serialized within the originating session. Switching stops monitoring, cancels builds, drains in-flight operations/refreshes and flushes workspace preferences before releasing the old Runtime. Unresolved drafts prevent switching. Workspace camera, layout, Scene and toolbar preferences retain their existing file format; queued writes capture their destination and value snapshot.

### Resolved Canvas composition

Interactive presentation and export share the same composition resolver. The View's explicit Model list is exact (including an empty list); omitted or `"all"` includes all Project Models and that Canvas's own generated records. Scene rules resolve against that View's scoped records in the declared Model order. Layers sort by zIndex; equal values preserve View order, authored element order, then generated element order. Generated elements without zIndex default to the highest authored layer (at least zero). Groups use stable child order for equal zIndex and clip children to their local bounds. Interactive rendering uses resolved ordinal ranks, export paints the same sequence. Screen uses current drafts and retained publications, export uses saved descriptors and fresh Runtime data. No saved-format migration is required.

### Command registration

Each command declares its ID, label, icon, UI invocation and availability, contextual requirements, toolbar eligibility and optional file-request preparer at its owning registration. Commands can also declare visibility in the current project. Legacy package commands use this to stay out of the component-only workspace without changing file-request registration. Hidden pins remain in the saved toolbar order. Context-only commands remain callable from their contextual controls and request-only commands stay out of UI lists. A file request uses an explicitly registered preparer, validates the entire batch before execution and shares the project session operation gate.

### Retained compatibility

Legacy descriptor links, View settings, Scene defaults and overrides, and legacy Canvas graphics are normalised at their read or publication boundaries. Review old Scene defaults that overlapped Object-owned material or appearance when migrating them to match-all rules. Existing scripts that consume upstream `attributes` or `relationships` must migrate to flat paths and consume explicit references. Opening a Project does not rewrite its files. Rhino GUID aliases resolve only where the source identity is known and unambiguous.
