# Next update: Everyday Design

29 October handoff: this development cycle is now merged into `main-local` at the user's request (`57e1352`). The remaining acceptance checks below carry forward; they have not all passed. The next-version planning draft is [Pen and Flow](pen-and-flow.md). Browser access is now available; disabled-access statements below describe the original planning/implementation context.

Implementation plan, updated 28 October 2026. The user approved this plan and implementation start, including contextual path editing. Product direction: **all three workflows, a major usability/reliability update, desktop mouse and keyboard first**. Local code is on `dev/everyday-foundation`; [implementation evidence and open gates](sessions/261028-2259_everyday-design-build.md) distinguish automated checks from pending browser acceptance. Overall V01 branding/version/date and publishing approval remain open.

## Product outcome

Graphic Pad should support a sustained design session across boards/layouts, sketches/diagrams, and ordinary SVG editing: create or import, arrange and refine, save and recover, then deliver correct files. Responsive feedback, predictable interactions, and preservation of work are release requirements throughout the cycle.

The previous recommendation to pick one workflow is superseded by the user's explicit choice of all three. Broad scope will be delivered through integrated checkpoints, each leaving a usable local build. A green test suite alone does not establish everyday usability.

## Guardrails

- Ordinary SVG XML remains authoritative. No replacement scene format, hidden duplicate artwork, or private rendering engine.
- Retain independent named-view frames, native image crops, whole-object erasing, click-again tool variants, compact floating chrome, and separate page overview.
- Match the existing project design direction; TA design-system material is excluded. Keep ordinary actions discoverable with contextual depth and consistent shortcuts.
- Geometry fields exclude strokes/markers and display integer units. Visual hit/selection/export extents can account for paint without changing those geometry semantics; document which bounds each operation uses.
- Existing rich imported styles/effects/animation are preserved; simple editors must not flatten or silently reinterpret them.
- Store recovery/editor state outside the artwork; saved geometry and text remain normal SVG. If a proposed behavior needs extra meaningful semantics, explain the native alternative/tradeoff and obtain a product decision first.
- Source stays local. Work on dev branches, merge good cycles into `main-local`, and publish runtime `main` only on an explicit release request.

## M0 — Reproduce the real workload

**Deliver:** an acceptance corpus, issue register, and current interaction/performance baseline.

- Build three representative documents: a multi-frame image/text layout; an annotated sketch/diagram; and an imported SVG with paths, nested groups/transforms, definitions, gradients, clipping, text, and references.
- Add a medium-load fixture: initial target 1,000 visible elements, 20 frames, and 20 embedded images with recorded pixel/byte sizes. Record actual machine, browser, viewport, and fixture details. Adjust this explicit target only with a documented reason.
- Exercise tool switching, selection/marquee/group navigation, move/resize/rotate, snaps, text, images, frame operations, undo/cancel, save/reopen, exports, and app interruption.
- Triage reproducible bugs as data loss/preservation, blocked workflow, interaction correctness, performance, or visual/discoverability. Record reproduction and expected behavior. Do not classify an unverified code suspicion as a confirmed bug.
- Measure the cost of pointer updates, SVG serialization/history, DOM/bounds queries, inspector updates, and thumbnails. Existing code serializes at checkpoints, rebuilds UI in `render()`, and has special paths for gesture rendering; profile before changing architecture.

**Exit:** baseline fixtures and prioritized issue list; rendered screenshots linked to the session; measurable performance baseline. Browser access is currently unavailable, so fresh browser evidence must be obtained during implementation before visual acceptance closes.

## M1 — Protect work and stabilize the editor core

**Deliver:** reliable document lifecycle, explicit state transitions, and recovery.

- Make New/Open/Save/Save As, rename, failed/cancelled pickers, downloads, external changes, and conflict recovery coherent. Reuse the existing unload warning, file-write guard, and image paste rather than recreating them.
- Expose a compact document identity and modified/saving/saved/conflict indicator with accessible text. Distinguish a requested download from verified direct-file writing; do not claim a browser download completed without evidence.
- Offer normal save/discard/cancel transitions instead of requiring typed NEW/OPEN. Do not clear the current document or recovery on a failed/cancelled replacement.
- Add local recovery of completed edits using the actual SVG plus minimal recovery context, stored outside artwork. Debounce after committed changes; avoid full-document persistence on every pointer sample. Restore is explicit and does not overwrite the original file.
- Specify multiple tabs/document identity, storage quota/failure, stale recovery, and external-file conflicts. An older recovery entry must not silently overwrite a newer one. Recovery failure is visible and does not block explicit save.
- Centralize tool/gesture/text/crop transitions so Escape, pointer cancel, lost focus, source edits, file changes, and tool changes cannot leave stale selections or unfinished transactions. One completed gesture creates one undo entry; cancellation restores its start.
- Extract focused history/file/recovery and interaction responsibilities from `main.ts` as needed, preserving direct SVG editing. Avoid a whole-app rewrite.

