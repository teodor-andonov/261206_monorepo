# Penbook — Stage 02 spatial engine and rendering

**Status:** Implemented and verified spatial checkpoint. Internal version 0.0.2; experimental schema 1.

**Scope authority:** [Prototype 01 brief](PENBOOK_PROTOTYPE_01.md). Read [Stage 01](PENBOOK_STAGE_01_ENGINE.md) for unchanged model, history and resource fundamentals. This describes actual implementation choices, not new commitments to future features.

## 1. Architecture and entry points

Stage 02 extends the same authoritative JSON model with explicit content, layout and view registrations. It introduces no alternative editable DOM model and no runtime dependencies.

| Area | Implementation |
|---|---|
| `src/application.js` | `createRegistry()` explicitly registers the three production content modules and the native layout/view implementations before constructing the engine. |
| `src/layouts/model.js` + `render.js` | Model contracts plus native CSS rules for immediate-child allocation and container layout. |
| `src/layouts/convert.js` | Deterministic, transaction-based conversion among the three supported layouts and explicit extent changes. |
| `src/render/renderer.js` + `style.js` | Keyed recursive DOM renderer, safe shared styles, finite freeform bounds and resource-aware lifecycle. |
| `src/content/` | Minimal text, image and SVG modules; constrained Markdown parser and static SVG sanitiser. |
| `src/views/navigation.js` | Scroll, canvas pan/zoom and paged navigation over the same rendered composition. |

The public API is `src/index.js`. The model-only registry remains usable without DOM implementations, and the test-only content type remains outside the production registry. The engine now indexes each immutable document snapshot once: renderer lookups use the cached block index instead of repeatedly traversing the whole document. Transaction draft operations remain deliberately simple. Module-specific resource validation is an optional registry hook; the core still does not know content-type names.

## 2. Shared rendering and lifecycle

```js
import { createRegistry, makeDocument, Engine, Renderer, Navigator } from './src/index.js';

const registry = createRegistry();
const engine = new Engine({ registry, document: makeDocument() });
const renderer = new Renderer({ engine, registry, host: stage });
renderer.render();

const navigation = new Navigator({
  engine, registry, renderer, viewport, stage, view: 'scroll'
});

// After a meaningful model transaction or undo/redo:
renderer.render();
navigation.refresh();

// When closing a document:
navigation.dispose();
renderer.dispose();
engine.dispose();
```

Use a dedicated render host. The renderer reconciles outer block wrappers and inner content/container regions by stable ID, not array index. Unchanged native payload and effective properties skip module update. Reparenting and reordering reuse the same mounted node when its kind/type are unchanged. Changed modules receive their own update call, while unrelated modules keep DOM identity and resource leases. Removal/type replacement unmounts the previous module. Container/layout styles are diffed by property. ResizeObserver schedules a finite postorder freeform measurement pass when content dimensions change.

Current content hooks:

- `mount(host, context)` returns module runtime state.
- `update(state, context)` updates that mounted module.
- `unmount(state)` releases module-owned resources.
- `renderPresentation(host, context)` uses the same visual rendering path (normally delegates to mount).
- Existing validation, property declarations, reference enumeration, scoped commits and commands remain supported.

Use `Renderer({mode:"presentation", ...})` for the same visual composition without an editing capability. The presentation context is read-only and contains no commit function. It is not the HTML envelope or offline asset packager: Stage 05 will use the shared rendering rules and appropriate export resource resolution. Current presentation still depends on a live engine resource service. Stage 03 must layer authoring controls on the existing DOM rather than duplicate the layout/render engine.

There is one rendering pass per explicit render call. Payload signatures currently compare JSON strings, and the whole logical tree is visited; DOM mounting/updating is targeted, but the model is still snapshot-based. No large-document latency claim or virtualisation is made. Selection/gesture routing and editor lifecycle are next-stage concerns.

## 3. Spatial semantics

Logical units remain CSS pixels, independent of zoom. The outer wrapper belongs to the parent's allocation; a container's inner region resolves its authored extent independently.

| Axis | Current rule |
|---|---|
| Fixed child size | Explicit outer width or height in CSS px. |
| Fit child size | Intrinsic size; text can wrap to the allocated definite parent width in flow/grid. |
| Fill child size | Uses definite parent space; if that axis is unconstrained, falls back to intrinsic sizing. |
| Fixed container extent | Inner region retains its explicit dimension, even if its outer allocation differs. Overflow/clip policy determines visibility. |
| Auto container extent | Content-driven size. Native intrinsic flow/grid sizing, or measured finite freeform bounds. |
| Available container extent | Fills a definite outer allocation (or definite root viewport); otherwise falls back to content sizing. |
| Unbounded extent | Freeform layout only. Finite DOM size derived from child bounds; negative coordinates supported, camera can pan independently. |

### Layouts

