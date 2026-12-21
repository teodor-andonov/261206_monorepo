# Project contracts

## Project folders and identity

The root `project.json` declares `schemaVersion`, `id`, `name`, `units` and `upAxis`. Archbook discovers Models and Canvases from their descriptors. Keep stable IDs when moving or renaming resources. Use explicit references wherever a property links to a target.

### References

A reference is a JSON object with one key, `$ref`. It can appear inside a property, array or map.

| Reference value | Target |
| --- | --- |
| `{"$ref":"grid/cell-01"}` | Object ID `cell-01` in Model ID `grid` |
| `{"$ref":"canvas%3Apanel-geometry/cell-01"}` | Object published by the Canvas computation with ID `panel-geometry` |
| `{"$ref":"model:grid"}`, `{"$ref":"canvas:panel-geometry"}` | Resource by stable descriptor ID |
| `{"$ref":"scene:review"}`, `{"$ref":"view:plan"}`, `{"$ref":"element:title"}` | Authored entity in the owning Canvas |
| `{"$ref":"file:./main.js"}`, `{"$ref":"file:/media/key.png"}` | File relative to the owning descriptor's folder or the project root, respectively |

Encode each ID or path segment with JavaScript's `encodeURIComponent`. A slash in an ID is `%2F`, a colon is `%3A` and a literal percent is `%25`. Use literal slashes between segments. File references reject empty segments, dot segments, encoded path separators and drive letters. Package build files use the `file:./` form. JavaScript imports keep their normal module-relative syntax. Keep authored inputs beside the descriptor or in optional subfolders. The project-level `exports/` directory is excluded from resource discovery.

The shared resolver uses the descriptor ID and Object ID or the owning Canvas and local ID. A qualified Object link has no folder dependency. Explicit targets that cannot be resolved are reported with their property path. An Object in a resource awaiting evaluation can be followed after that resource has published results. Plain strings and ordinary maps are treated as values.

## Models and Modules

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

## Computed results and exports

Build results live in the open Archbook session. Edit authored inputs and rebuild to update results. Explicit exports create the project's `exports/` directory on demand. You can delete it and rebuild from the authored inputs. Keep disposable development work under `.agents/work/`.

Export filenames start with `model-` or `canvas-` and the resource ID normalised for filenames. Scoped Model results add `.evaluation` to the stem, including Models that consume a scoped result. STEP includes a matching `.objects.json` sidecar with the geometry filename and SHA-256 digest. If any destination in an export is occupied, Archbook chooses a free numbered stem for the entire set. Earlier exports, including legacy package-local files, stay in place.

### Canvas elements and evaluation

Authored `elements` and computation output `elements` share one contract with `id`, `name`, `type`, `x`, `y`, `width`, `height` and optional `zIndex`. Types are text, image (`file` reference from the project root), rectangle, ellipse, line, path (`d` in local SVG path coordinates), svg (embedded SVG), and group (`children`). Group children use local millimetres and clip to the parent bounds. IDs are unique recursively within each authored or generated collection. Generated records and elements remain read-only.

Text elements may set `verticalAlign` to `"middle"` to center their text vertically inside their bounds.

Opening a visible Canvas evaluates saved missing/stale View and computation Model dependencies. Saved upstream or computation changes refresh the visible Canvas; camera, layout and unsaved edits do not invalidate computation. Failed or cancelled attempts retain prior valid results and can be retried by reopening or Rebuild Canvas. Export uses the saved descriptor and fresh published results.

### Workspace and numeric display

`workspace.json` may include `headerCommands`, an ordered list of registered command IDs. The command palette and toolbar editor remain accessible independently. Missing preferences use the default pins; unknown or contextual command IDs are ignored. The Inspector displays JSON values at their stored precision and derives read-only fields from runtime and source provenance.

### Authored draft ownership

File text and unfinished raw JSON projections (Object attributes, Canvas items and Working Scene) are owned by one Project-scoped draft session. Invalid projected JSON remains available across selections and cannot bypass project-close, move or reload protection. Applying a valid projection stages its underlying authored source; explicit Save writes that source. Existing Working Scene workspace preference persistence is retained. A projection cannot apply to a changed source snapshot or regenerated Object projection. Resolve conflicts by copying/reviewing or explicitly discarding the draft; no inferred merge. Multi-file saves use the existing individual file conflict checks and are not an atomic filesystem transaction.

### Runtime publication

Runtime owns Model and Canvas evaluation state, worker lifecycle, dependency versions, freshness, cancellation and disposal. Consumers read published results through `model(id)`, `canvas(id)` and the cached `records()` collection; treat records and their geometry buffers as immutable. No worker handles or internal state maps are exposed. `needsCanvasEvaluation(id)` and `canvasExportData(id)` centralise dependency checks for automatic evaluation and export. Missing or ambiguous resource identities and engine replacements evict their published Objects and dispose workers. Ordinary edits and moves retaining the same ID and engine preserve accepted results while stale; failed or cancelled builds cannot overwrite accepted results. Reintroduced resource IDs receive a new internal incarnation, so old dependency tokens cannot match. Authored files are never rewritten by eviction.

### Project session ownership

One active Project session coordinates refresh, operation locking, file requests, visible Canvas scheduling, cancellation and teardown. The UI invokes session operations and renders published Runtime results. File requests and UI mutations share the operation gate and project browser lock; queued work cannot start after a switch. Refreshes are serialized within the originating session. Switching stops monitoring, cancels builds, drains in-flight operations/refreshes and flushes workspace preferences before releasing the old Runtime. Unresolved drafts prevent switching. Workspace camera, layout, Scene and toolbar preferences retain their existing file format; queued writes capture their destination and value snapshot.

### Resolved Canvas composition

Interactive presentation and export share the same composition resolver. The View's explicit Model list is exact (including an empty list); omitted or `"all"` includes all Project Models and that Canvas's own generated records. Scene rules resolve against that View's scoped records in the declared Model order. Layers sort by zIndex; equal values preserve View order, authored element order, then generated element order. Generated elements without zIndex default to the highest authored layer (at least zero). Groups use stable child order for equal zIndex and clip children to their local bounds. Interactive rendering uses resolved ordinal ranks, export paints the same sequence. Screen uses current drafts and retained publications, export uses saved descriptors and fresh Runtime data. No saved-format migration is required.

### Command registration

Each command declares its ID, label, icon, UI invocation and availability, contextual requirements, toolbar eligibility and optional file-request preparer at its owning registration. Context-only commands remain callable from their contextual controls; they are excluded from the no-argument palette and toolbar. Request-only commands do not enter the UI lists. A file request uses only an explicitly registered request preparer, validates the entire batch before execution and uses the Project session operation gate; UI invocation is never an implicit request fallback. The persisted toolbar remains an ordered list of command IDs, with its existing default pins.

### Retained compatibility

Legacy descriptor links, View settings, Scene defaults and overrides, and legacy Canvas graphics are normalised at their read or publication boundaries. Review old Scene defaults that overlapped Object-owned material or appearance when migrating them to match-all rules. Existing scripts that consume upstream `attributes` or `relationships` must migrate to flat paths and consume explicit references. Opening a Project does not rewrite its files. Rhino GUID aliases resolve only where the source identity is known and unambiguous.