**Exit:** deterministic tests plus actual browser scenarios for save/cancel/failure/conflicts/recovery, and no unresolved data-loss or preservation bugs in the supported corpus. Recovery remains distinct from disk autosave and source backup.

## M2 — Make the canvas responsive and predictable

**Deliver:** consistent mouse/keyboard interaction and measured smoothness.

- Fix hit testing for small/overlapping objects, transparent fills, cropped images, nested groups, and rotated selections. Use stable screen-space hit tolerances across zoom levels; do not select editor decorations.
- Make click/Shift-click/marquee, group entry/exit, drag thresholds, modifier-copy, deselect, and Escape consistent. Preserve normal text selection/shortcuts inside editable fields.
- Complete predictable resize/rotation behavior for supported geometry and multi-selection. Maintain aspect-ratio modifiers and avoid changing stroke thickness where native mutation supports it; preserve complex imported structures when conversion would be destructive.
- Improve snap feedback and tolerances during move/resize. Prevent surprising jumps and make grid/object snaps independently controllable. Repeated keyboard nudges should group into a useful history step without merging unrelated operations.
- Schedule high-frequency rendering work sensibly; avoid rebuilding the inspector, serializing documents, or generating page previews during pointer samples where unnecessary. Cache/invalidate geometry and previews deliberately. Preserve active field focus while editing.
- Fill gaps in shortcut discoverability and focus handling using existing compact controls/tooltips and a concise shortcut reference. Desktop controls must remain operable by keyboard.

**Initial performance targets:** on the recorded medium fixture, aim for p95 app gesture work at or below 16 ms, no app-attributable task above 100 ms during steady pan/drag, and visible keyboard/property feedback within 100 ms. Report browser presentation/frame behavior separately; these are targets to measure, not claims of achieved 60 fps. If hardware/fixture makes a target unrealistic, record the measurement and revised threshold before acceptance.

**Exit:** repeatable gesture/keyboard regression cases and before/after measurements. No open blocker affecting selection, transforms, undo/cancel, or typing in the supported workflow.

## M3 — Complete practical layouts and page composition

**Deliver:** useful typography, arrangement, image placement, and frame controls.

- Complete left/center/right and top/middle/bottom alignment plus horizontal/vertical distribution for eligible selections. Define whether alignment targets the selection or an explicit frame; never infer a destructive coordinate-space change.
- Improve in-place simple-text editing and selection; provide native font family/size, weight/style, text alignment, and line-spacing controls where the selected structure supports them. Preserve styled tspans/text-on-path unless deliberately edited through a compatible operation.
- Add opt-in wrapped text for simple editor-created text frames if it can be expressed with a native viewport and positioned tspans. Resizing can recompute native lines; other SVG viewers render the saved result. Infer the editable scope from supported native structure, preserve untouched imported text, and do not introduce a private text-layout schema. If this contract cannot be met, stop that feature at a documented decision point rather than silently changing formats.
- Polish image paste/drop/import/replace and Contain/Cover/Stretch/custom crop, including undo/cancel, aspect ratio, transform context, and original-data preservation. Placement should be intentional and visible after insertion.
- Add useful frame size presets, orientation, and duplication while preserving named views and whole-unit fields. Make ordering, navigation, and overview behavior clear without adding another permanent panel.
- Make multi-selection inspectors show mixed/unsupported values honestly; changing one property must not reset unrelated appearances.

**Exit:** build and revise a three-frame layout with text, images, and diagrams; save/reopen it and preserve layout/content. Check compact desktop window sizes and both themes. Wrapping requires native round-trip/rendering evidence before inclusion is accepted.

## M4 — Make drawing and SVG refinement useful

**Deliver:** stronger native creation and visual refinement without sacrificing imported artwork.

- Improve freehand smoothing and simplify excessive sample noise with a documented visual-error tolerance. Preserve mouse feel and final native paths; no private brush state is required to render saves.
- Add native line/arrow endpoint editing and clear endpoint hit targets. Changing an endpoint should not unpredictably transform the whole arrow. Persistent smart attachment relationships remain a separate design decision.
- Strengthen stroke editing with native line caps/joins and basic dash controls, plus reliable mixed fill/stroke/opacity editing.
- Add basic linear/radial gradient controls using ordinary defs/gradient/stop elements. Handle shared references explicitly: editing a shared definition versus creating an independent paint must be clear and preserve other objects. Do not reduce patterned/complex imported paints to solids merely by opening properties.
- Improve SVG source-edit validation and recovery from malformed input; preserve the last valid artwork until a valid edit is committed. Check definitions, IDs/references, nested transforms, comments/namespaces, styles, and active-content isolation throughout save/reopen.
- **Path/node mode is approved and locally implemented:** contextual entry from selected supported paths; node/handle selection, move/add/delete, straight/curve segments, smooth/corner behavior, close/open subpaths, and predictable undo/cancel. Keep unsupported arc/specialized cases intact with clear limits. The replacement still needs current browser acceptance.