- **Flow:** native flexbox, horizontal/vertical direction, gap/padding and basic cross-axis alignment. Fixed/fit children do not shrink by default; fill children on a definite main axis share remaining space, and fill on the cross-axis stretches. If the available main axis is exhausted, overflow can occur rather than creating negative size. Explicit fit beats stretch.
- **Grid:** native CSS Grid with equal flexible tracks (`minmax(0,1fr)`), one-based start indices and spans, independent draw order. An indefinite axis resolves intrinsic flexible track size via the browser, rather than requiring an authored dimension. Fill stretches a child over its allocated area when that axis is definite. Overlap is legal.
- **Freeform:** native positioned children with authored x/y and optional top-left rotation; sizes use the common allocation rules. Fill on a definite freeform axis occupies that axis minus padding; a nonzero coordinate can intentionally extend beyond the parent. Auto/unbounded axes use finite measured bounds, including rotated direct child rectangles and the logical origin. Negative coordinates are shifted only in the derived DOM on indefinite axes; coordinates in JSON never change. Padding is included in finite bounds. Fixed axes keep origin zero; off-page objects may overflow or be clipped. Nested boards are measured bottom-up. Deliberate clipping, extreme browser limits and deeper overflowing descendants are not a comprehensive export bounds solver.

Draw order is CSS z-index within each container's isolated stacking context. Ties use DOM/structural order. A transparent SVG annotation spanning a fixed grid is an ordinary block and can be drawn above or below its siblings without changing the hierarchy. Covered-object authoring selection is Stage 03.

### Layout conversion and explicit extent

```js
const result = engine.transact('Convert to grid', tx =>
  convertLayout(tx, 'root', { type: 'grid', columns: 3 })
);
console.log(result.value); // warnings
engine.undo();
```

Conversions preserve content payloads, IDs, resource references, draw order and stored inactive placement slots. Spatial-to-flow/grid order follows row-major coordinates with stable original-order tie-break. Existing valid grid placements are reused; new placements use deterministic cell order, with an explicit warning if cells must be shared. Freeform placements are restored if remembered; otherwise approximate measured positions (if supplied) or a simple vertical sequence. Flow necessarily loses the visual overlap until another spatial layout is selected. Conversion from unbounded to flow/grid converts those axes to auto, with warnings; converting back restores freeform placement but does **not** automatically restore unbounded extent. Explicit `changeExtent` or undo can restore it. Extents and view are separate; neither view nor camera changes rewrite the source.

No automatic layout conversion occurs on view switch. General reparenting retains identity; the Stage 01 default-placement policy remains unless an explicit parent-context placement is supplied. Coordinate-preserving drag reparenting belongs to authoring.

## 4. The three content types

| Type | Native payload | Exposed properties and current renderer |
|---|---|---|
| Text | `{markdown: string}` | Font size, safe text color; semantic headings, paragraphs, simple ordered/unordered lists, emphasis, links, code spans/fences, quotations. |
| Image | `{resourceId, alt, caption}` | Contain/cover/fill, ordinary img/figure, original resource bytes and shared URL leases. |
| SVG | `{svg: string}` | Contain/cover/fill via preserveAspectRatio, safe static inline SVG. |

All three are independently registered and can be inserted and edited through scoped transactions. The real content editor controls are Stage 03. The current harness exercises a simple text commit and local file-byte image import helper. `importImage(engine, blockId, file)` reads bytes before a transaction, validates supported raster MIME and target type, then updates the image resource reference. File bytes are not transcoded. Raster MIME allowlist: PNG, JPEG, WebP, GIF, AVIF, BMP. Same bytes/MIME reuse the resource; undo restores the previous ID. MIME is a declared type, not full image integrity verification: a corrupt raster payload may fail browser decode. Native file picker UI and error handling remain later work.

The Markdown implementation is deliberately small and local: a bounded subset sufficient for the brief's headings, paragraphs, emphasis, lists and links. It builds DOM nodes with text content, never interprets raw HTML, never auto-loads remote Markdown images, and permits explicit http/https/mailto links. It is **not CommonMark-complete** (nested list/complex inline syntax, escapes and advanced constructs are not comprehensive). Replace with a justified parser when the actual authoring experience requires it.

SVG source remains authored, independent of its safe derived output. The static renderer parses XML, rejects DTD/entity declarations and excessive source/node/depth limits, and **reconstructs** nodes using a restricted SVG tag/attribute allowlist. It accepts basic shapes, paths, text, groups, transforms, static paint/stroke and viewBox. Scripts, event attributes, arbitrary style, external URLs, foreignObject, image, animation, IDs, use, gradients, filters and other unsupported constructs are removed rather than inserted. Invalid XML receives a visible placeholder; stripped constructs are counted on the derived node. A syntactically malformed SVG string can still exist in the model as native source; Stage 03 source editing should expose parse/sanitisation diagnostics before committing user edits. The source is never executed. This is a deliberately limited static SVG subset and **not** a full SVG editor or production security certification.

Document appearance uses a restricted color/border vocabulary and explicit CSS properties rather than arbitrary authored CSS declarations. The sanitizer does not guarantee that every safe SVG appearance or CSS color is faithfully representable. Unknown content modules produce a safe placeholder while preserving the opaque source.

## 5. Views

