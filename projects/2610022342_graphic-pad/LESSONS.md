# GP1–GP4 review and reuse plan

Historical review retained. Current decisions/status are in [logs/decisions.md](logs/decisions.md) and [logs/status.md](logs/status.md); the confirmed named-view choice supersedes the unresolved frame proposal below.

Reviewed 2 October 2026. This is a source/documentation review, including selected existing tests and GP4's native-SVG branch. The old applications were not run or visually benchmarked during this review. Implemented behavior is distinguished from demonstrated user experience; reuse candidates need verification in GP5.

## Main finding

Use GP2's direct SVG editing principles, GP3's source-preservation and file-conflict lessons, and GP4's board model and floating interface as references. Build GP5 around one ordinary SVG document. Copy small compatible utilities selectively; do not fork an entire prior app as the foundation.

The earlier recap simplified the lineage: the paged HTML/SVG implementation lives in GP2, with its original handoff proposal in GP1. GP1 itself is a Fabric.js editor with a ZIP-based native file. GP3 explores constrained HTML/CSS/SVG. GP4 experiments with several persistence approaches.

## What each project contributes

| Project | Actual implementation | Useful lessons and concepts | What GP5 should leave behind |
| --- | --- | --- | --- |
| GP1 | Fabric.js paged canvas; `.gpad` ZIP with page JSON and original image assets | Paste/drop images, preserve original media, image fit/fill controls, freehand input, keyboard flow, presentation, floating controls | Fabric serialization as the document, ZIP packaging, page-switch canvas replacement, custom image behavior fields |
| GP2 | HTML wrapper with one SVG per page; canonical nodes mounted in Shadow DOM; separate SVG editor overlay | Direct node editing, SVG-native arrows using markers, inverse screen-matrix pointer coordinates, transform geometry, clean editor overlay | Required HTML/page classes, custom data-gp attributes, per-page session model, hardcoded asset-folder structure |
| GP3 | Constrained HTML/CSS/SVG editor; targeted source patches; explicit capabilities and diagnostics | Small diffs, detect agent edits on disk, safe reload/conflict distinction, capability-aware properties, cursor-anchored zoom | Required HCS classes, absolute HTML layout profile, custom connector references, HTML parser/CSS patching as an SVG parser |
| GP4 | Infinite board with spatial frames; JSON-in-SVG, native-SVG experiment, then native `.gpad` | Closest interface arrangement, frames as export regions, navigation, multi-selection, snapping/guides, gesture history, export and save edge cases | Scene-based persistence/rendering, groupId instead of real g hierarchy, private page/settings/binding attributes, naive import reduction |

## Code reuse candidates

Paths below refer to sibling repositories in Repos.

| Source | Recommendation | Adaptation or limitation |
| --- | --- | --- |
| GP2 `src/viewport.ts`: clientToSvg | Strong small utility candidate | Uses getScreenCTM inverse. Make missing/singular matrices explicit and test nested viewports and camera transforms. |
| GP2 `src/geometry.ts`: transformedBounds, unionBounds, matrixString | Adapt selectively | Establish a common coordinate space. Axis-aligned corner bounds omit some stroke/filter extents; resizeScale clamps/flips through absolute values and matrixString rounds to three decimals. Do not inherit these policies blindly. |
| GP2 `src/session.ts` | Architectural reference | Canonical node identity and overlay separation are valuable. Rewrite around a standalone SVG; remove HTML page lifecycle and temporary persisted-node editor attributes. Shadow DOM is style isolation, not a script-safety boundary. |
| GP2 `src/CanvasEditor.tsx` | Interaction reference | Inspect gesture transitions and SVG node mutation when implementing GP5. It is coupled to GP2's page/session contract, so copying the whole component is unsuitable. |
| GP3 `src/viewport.ts`: zoomAt | Strong small utility candidate | Pure cursor-anchored zoom math. Adapt arbitrary board bounds, zoom limits, and panel-aware fit behavior; keep the test intent. |
| GP3 `src/storage.ts`: externalChangeAction | Strong small utility candidate | Distinguishes unchanged disk content, safe reload, and local/disk conflict. Carry over comparison semantics and tests, then use ordinary SVG file handles. |
| GP3 `src/document.ts`: targeted attribute/text patching | Concept and test reference | Preserve unrelated source and make localized edits. Existing parse5/regex/HTML routines are not a general XML/SVG editing solution. Recompute source ranges after edits. |
| GP3 storage adapters and demo mode | Adapt the interfaces | Memory-backed examples avoid native pickers during development; file adapters separate UI from storage. Remove assumptions about index.html and assets/. |
| GP4 `src/editor.ts`: snapMove, snapResize, resizeBox | Algorithm reference | Extract geometry inputs; use SVG-derived bounds and actual transforms. Existing functions depend on Scene/Item and often axis-aligned boxes. Screen-space snap tolerance should remain consistent through zoom. |
| GP4 `src/history.ts` | Behavioral reference | One undo step per gesture and bounded history are useful. Replace Scene cloning with document operations or source/DOM snapshots. |
| GP4 `src/styles.css` and `src/App.tsx` | UI and workflow reference | Closest floating top/bottom/left/right placement. Split tools, inspector, frames, and file lifecycle into focused modules; avoid copying the monolithic app or accumulating CSS overrides. |
| GP1 `src/App.tsx`: image modes and freehand integration | Concept reference | Fit/fill/original and pressure-derived strokes are useful. Implement resulting geometry with SVG image attributes, clipping, and paths; do not preserve proprietary image/brush state by default. |
| GP4 `src/export.ts`: svgToPng | Adapt selectively | Resource cleanup and SVG rasterization flow are useful. Make resolution limits/export scale explicit; resolve fonts/images deterministically. |
| GP4 export/storage tests; GP2 session tests; GP3 storage tests | Reuse scenarios | Test preservation, overlay exclusion, external conflicts, undo gestures, page order/crop, save errors. Rewrite assertions for real SVG rather than the old formats. |