**Exit:** create/refine the diagram and imported-SVG corpus, save/reopen, and compare rendering. Native SVG features that lack dedicated visual editors remain preserved/source-editable; this is not a claim of universal SVG editor coverage.

## M5 — Trust the output and installed app

**Deliver:** checked exports, release lifecycle, and portable fallback.

- Test frame/whole-document SVG and PNG content, crop bounds, transparency, scale, dimensions, resource readiness, and actual downloads. Handle failure clearly instead of reporting success early.
- Test vector PDF page order, exact page sizes, supported paints/images, selectable text where supported, and font policy. Surface unsupported effects/resources/font substitutions before export; no silent raster fallback or unverified exact-font claims.
- Keep geometry-field bounds distinct from visible painted extents; test thick strokes/markers/effects near frame edges and document intentional crop behavior.
- Exercise hosted PWA install/launch, initial caching, offline reopen, waiting updates, and recovery across reload. New releases must not forcibly reload active drawings. Preserve manifest identity and repository scope.
- Check the standalone portable HTML separately, including direct file-origin behavior and resource limitations. Runtime-only publication still excludes source, logs, test artifacts, and portable HTML.

**Exit:** inspected output artifacts, verified live-install/update scenarios when a release is explicitly requested, and documented fallback/unsupported behavior. Local preview acceptance and public release verification are separate states.

## M6 — Integrated release candidate and real use

Run all three full scenarios on Windows desktop with mouse/keyboard. Target current Chrome and Edge; record exact versions tested. Other browsers are best-effort until exercised. Mobile/tablet/stylus optimization is outside this update's primary acceptance scope.

| Scenario | Required result |
| --- | --- |
| Board/layout | Compose and revise three frames with text/images; crop/replace; align/distribute; save/reopen; export ordered pages |
| Sketch/diagram | Draw, annotate, arrange, adjust arrows; use snaps/modifiers; undo/cancel; resume without lost work |
| SVG editing | Import representative rich SVG; edit supported geometry/paint/text; preserve unrelated content and references; save/reopen outside the editor |
| Interruption/conflict | Cancel pickers, simulate failed writes/storage, interrupt/recover, and change a linked file externally without silent loss |
| Performance | Repeat the recorded medium-load traces and meet agreed budgets or explicitly resolve misses |
| Delivery | Inspect SVG/PNG/PDF artifacts and test the PWA/portable paths under their supported conditions |

Release exit: no known reproducible data-loss, preservation, or supported-workflow blockers; suites/build pass; current screenshots and trace/export evidence are linked; user hands-on feedback is addressed; remaining defects/limits are visible. This is an evidence-based gate, not a promise that software has zero bugs.

## Delivery order and engineering responsibilities

M0 → M1 → M2 establishes the foundation; M3 and M4 then expand all three workflows; M5/M6 close the loop. Preservation, tests, screenshots, and representative-document review happen in every checkpoint, not only at the end.

Use coherent local branches such as `dev/everyday-foundation`, `dev/everyday-canvas`, `dev/everyday-layout`, `dev/everyday-svg`, and `dev/everyday-delivery`. Keep checkpoint commits and merge good cycles into `main-local`. Planned ownership: file/recovery modules for M1; geometry/interaction/render scheduling for M2; text/images/styles/frame UI for M3; paths/paints/document/source editing for M4; export/service-worker/build for M5. Extract modules as the change warrants, preserving normal SVG as the data model.

Run meaningful preservation, file/recovery, geometry/history, and changed-feature tests plus TypeScript/build after substantive changes. Capture representative rendered screenshots after substantial development runs or meaningful UI checkpoints in `logs/visuals/`, following the user's clarified cadence; keep disposable output in `test-artifacts/`. Do not manufacture a screenshot when tools are unavailable; leave the visual gate open. No automated/agent merge to public `main`, source upload, or publication is authorized by this plan.

## Explicit boundaries and decisions

This is a broad everyday-design update, not every SVG feature in one cycle. Full advanced typography/shaping, complete font embedding, boolean geometry, visual mask/filter/symbol authoring, CAD constraints/exchange, persistent smart connectors, animation authoring, cloud collaboration, and a new design system are not proposed deliverables here. Imported constructs remain subject to preservation tests. A hierarchical Layers panel was previously excluded; adding it needs a separate product decision rather than silently expanding chrome.

Contextual path/node editing was approved with the implementation start. Remaining native-semantics issues discovered during implementation will be explained concretely. The project lead should resolve routine implementation choices autonomously within the agreed product direction. Browser access currently blocks rendered evidence and performance/real-use acceptance; it does not establish that those gates passed.

## Planning history

The original 22:08 draft proposed one lead workflow. At the user's subsequent instruction, scope broadened to all three, a major usability/correctness/performance update, desktop mouse/keyboard. The original draft remains in history and is marked superseded. No timeline, final release number, or deployment was inferred from those answers.