`Navigator` uses registered view implementations and owns session-only camera/page state.

- Scroll: normal browser overflow and untransformed composition.
- Canvas: cursor-anchored wheel zoom, drag to pan with middle button, Alt+left drag or empty viewport/stage; fit/reset, clamped scale and inverse coordinate conversion including freeform origin and viewport transforms.
- Paged: selects ordinary fixed-size direct child containers in structural order; hides other root children using derived DOM visibility while active and restores them on exit. No document rewrite. If there are no suitable pages, the composition remains visible. Page creation and template persistence are Stage 04.

Fit is a canvas navigation command. Current page/scale/pan/scroll are not authored properties. Page view does not yet implement spreads, responsive fit-to-page or thumbnails.

## 6. Development harness and verification

Run `npm test` and `npm run check` from the prototype with Node 22+. Run `npm run serve:tests` to serve the isolated folder on localhost:8080 and open `tests/browser.html`. This is a development static server only; no application backend. The harness includes four synthetic fixtures using the same engine: text note with an embedded shared raster resource, negative-coordinate board, fixed architectural grid with transparent full-page annotations, and nested pages/freeform. These are generated development fixtures, not yet the final five editable HTML demo documents.

A dedicated path-filtered workflow at `.github/workflows/penbook-01-checks.yml` was added to obtain real native Node and Chrome verification. It checks only Penbook source and runs with read-only repository permissions; existing Testlab deployment and shared UI infrastructure were not modified. It uses a local static test server and headless Chrome DOM output with an explicit pass/fail marker.

**Verified run:** [Penbook 01 checks #46143957349](https://github.com/teodor-andonov/261114_testlab/actions/runs/46143957349) at commit `3c44a44cb19eba818272d97e09325902322da4d1`, 28 November 2026. Ubuntu GitHub Actions runner, Node v22.23.5, Google Chrome 158.0.8127.36.

- **40/40 native Node tests passed:** 30 previous model/fixture regressions plus 10 spatial, module, safety and presentation-context tests. This also establishes native ESM execution for the Stage 01 engine, which was previously verified only in the V8 binding harness.
- **10/10 headless Chrome tests passed:** semantic Markdown and actual raster decoding/shared URL; fixed grid size and full-page overlap/draw order; negative freeform bounds/camera inverse/conversion/undo; nested available/fixed/freeform and paged view; inert unsafe Markdown/SVG; shared editor/presentation appearance without authored changes; real horizontal/vertical fixed-fit-fill geometry; retained node identity through reparent and unknown payload placeholder; local File byte import/dedup/replacement/undo; registration-only module rendering and read-only presentation.
- The existing [Testlab validation workflow](https://github.com/teodor-andonov/261114_testlab/actions/runs/46143957332) also completed successfully for that commit.

No manual desktop visual review, real file picker permission test, physical touch/pen test, standalone file:// or offline export test was performed. Headless browser tests are assertions of actual DOM/CSS behaviour, not a claim of complete UI usability or file compatibility. No production build or published Penbook gallery entry exists yet; the harness is local. No formal performance measurements yet.

| Acceptance | Stage 02 evidence and remaining scope |
|---|---|
| F01 | Model + actual unsupported-content placeholder passed; further real authoring required. |
| F02 | Registered test-only content insertion, property editing, mounted rendering and shared read-only presentation demonstrated; actual format serialization/export pending. |
| F03 | Native freeform/flow/grid, horizontal/vertical flow, fixed/fit/fill, nested available/fixed/auto/unbounded rules demonstrated; deeper constraint/fallback cases can be expanded. |
| F04 | Full-grid SVG overlap, z-index and tree independence passed; hierarchy-based selection pending. |
| F05 | Free → grid → flow → free coordinates/identities/payload/undo and explicit extent change tested; visual approximation warnings documented. |
| F06 | Previous structural tests plus DOM identity through reparent; visual authoring operations pending. |
| F07 | Scroll/canvas/paged switching and inverse coordinates without source edits passed. |
| F09 | Prior chronological history plus conversion and image-dependent undo tested; cross-mode UI interaction pending. |
| F10 | Unaffected image/SVG mount identity through text edits, mounted content through reparent and module-local property update tested; full editing lifecycle pending. |
| F18 | Previous model rejection plus unsafe Markdown/SVG reconstruction and literal content tested; HTML encoding/file safety and more extensive security checks pending. |
| F08, F11–F17, F19–F20 | Actual authoring modes, full presets, formats/persistence, real demos and performance evaluation remain pending (F12 source-only JSON baseline exists from Stage 01). |

Stage 02 is complete at the spatial/renderer checkpoint, not full Prototype 01 acceptance. No future content types have been added.

## 7. Stage 03 handoff

Build the actual authoring shell, persistent composition/content modes, generic selection/overlays and properties, contextual command system, scoped native editors and source editing on these contracts. Call renderer reconciliation after committed changes; preserve unaffected modules and runtime input state. Use hierarchy to reach covered blocks. Keep view state independent. Address any real spatial limitations exposed by editing without introducing a parallel document model or renderer.