### Important correction about GP4's native-SVG experiment

On `codex/native-svg-source`, `src/document.ts` still parses supported SVG into a Scene/Item model and regenerates those items on save. It stores unfamiliar markup separately in foreign/foreignDefs arrays. The saved file is SVG, but this is not the same architecture as editing the complete SVG document directly.

That explains a key risk for GP5: a reduced import model can erase or rewrite SVG semantics even if the file extension remains `.svg`. GP2 is a better architectural reference here. GP4's native-SVG branch is useful as a compatibility test/reference, not the parser/serializer to inherit.

## UI/UX lessons to carry forward

- GP4 already implements the requested canvas-filling layout with floating tools below, properties to the right, pages to the left, and controls above. This is the strongest starting reference.
- GP1's floating CSS also moves toward this experience, but does so by hiding older docked UI and layering overrides. Build one intentional layout in GP5.
- GP2's docked top bar and sidebar consume workspace. Keep its clear tool feedback and overlay behavior, while using GP5's floating arrangement.
- GP3 exposes object capabilities and conflict states. Use those ideas to show relevant controls and explain a specific limitation without covering the canvas in permanent diagnostics.
- Preserve direct text editing, Space-pan, cursor-anchored zoom, Shift/marquee selection, numeric precision, and visible snap guides. Resolve shortcut differences across versions into one deliberate set.
- Treat frame manipulation and object manipulation as separate intentions. A frame can be an export region without owning all intersecting objects.
- Thumbnail/minimap navigation is useful for large boards, but should be collapsible and measured against actual navigation needs.
- Code and CSS show intended behavior; smoothness, visual quality, discoverability, and panel collisions still need live evaluation.

## Export lesson: PDF quality needs a fresh decision

GP1 and GP4 embed rasterized page images in PDF. GP3 captures HTML pages to PNG and embeds those too. These paths produce a PDF container, but do not retain vector geometry or editable text. GP4 also caps raster resolution and scales large PDF page dimensions.

For designer/architect output, treat vector PDF, font handling, physical units, and print scale as explicit GP5 requirements to prototype. Reuse export UI and failure cases, not the assumption that screenshot PDFs are sufficient. Raster export remains appropriate for PNG.

## Native SVG rule — confirmed by the user

Use native SVG constructs wherever possible. Do not introduce private document semantics to make a feature convenient. Before adopting any deviation, explain:

1. The requested behavior and what ordinary SVG can already represent.
2. The part that SVG cannot persist or exchange on its own.
3. A native SVG alternative and the user-visible tradeoff.
4. Any proposed custom attributes, metadata, sidecar, wrapper, conversion, or loss of editability.

Get the user's decision before adopting that deviation. This requirement applies to GP5. Old repositories' local instructions remain scoped to their own projects.

Update, 3 October 2026: the user explicitly authorizes minor, disposable settings metadata. Grid, palette, font, and interaction preferences can be saved in SVG metadata and individually promoted to local app defaults. Another editor removing it must only reset preferences. This exception does not authorize a private geometry model, duplicate scene JSON, or nonnative rendering semantics.

### Native mechanisms versus extra conventions

- Native: rect, circle/ellipse, line, polygon/polyline, path, text/tspan/textPath, image, g, transforms, gradients, clipPath, mask, defs/symbol/use, marker.
- Frames: view/viewBox and nested svg are standard mechanisms. Treating named views as ordered export frames is a GP5 interpretation, not universal artboard interchange. The initially unresolved proposal was subsequently settled by the user in favor of independent named views; external-editor recognition still needs acceptance.
- Live connectors: line/path and marker express the artwork. Persistent attachment to another object's edge needs behavior and relationship semantics SVG does not supply.
- Text wrapping: explicitly positioned text/tspan output is SVG. A persistent width-driven text layout model may require extra semantics; do not add foreignObject/HTML merely to obtain wrapping without discussing portability.
- Selection, grid, camera, undo, and snapping may live in transient/local editor state without altering SVG. Persisting them inside artwork is a separate decision.
- Lock state, guide roles, page order, and brush parameters need particular care. Standard attributes with plausible names are not automatically standard editor semantics.
- PDF export is an output conversion requested by the user, not a change to the editable SVG source. Any flattening, raster fallback, or font conversion still needs an explicit quality decision.

## Recommended next step

A small proof using real SVG: open a general document, select and transform an existing path/group, edit text/style, save, and compare in a normal SVG viewer. Include a named-view versus nested-svg frame sample. Validate this document contract before building the full interface or importing substantial old code.

No implementation code was copied, no old project was modified, and no prior test suite was rerun for this documentation-only review.
