# Next update — working proposal

Created: 28 October 2026 22:08, Europe/London.

**Status:** Superseded planning draft, retained for history. The user subsequently chose all three workflows, a big usability/reliability update, and desktop mouse/keyboard. Use the [current Everyday Design plan](../next-update.md) and [direction record](261028-2220_update-direction.md). The unanswered-question language below describes this draft's original state, not the current direction. No release was requested.

## Recommended outcome

Make Graphic Pad dependable and pleasant for a complete everyday creative session: create/open a document, compose and revise it, save/reopen it, export it, and continue after an interruption. Focus new capabilities around one chosen workflow rather than expanding unrelated tools.

Working recommendation: boards/layouts on desktop, with a substantial but bounded cycle. This remains an agent recommendation pending the user's answers.

## Product questions awaiting answers

1. Lead workflow: boards/layouts; sketching/diagrams; or general SVG editing?
2. Cycle size: a substantial connected workflow; focused existing-feature polish; or a larger toolset expansion?
3. Input target: desktop mouse/keyboard; desktop plus stylus; or desktop plus tablet/touch? The user may also provide current frustrations or must-have features.

Questions were presented together through the input panel. No choice is treated as submitted merely because it is preselected. Do not finalize dependent scope until the answers arrive.

## Confirmed constraints carried forward

- Ordinary SVG is authoritative; preserve unrelated content and native rendering semantics.
- Independent named-view frames, click-again variants, text-only Frames plus separate overview, and theme isolation remain the current product decisions.
- The user previously hid node editing. Returning it requires an explicit product decision, not an assumption that a general SVG editor needs it immediately.
- Local source stays on development branches and `main-local`; public runtime-only `main` is prepared/pushed only for a requested release.
- TA project-memory conventions apply; its design-system material is excluded.

## Stage 1 — Establish the working acceptance baseline

Choose small representative SVG documents for the selected workflow, plus one preservation document with nested transforms, definitions/references, images, text, and named views. Exercise the actual app and log reproducible failures and friction. Retain a moderate-document case to detect interaction/performance regressions; agree its size before claiming performance targets.

The baseline already has an unsaved-change unload warning, explicit-save flows, external-change conflict handling, and image clipboard paste. Inspect and improve them as needed rather than presenting them as absent. Existing tests and old screenshots do not replace a current browser workflow check.

**Exit:** bounded issue list with expected behavior, representative inputs, and a fresh rendered screenshot when browser access is available. If access remains disabled, record visual acceptance as incomplete rather than inventing a result.

## Stage 2 — File confidence and interruption handling (recommended)

Candidate deliverables, to confirm against the chosen cycle size:

- Make document identity and modified/saved/conflict states understandable without adding persistent canvas clutter. Differentiate a browser download from a retained direct-file connection.
- Improve New/Open/close transitions and cancellation without silently discarding work. Existing confirmation behavior can be simplified if that improves the selected workflow.
- Add local recovery of committed document edits if included in scope: store the SVG itself outside the artwork, debounce writes after committed changes, and offer explicit restore/discard after interruption. Recovery must not silently write over a file, imply disk saving, or execute imported active content.
- Define recovery storage failure, quota limits, and interaction with external-file changes. Do not promise unlimited image-heavy document recovery without measurement.
- Verify save, save-as/copy, reopen, external-file conflicts, and browser-download fallbacks with actual results where available.

**Exit:** accepted save/reopen and interruption scenarios, no silent overwrite in tested conflict cases, and clear distinction between recovery and explicit disk save. Browser-specific/manual checks remain explicitly open until run.

## Stage 3 — One focused creative workflow (selection pending)

| Focus | Candidate scope to refine | Outcome |
| --- | --- | --- |
| Boards and layouts | Text/image placement and editing, existing fitting/crop/replace behavior, precise arrangement, frame sizing/order, coherent output controls | Compose a small multi-frame layout and revise it without fighting controls |
| Sketching and diagrams | Drawing feel, selection/hit testing, snapping/arranging, arrow endpoint behavior using native geometry, consistent cancel/undo | Draw and reorganize a diagram with predictable gestures |
| General SVG editing | Representative imported-document editing and preservation; choose a small set of visual editing gaps | Edit existing artwork without losing unrelated SVG structure |

Do not implement all rows automatically. Concrete additions, affected modules, and exclusions must be fixed after the user's direction. If the chosen workflow needs wrapping, persistent connector bindings, or other extra semantics, propose a portable native representation and disclose the tradeoff before implementation.

**Exit:** the selected representative document can be completed end to end, with gesture undo/cancel and save/reopen behavior demonstrated.

## Stage 4 — Deliverable quality and PWA acceptance

- Verify SVG and PNG output content, crop, transparency, dimensions, and download completion for the selected documents.
- Verify supported vector PDF page order/dimensions and text behavior, and honest handling of unsupported effects/resources/fonts. No silent raster fallback or custom-font promise.
- Exercise the hosted app at the repository subpath, offline after initial caching, and across a waiting service-worker update. Confirm an active editing session is not forcibly reloaded.
- Check the local portable build separately; it has no SW registration.
- Inspect changed UI at desktop and compact window sizes, and the chosen input devices. Do not claim real stylus/touch validation without hardware evidence.

**Exit:** documented checks and actual exported artifacts/screenshots for the selected workflow. Unsupported or unavailable coverage is listed, not silently marked passed.

## Engineering and review approach

Work on a coherent `dev/<scope>` branch. Change the owning modules; extract focused pieces from `main.ts` only when the feature benefits, without an unrelated architecture rewrite. Add meaningful regression tests for changed preservation, file/recovery, gesture, and export behavior. Run the suite/build after substantive changes. Keep test output in `test-artifacts/`, curated visual evidence in `logs/visuals/`, and update status/decisions/session notes throughout.

Finish with a reviewable local build, a concise user test list, evidence, and known limits. Merge good cycles into `main-local` under the existing workflow. Preparing/pushing runtime `main` remains a separate explicit release action.

## Proposed deferrals, not yet approved exclusions

Avoid adding a hierarchical Layers panel, gradient/mask/symbol editors, boolean operations, CAD semantics, broad animation authoring, cloud collaboration, or a visual redesign merely to make this cycle larger. V01 may eventually include some of these; its scope remains open. Node editing, rich text, and smart connectors need individual prioritization rather than automatic restoration/inclusion.

## Planning handoff

Finalize the lead workflow, update size, device scope, concrete feature list, acceptance matrix, and deliberate deferrals after the user's replies. No calendar estimate or package-version change is committed. This planning cycle changes documentation only; no new UI screenshot or app test run is claimed.
