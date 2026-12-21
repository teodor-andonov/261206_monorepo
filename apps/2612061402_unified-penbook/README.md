# Unified Penbook · integrated prototype

Independent Testlab experiment, not a merger of Penbook, Objectbook, Sourcebook or Website Builder. All existing repositories remain intact.

## Question
Can document-owned content and properties be composed and queried using the same few concepts?

## Glossary
- Document: persistence and ownership boundary.
- Block: content payload and optional typed informational properties.
- Container: separate primary entity; selects and arranges blocks or containers. May have properties.
- Resource: binary payload stored once; blocks reference it.
- Property definition: shared typed field schema. A relation is a reference-valued property, a tag a multi-valued property.
- Placement: authored occurrence with container-specific geometry. Remove is not delete. Query results are derived occurrences.
- View: a container exposed in navigation. Default container is optional.
- Layout, extent, presentation and navigation: separate settings. This prototype only implements a subset of their full semantics.

## Try
1. Select Notebook and edit an image's tags in the inspector. References shows blocks selected by category; change the category to test query membership.
2. Move/resize the same image on Moodboard. Notebook and Report retain their own placements.
3. Select an authored placement and remove it. All entities retains the original.
4. Actions shows a query-driven table. Edit status or add a new record (unambiguous equality filters seed values).
5. Report contains a nested container with shared images. Open that container independently, or expose it as a view.
6. Define a custom field; assign tags and reference-valued properties. Inspect or edit the canonical JSON.
7. Ctrl+K: open/save/download JSON, create entities, reload demo. No persistent browser model database.

## Model boundaries
Flat block/container dictionaries with IDs; resources embedded as data URLs. Placement identity independent of entity identity. Manual containment cycles rejected, query-recursion guarded during resolution. Deleting an entity removes authored placements and reference-valued properties; underlying resource is retained. Query-filter reference dependencies prevent deletion. Copy shares the resource but creates a new entity; container duplicate is shallow. All model edits validate and are undoable. File import limit 15 MB per file. No HTML/ZIP format, rich text, multi-document workspace, template engine or website publishing. No external dependencies or server.

## Verification
Run node tests.mjs for core checks. Browser manual acceptance is a separate step. Static Testlab gallery provides theme and release badge.

## v0.2 integrated workflows
Manual and query selection remain mutually exclusive. Query → manual materialises matching entities as placements without copying content. Manual → query removes placements only, with confirmation. Layout changes preserve stored geometry and order; reorder manual placements in the inspector. Configure table columns and group by a property. Double-click cells or text blocks to edit; new blocks open a content dialog. Search (Enter) and 100-item paging limit top-level list/grid/table/board DOM size. Nested containers show at most 100 items and can be opened independently. Freeform boards remain unpaged. Canvas navigation is basic scrolling, not a full camera system.
### Persistence
Embedded JSON remains portable. Folder format uses a dedicated user-selected folder with document.json and resources/<revision>/<ordinal>.bin. Save writes fresh assets first, then the manifest. Old asset directories are retained deliberately; no automatic garbage collection. Resaving checks same document ID. Missing or unsafe paths fail open. Browser directory access required; embedded JSON download remains available. Runtime resolves assets into the same in-memory model.
### Verification
npm test checks JS syntax and runs model, folder-adapter and 1,000/5,000-block scale tests in Node. Filesystem tests use mock handles. Actual browser/mobile UX and physical directory permissions are manual acceptance work; large binary performance and concurrent writes are not established.
