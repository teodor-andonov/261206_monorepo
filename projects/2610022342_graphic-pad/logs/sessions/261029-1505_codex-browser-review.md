# Codex browser review and screenshot setup audit

Created: 29 October 2026 15:05, Europe/London.

The user asked to continue development, review the app in the Codex browser, and check automatic screenshot setup against TA standards. Work stayed on `dev/everyday-foundation`; no merge or publication occurred.

## Current browser review

The old preview process was no longer running. Started `npm run dev -- --port 4174`; the local app now opens in the Codex in-app browser. Reviewed the demo at the default 1280×720 viewport and the diagram acceptance fixture through the actual SVG source editor. No disk fixture was modified.

- Selection displays geometric properties; rectangle settings appear on tool activation; clicking the active grouped button opens variants.
- Drawing a rectangle updates the document to Unsaved; undo removes it and restores Local status.
- Page overview displays the two demo thumbnails; frames remain compact rows in the separate panel.
- Source apply loads the diagram; double-clicking the cubic opens node mode. Add inserts a visible anchor; undo restores the exact original `d="M100 500C250 360 400 650 600 500"`, read from the rendered SVG DOM.
- At 800×600, zoom controls overlapped the long inspector. Changed the compact inspector max-height to `calc(100vh - 184px)` in `src/style.css`. Fresh DOM bounds after the change: inspector bottom 504, zoom top 512, an 8px gap. Inspector remains scrollable. Restored the browser viewport override after checking.

The tab remains open on the diagram with an unsaved source-applied document; this is disposable review state, not a saved user file.

## Screenshot setup audit

Re-read the current [TA repository-memory guide](https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/repositories/agent-project-memory.md). It requires fresh actual rendered screenshots saved with creation-time names in `logs/visuals/` and linked from sessions; it does not prescribe an automatic capture runner. Its generic per-visual-prompt cadence is superseded here by the user's substantial-run/meaningful-checkpoint cadence (D12).

`AGENTS.md` and `logs/README.md` already instruct agents to capture evidence. `package.json` and `scripts/` contain no screenshot command or automatic browser runner; npm checks do not take screenshots. This review captured and saved images through the supported Codex browser API. No timer, CI, or standalone capture automation was added or claimed.

## Fresh evidence

- [Rectangle and contextual inspector](../visuals/261029-1502_rectangle-inspector.png).
- [Page overview with rendered thumbnails](../visuals/261029-1502_page-overview.png).
- [Cubic path after adding an anchor](../visuals/261029-1503_path-editor.png).
- [Compact overlap before fix](../visuals/261029-1503_compact-overlap-before.png).
- [Compact inspector after fix](../visuals/261029-1504_compact-inspector-fixed.png).
- [Diagram after path undo, desktop viewport restored](../visuals/261029-1504_diagram-review.png).

## Verification and limits

`npm run check` passed before and after the CSS fix: 70 tests across 16 files; TypeScript and portable/PWA build; generated-build checks for separation, no source maps, manifest/icons, and simulated offline caching. No extra implementation-mirroring CSS test was added; actual browser bounds and before/after screenshots verify this layout change.

Browser console reported a reproducible startup `MutationObserver.observe` Node type error. CDP exception stacks have blank script URLs and end in `node:electron/js2c/sandbox_bundle`; GP5 source has no MutationObserver use. Attribution remains unresolved; this is not evidence of an artwork failure or a clean console. Observed editor workflows continued successfully. Diagnostic tabs were closed.

This review does not close the complete Everyday Design acceptance plan. Still pending: light/dark comparison, layout/image/text/imported SVG workflows, comprehensive align/distribute/frame actions, save/reopen/conflicts/recovery, actual SVG/PNG/PDF file inspection, pressure hardware, medium-load traces, external-editor round trips, and installed/offline/update PWA behavior. No performance measurements, native file acceptance, or release readiness are claimed.

Next: continue those workflows on the local dev branch, investigate any reproducible application issues, and retain representative evidence. Merge/release gates remain open.
