# Architecture — current system

This describes the implemented file-first engine. Milestone status belongs in the [living roadmap](IMPLEMENTATION_PLAN.md); older specifications and dated logs preserve history.

## One source and one renderer

`content/site.json` stores site settings, Pages, typed Collections/records, Templates, Components, named Styles and Asset metadata. Media are real files under `assets/`. Node 20+ and browser ES modules run without a framework or runtime dependencies.

Studio is served by a loopback-only Node server. The same pure model, renderer, style resolver and query evaluator power browser preview and static builds. The public output contains HTML, CSS and only its reachable registered media; it contains no writable API, Studio or source JSON.

## Ownership and composition

- Box (`type: "card"` for compatibility): explicit integer grid, child areas, spacing, height constraint, appearance and optional source/reference behavior.
- Item: one atomic text/image/button/rich-text/divider payload, never layout children.
- Page/Record: properties, route and a uniquely owned root composition.
- Template: shared authored structure containing one main slot; assembly clones the template and inserts the unique composition without mutating either source.
- Component: reusable subtree, including the actual semantic navigation/footer roots.
- Style: reusable appearance only; resolve defaults → named style → local overrides. Geometry/content stay with nodes.
- Asset: stable metadata ID pointing to one real local file; contextual galleries resolve existing metadata deterministically.

There is no third authored Group primitive. Internal payload/technical wrappers do not become design tools. Zero-padding Boxes are an explicit, exceptional design-system option; unchanged compositions keep their existing spacing and geometry.

## Editing and persistence

The shared field contract validates typed values and structural properties. Model errors and read-only diagnostics include scope/path information. Studio accepts only validated document changes, records bounded document snapshots for undo, and queues writes. Invalid field drafts remain in the sidebar and cannot enter accepted JSON.

The server validates again, serializes mutations and atomically replaces the JSON file. SHA-256 ETags and required `If-Match` prevent stale writes; conditional GET supports external-change checks. Uploads validate raster size/type, use generated filenames and update stable asset metadata transactionally. The server checks both Host and Origin and exposes an explicit browser-module allowlist.

Undo restores JSON, including image references/metadata, but does not remove uploaded files. Reloading an external revision resets incompatible history. No live collaboration, automatic merge or agent write protocol is introduced.

## Studio canvas and image browser (V4)

The public renderer lays out once at a stable 1600px logical width inside the Design viewport. Camera transforms and selection/gesture overlays are editor DOM only. `canvas-camera` owns zoom arithmetic; `canvas-geometry` owns immutable grid operations; `studio-canvas` measures the renderer's computed tracks and owns pointer/keyboard/drop lifetimes. No parallel layout engine or authored coordinate format is introduced.

Movement uses transient transforms; resize/reparent/drop uses measured footprints. Only release submits a validated candidate to existing document history/save. Escape, scope/revision changes and pointer cancellation discard the preview. Grids stay fixed; overlaps and sibling stacking are valid. Tree reparenting retains its older explicit insertion rules; canvas gestures never allocate extra rows. Required roots/slots/logo semantics still pass shared validation.

`studio-ui` owns shared SVG icons, menus/tooltips and Properties grouping. The shell has global/document bars, one Workspace/Layers/Images panel and a bottom view/status bar; it supplies control/status slots to the canvas controller. `studio-images` renders the searchable browser inside the Images tab. The host adapts selection, metadata/usages and the serialized upload API. A drop uploads valid files, assigns sources/bound owner fields or inserts contain-fit Items, then accepts one history entry. Competing editing/navigation/history is suspended while importing. Raster validation, atomic files, If-Match conflicts and retained binaries on Undo remain the same server boundary. Studio CSS and modules are explicitly served locally and excluded from static output.

See [V4 review/shortcuts](V4_REVIEW.md) and [approved scope](V4_PLAN.md).

## Publication and output

`publicationStatus: "Draft" | "Published"` on Pages/records is independent of business progress (`status`). Legacy fallback preserves earlier route eligibility; migration writes explicit publication intent. New/copy authoring defaults to Draft. Detail-route suppression remains a separate collection/record setting.

Visibility drives routes, collection results and navigation consistently. Shared rendering resolves contextual galleries and metadata before the public media inventory is collected. The build copies only those registered files, enforces media budgets and atomically swaps generated output. Backups still fingerprint/store all source media, including unused files.

Studio's built preview is a separate local generated directory with a content/engine/media fingerprint. Rebuilding is explicit; a status endpoint reports current/stale output. In-editor preview may show Draft content; built preview represents Published content. Neither deploys.

Site-wide search indexing remains independent. Static export, standalone ZIP and GitHub Pages share the selected indexing mode. Optional custom-domain canonical/sitemap settings remain host-independent.

## Module boundaries

- `model`, `field-contract`, `visibility`: shared validation and publication semantics.
- `render`, `page-assembly`, `style-system`, `asset-query`: one shared rendering/assembly contract.
- `project-history`, `tree-editor`, `dependencies`, `asset-usage`, `diagnostics`: bounded edits, relationships and inspectable authoring support.
- `canvas-camera`, `canvas-geometry`, `studio-canvas`, `studio-images`, `studio-ui`: editor-only camera, grid transactions, browser gestures and unified images.
- `server`: local filesystem/API and preview boundary; `build`, `public-assets`, `output-transaction`: portable public output.
- `scripts/`: read-only check CLI, independent backup/package verification and local acceptance tools.

The agent entrypoint is [AUTHORING_REFERENCE.md](AUTHORING_REFERENCE.md). No framework/database migration, extension system, embedded AI, arbitrary CSS or executable template language is part of V3.


## Content Box — approved 2026-10-17

A Content Box is one Box: the template owns placement; the Page/Record owns its internal grid, padding, appearance and children. Assembly replaces the placeholder rather than nesting another Box inside it. Simple templates use a root Content Box; shared sections keep a meaningful layout parent. The semantic `<main>` is a neutral technical landmark (zero padding, no Card outline/rounding). This user-approved refinement supersedes the earlier visual Main-Card and nested-slot contracts. Preserve authored appearance during editor hover/selection. Storage names remain compatible. See the [Content Box contract](AUTHORING_REFERENCE.md#content-box--approved-2026-10-17).

## V5 image framing and editor continuity

Image Items optionally store `focalPoint:{x,y}` with both finite percentages in 0–100. Omission means centre. Cover uses this validated object-position in the shared renderer; Contain stays centred and retains the stored point. Framing belongs to the Image instance, preserving its source binding and asset metadata/files. No migration or image processing is required. Hover, history labels and continuity state remain editor-only. Ordinary Component Design/Preview is isolated from unrelated site chrome. See [V5 review](V5_REVIEW.md).
