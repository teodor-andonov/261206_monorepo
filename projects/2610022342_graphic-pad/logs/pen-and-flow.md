# Next version: Pen and Flow

Approved for local implementation on 29 October 2026 (“go go”); the user subsequently requested wrapping up and pushing the completed updates. Working title, not a new package-version decision. The implemented drawing cycle and checked output fixes are recorded in the [handoff](sessions/261029-2209_pen-and-flow-release.md). Detailed acceptance scenarios below remain targets; unexercised environments are not implied verified by publication.

## Outcome and baseline

Draw and refine intentional shapes comfortably, compose them into a small layout, and trust the resulting SVG and exports. Continue the agreed desktop mouse/keyboard focus across layouts, sketches/diagrams and SVG editing.

Everyday Design is merged into `main-local` at `57e1352`, including the Codex browser review and compact inspector fix. It is a working local baseline with acceptance work still open, not a fully verified release. Existing [Everyday Design milestones](next-update.md) retain their evidence and outstanding checks.

Code inspection: `main.ts` implements Pen through `penClick()`, accumulating points as M/L commands. It cannot directly drag Bézier handles; Enter finishes and Escape removes the unfinished path. Separate contextual node mode already supports cubic anchors/handles, exact splitting, smooth/corner and open/close. Freehand already has smoothing, sample simplification, and optional pressure outlines. Build on those capabilities rather than replacing the SVG document model.

## P1 — A proper vector pen

Priority proposal: precise Pen first, supported by a polished Freehand variant. Keep their distinction clear in the existing click-again drawing group.

- Click places a corner; click-drag places an anchor with tangent handles. Mix straight and cubic segments in one ordinary SVG path.
- Show a live next-segment preview, anchors and handles as editor decorations; distinguish the close-path target with a stable screen-space hit area.
- Click the first anchor to close with native Z; Enter finishes an open path. Double-click finishes without inserting a duplicate/zero-length segment.
- Shift constrains the current segment or handle direction to 15-degree increments; Alt breaks the active anchor's handle linkage for a corner. Show these modifiers in compact help/tooltips.
- Undo during construction removes the latest anchor/handle operation; redo restores it. Escape first cancels a live handle drag, then cancels the unfinished path. Finishing the path produces one document-history action; subsequent node edits remain normal undo steps.
- Resume a supported open path from either endpoint without creating a duplicate object; preserve the original ID, styles, references, and local coordinate system. Unsupported arc/animated paths remain intact with an explicit limitation.
- Move directly into the existing contextual node editor to refine anchors and handles; align the construction and refinement feedback and modifier behaviour.
- Respect current snap toggles and group/transformed coordinate spaces. Preview/snapping must not cause a new path to jump to its own provisional geometry.

**Acceptance:** draw an open mixed line/cubic contour, a closed logo silhouette, and a corner-to-smooth transition; finish/cancel/resume; undo/redo; repeat at 25%, 100% and 400% zoom and inside a transformed group. Save/reopen the paths and compare an independent SVG rendering. No duplicate anchors, altered sibling artwork, private path metadata, or stretched strokes.

## P2 — Freehand feel and fast settings

- Compare mouse input, fast strokes, tight corners and slow loops before tuning smoothing. Preserve intentional corners and endpoints; final geometry should closely match the preview.
- Inspect the current pointer coalescing/rAF sampling path for dropped stroke samples. Consume available coalesced samples where supported while limiting painting work to display frames.
- Offer understandable smoothing/stabilisation controls and remembered stroke width, colour and opacity, exposed immediately when the drawing variant activates. Trial a small preset strip inspired by [Spetchpad](https://notebysebas.github.io/spetchpad/index.html); retain the compact GP5 visual direction and avoid duplicate controls.
- Keep uniform drawing as native stroked paths and pressure drawing as native filled outlines. Make simulated versus physical pressure clear. Retain existing physical-stylus verification as pending until hardware is actually exercised.
- Scope cap/join/end-quality fixes to measured problems; advanced brush textures, variable-width editing, tilt and fragment erasing are later candidates.

**Acceptance:** comparable before/after strokes, no visible release jump or lost endpoint, settings remembered per variant, correct undo/cancel and native SVG round-trip. Measure preview-to-final deviation; choose an explicit fitting tolerance before changing the fitting algorithm. The existing 0.5-screen-pixel sample simplification tolerance alone is not proof of final smoothed-curve accuracy.

## P3 — Complete one real design session

Build and revise a three-frame layout containing a pen-drawn motif, a freehand annotation, text and images. Exercise text wrapping/resize and mixed styles, image crop/replace/undo, multi-object alignment/distribution and frame ordering. Moving a frame must leave artwork in place.

Save/reopen and compare the SVG; interrupt/recover a text draft and a finished drawing; cancel New/Open and failed writes without lost work. Test native save conflicts where the browser supports file handles. Inspect viewport/frame/board SVG and PNG exports and multipage PDF dimensions, order and font disclosures. Test the portable build separately. Close the inherited imported-SVG preservation checks alongside this workflow.

**Acceptance:** actual output files inspected, meaningful failure cases checked, fresh rendered evidence linked. A successful download request or green unit suite alone does not establish this milestone.

## P4 — Performance and integration

Measure the existing medium fixture and a representative drawing-heavy document on recorded hardware/browser versions. Reuse the prior target of p95 app gesture work ≤16ms, no app-attributable steady-gesture task >100ms, and property/keyboard feedback ≤100ms; report measurements and misses honestly. Check that drawing does not regenerate page thumbnails or rebuild unrelated inspector/source state.

Investigate the browser startup MutationObserver exception recorded in the review; establish whether it belongs to the browser host or application before assigning/fixing it. Check compact desktop sizes and both themes. Keep file recovery, export and PWA acceptance distinct. Installed-client/update acceptance needs its own real-browser evidence; public rollout remains a separately requested action.

**Acceptance:** appropriate tests/build checks, current representative screenshots, preservation and workflow evidence, and an explicit list of remaining supported-environment limits before merging the implementation cycle.

## Order and implementation boundaries

P1 → P2 → P3 → P4, with preservation, meaningful tests and browser checks in each substantial cycle. Use a local `dev/pen-and-flow` implementation branch after scope agreement. Isolate pen construction state/geometry in a focused module rather than expanding `main.ts` with another large state machine; reuse native path operations in `paths.ts`. Keep previews, handles and construction state outside saved artwork. Explicitly settle in-progress drawing before source/file transitions and keep recovery behaviour consistent.

Native SVG stays authoritative. Independent named-view frames, original IDs/references, imported styles/defs and active-content isolation remain required. No 3D/orbit model, scene JSON, permanent Layers panel, cloud collaboration, boolean geometry or new custom rendering semantics is included by this draft.

Open product choices: final version/name and publication date; whether the preset-strip trial earns permanent space. This draft interprets “good pen” as both deliberate Bézier construction and comfortable freehand, with Bézier construction the first priority. Detailed modifiers and history behaviour above are recommendations awaiting feedback, not inferred user decisions.
