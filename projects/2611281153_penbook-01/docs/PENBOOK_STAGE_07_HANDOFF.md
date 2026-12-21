# Penbook — Prototype 01 release handoff

**Release:** v0.1.0 · experimental foundation, schema 1.  
**Editor:** [Penbook 01](https://teodor-andonov.github.io/261114_testlab/261128_penbook-01/).  
**Publication:** [Testlab Pages workflow](https://github.com/teodor-andonov/261114_testlab/actions/workflows/deploy.yml). Exact deployment identity is recorded in the public [release.json](https://teodor-andonov.github.io/261114_testlab/release.json), and the injected editor footer displays the application version and source/build commit. This document does not assert publication before that workflow verifies it.

## 1. What this release validates

One independently implemented, browser-only file-first composition engine. A single authoritative JSON block tree supports three native content modules (Markdown, raster image and constrained static SVG), nested horizontal/vertical flow, fixed grids, freeform overlap and ordinary fixed-size page containers. All use one transaction history, one keyed renderer, independent view and editing mode, module-owned native editors, explicit preset snapshots and local files. The standalone HTML projection is generated from the same renderer; it is not the authoritative source.

The five demonstrations in [demos](../demos/README.md) and the [Stage 06 evidence](PENBOOK_STAGE_06_EVALUATION.md) establish the tested foundation. There is no server process, persistent browser document database, paid service, third-party runtime dependency, CAD kernel or dependency on earlier experiments. Stage 07 finalizes the release and verification, not a new set of application features.

## 2. Use the application

- Desktop Chromium on a secure origin is the target. **Demo documents…** opens an actual bundled file as an import copy; HTML/JSON links download the original example. Save your edits under a new filename. The initial small engine sample remains a disposable starting point.
- **New…** creates from Standard, a saved app preset or the active configuration. The app library, active configuration and saved document snapshot are independent.
- Composition mode selects and arranges blocks. Hierarchy reaches covered/overlapping objects. Properties expose dimensions, layout, placement, draw order and module properties. Content mode opens the selected native editor in the tools panel; Apply or switching commits valid drafts, Cancel discards the draft.
- Scroll, Canvas and Paged are alternate working views. Camera state and selection do not author geometry. Use the command palette (Ctrl+K) for Fit, layout conversion, Add page from active template, preview, source inspection, and file/preset actions.
- Open and Save As invoke supported file pickers; Ctrl+S writes to the current authorized file, or invokes Save As. Open folder lists supported top-level files and allows saving new files in the granted directory. Failed operations retain the previous valid state; download fallback does not mark a file saved. No implicit overwrite of a newly named folder file. No autosave.
- Save as HTML for an independently viewable, editable portable document. Save as JSON when source-focused editing is preferable. HTML presentation opens directly from disk without the application or network.
- When Offline editor ready appears, the static application and eight immutable bundled example files are cached. The gallery and Penbook have separate scopes and cache prefixes. Browser settings may persist named app presets; user documents and handle permissions do not persist in browser storage. After saving work, close all Penbook tabs/windows to allow a waiting release worker to activate. A cache-busting URL alone does not force an active old service worker to update.

## 3. Implementation reference

The supplied Vision, Architecture, Prototype 01 and original agent guidance remain unchanged in docs/. The following implementation reports document actual decisions and APIs instead of silently rewriting the founding specifications:

| Concern | Reference |
|---|---|
| Scope and acceptance | [Prototype 01 brief](PENBOOK_PROTOTYPE_01.md), [implementation sequence](PENBOOK_IMPLEMENTATION_PLAN.md) |
| Schema, registry, resources, transactions | [Stage 01](PENBOOK_STAGE_01_ENGINE.md) |
| Native spatial layout, renderer and conversion | [Stage 02](PENBOOK_STAGE_02_SPATIAL.md) |
| Authoring, generic inspector and module editor contract | [Stage 03](PENBOOK_STAGE_03_AUTHORING.md) |
| Preset settings, independent templates | [Stage 04](PENBOOK_STAGE_04_PRESETS.md) |
| File adapters, offline and safe source editing | [Stage 05](PENBOOK_STAGE_05_FORMATS.md) |
| Acceptance F01–F20, observations and limitations | [Stage 06](PENBOOK_STAGE_06_EVALUATION.md), [raw measurements](PENBOOK_STAGE_06_MEASUREMENTS.json) |
| Actual editable examples and generation | [Demo library](../demos/README.md) |

Entry point src/index.js exports the model, registry, resource store, renderer, navigator, layout operations, presets and registered format adapters. Explicit production registration occurs in src/application.js. New content modules should follow the registered contract rather than editing central content-type switches. Preserve stable authored IDs, layout-specific placements, stored/effective properties, immutable resource references and scoped commits. Layout conversion is explicit and undoable: remembered placements may be restored, newly inferred positions are approximate, and converting an unbounded board to flow/grid changes the extent to auto until explicitly restored.

For agents editing saved HTML: read script#document-source of type application/json, parse the complete authored JSON, update the specific block or native payload, preserve IDs and metadata, and retain script#document-resources unchanged unless explicitly updating resources. Use safe script JSON escaping (including less-than and script-closing strings). The generated main#document-presentation may be stale; Penbook regenerates the view on open and regenerates standalone markup on save. Never use the generated markup as authored source or execute imported active content. See Stage 05 for JSON envelope, limits and full contract.

## 4. Development and Testlab integration

From the prototype folder: Node 22+ for tests, Python 3 for development serving, and desktop Chromium for browser verification.

```sh
npm test
npm run check
npm run serve:tests
```

Open http://localhost:8080/. No install/build dependencies are required. The static ES-module source is the production application; no Vite or separate compilation is necessary. Tests include Node core/spatial/preset/format/cache cases, real Chromium spatial and authoring/format checks, demo file native-handle round-trips, actual offline standalone HTML and network-offline editor reload. Run the dedicated [Penbook checks](https://github.com/teodor-andonov/261114_testlab/actions/workflows/penbook-01-checks.yml) workflow for the complete reproducible suite. See Stage 06 for local test commands and benchmark methodology.

The existing Testlab assembler discovers the folder from prototype.json. Its local notebook-pen Lucide icon, plain SemVer and shared theme are retained. shellPages contains only index.html: published demo documents are copied byte-for-byte without editor navigation injection. The gallery worker handles gallery assets only; the app worker is scoped to this folder and caches explicit static assets, never user files. No separate manifest conflicts with the installable Testlab shell. Keep sw.js cache version and package.json synchronized, and update its explicit asset list when adding a runtime module or bundled demo. The Stage 07 release regression runs the actual assembler against an isolated copy of Penbook and the shared gallery shell, checks exact metadata and all eight demo byte identities, then exercises the assembled app at the real nested URL pattern in Chromium: one shared control, theme switching/persistence, two worker scopes, offline reload and demo open. The real Pages deploy job separately assembles the complete site and verifies exact public release.json and labels.

## 5. Acceptance and limits

Stage 06 records nineteen criteria with automated acceptance evidence and F17 partial (interactive OS chooser prompts and user-selected real folder unverified). Native Chromium file-handle read/write/create/save-back tests use temporary test-only origin-private storage, not production document storage. Actual local HTML files were opened after stopping the server and disabling DNS. Manual visual acceptance, physical touch/pen, real large documents, installed-app/device update behavior and native OS permission dialogs remain outstanding. The user performs these manual checks against the published release.

This is not a production-hardened editor or stable file schema. The current implementation has deliberately minimal Markdown and SVG subsets, side-panel content editing, numeric rotated freeform manipulation, approximate layout conversion, limited nested overflow behavior, a reference viewport for static freeform measurements, asset-free app templates, no external file change detection, no persistent handles and no autosave. Document templates may carry embedded assets. Stage 05 records the 256 MiB file and 128 MiB decoded embedded-resource limits. The Stage 06 stress measurements indicate raster encoding/decoding as the larger cost in the tested asset-heavy case; no broad performance guarantee or evidence requiring a redesign.

The next product decision should follow actual use and user feedback on the composition/content split, spatial constraints, file workflow, source editing and portability. No subsequent prototype is pre-scoped. This completes the staged implementation of Prototype 01.
