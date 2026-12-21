# Everyday Design local candidate and acceptance handoff

Created: 28 October 2026 22:59, Europe/London. Implementation began at approximately 22:28 following user approval. This is a local development candidate, not a completed V01 release.

## Authorization and Git state

The user approved the broad plan with “ok sounds good / let's roll”, including the recommended contextual path editor. The planning branch was merged into `main-local`; implementation is retained on `dev/everyday-foundation`. Checkpoints include `6959405` (recovery/file lifecycle/canvas foundation) and `9908480` (native editing/output controls), with subsequent integration fixes. No runtime release was prepared or pushed; public `main` stays `d4a5a02`.

## Delivered code

- Recovery store with per-document/tab identities, stale-write protection, storage-failure feedback, explicit restore/discard, and debounced SVG snapshots including uncommitted text drafts. Recovery never writes to disk automatically.
- Visible document identity/save state; normal Save/Discard/Cancel transitions; protection against slow file reads replacing a newer document or overwriting edits made during the read; disk polling paused during text/dialog/gesture work; active crop settled before saving.
- Cached committed serialization for rendering, per-gesture sorted snap targets and binary lookup, rAF-coalesced pointer movement, grouped keyboard nudges, thin-line screen-space hit tolerance, endpoint handles, keyboard selection/help, and cancellation on blur/pointer cancel.
- Complete selection/frame alignment and gap distribution; frame presets/orientation; typography/line spacing/tracking; opt-in native wrapped text expressed as nested line tspans in a viewport. Rich/mixed/link/path text is refused by destructive simple editors and remains preserved in source.
- Contextual path anchor/handle edits; exact cubic splitting; add/delete, smooth/corner, line/curve and per-subpath open/close. Unsupported arcs and animated paths remain intact/source-editable. Uniform freehand sample reduction uses 0.5 screen-pixel polyline tolerance; pressure samples retain their original outline workflow.
- Native linear/radial gradients with copy-on-write, stroke cap/join/dash controls, defs-aware in-app clipboard and shared ID remapping.
- SVG/PNG/PDF preflights, PNG scale, explicit board bounds/padding versus viewport/frame exports, custom PDF font-substitution disclosure, and accurate “download requested” messages.
- Four deterministic fixtures in `examples/acceptance/`: layout, diagram, rich imported SVG, and medium load (1,000 rectangles, 20 named views, 20 embedded 64×64 SVG images; 296 URI bytes per image). This is not a measured real-photo benchmark.

Owning modules added: `recovery.ts`, `snapping.ts`, `layout.ts`, `text.ts`, `paths.ts`, `paints.ts`, `freehand.ts`, `clipboard.ts`; integration remains in `main.ts`, with changes to history, output, and CSS. No scene-format replacement or TA design-system adoption.

## Regressions found and checked

| Finding | Current treatment |
| --- | --- |
| Disk polling could reload during uncommitted inline text | Poll guard and lifecycle regression test |
| Slow asynchronous open could replace a newer document | Request/epoch guard and a delayed-read regression test |
| Crop changes were not explicitly settled before direct save | Save settles crop/text/pen, with saved-crop regression test |
| Rendering serialized the SVG just to show save state | Cache committed source; actual inspector/render test asserts no serialization during render |
| Snap targets rebuilt/sorted for every sample | Per-gesture index and nearest-target tests; browser timing still unmeasured |
| Collinear cubic normalization removed editable handles | Transformer preserves cubic commands; exact splitting/handle tests |
| Old clipboard cloned siblings separately and omitted root definitions | One native SVG selection snapshot, shared remapping, defs/reference regression |
| Empty/unsupported export inputs could fail late | Early scale/resource/dimension checks and font disclosure |

Initial added-test failures included Node 25's nonbrowser localStorage global and the curve-normalization case. Tests now use an explicit Storage-compatible fixture and curve preservation is fixed. TypeScript failures in the new path/paint helpers were corrected before build acceptance.

## Verification actually completed

- Latest suite: **70 tests pass across 16 files**. TypeScript checking and production build pass.
- Tests cover document preservation, history, file conflicts/failure, lifecycle races/recovery, actual inspector DOM controls, text wrapping/refusal, gradients/reference isolation, native path operations/undo, frames, clipboard IDs/defs, snapping, sample simplification, and export preflights.
- `npm run verify:build`: validates generated hosted/portable separation, no source maps, manifest identity/scope and icon sizes, simulated offline shell at repository subpath, cache isolation/cleanup, and no forced SW activation.
- Final `npm run check` completed all tests, TypeScript/build, and generated-build checks successfully. Production dependency audit (`npm audit --omit=dev`) reports zero vulnerabilities.
- Preview responds HTTP 200 at http://127.0.0.1:4174/. This confirms serving, not successful rendering or editor gestures.
- `git diff --check` and local documentation-link checks are part of the handoff checks.

## Visual/browser gate: not done

`cua.getState()` returned no available browsers and “Local browser use is disabled in Work settings”. A request to enable browser access was sent while implementation continued. **No fresh screenshot, live gesture test, Chrome/Edge measurement, native picker/download result, inspected new PNG/PDF, or real installed-client update result is claimed.** Existing historical screenshots are not reused as proof of this candidate.

The DOM lifecycle tests mock the visual overlay/geometry layer; they exercise integration and state but do not establish browser rendering. Medium-fixture presence and indexed algorithms do not establish the plan's frame-time/input-latency targets. These gates keep M0–M6 open; the candidate has not been merged into `main-local` or published.

## Browser acceptance sequence

1. Open the local preview; check light/dark and 1280×720 / 800×600. Verify toolbar, scrolling inspector, focus, shortcuts and save state. Save a current rendered screenshot under `logs/visuals/` with its actual creation time.
2. Open `examples/acceptance/layout.svg`: align/distribute; crop/replace images; edit simple text; wrap and resize; change typography; create/reorder/duplicate/preset frames. Save/reopen and compare artwork. Frame changes must not move content.
3. Open `diagram.svg`: test mouse freehand, line/arrow endpoints and snapping; double-click the cubic for node mode; split/move/delete/smooth/corner/close and undo/cancel. Test group/scoped and rotated objects.
4. Open `imported.svg`: change unrelated geometry/paint; preserve defs/style/clips/use/nesting/comment; try the gradient's independent edit. Confirm unsupported rich text/arcs preserve source rather than being flattened.
5. Type an unfinished paragraph, interrupt/reopen, restore separately, and test discard. Cancel file pickers; simulate a failed save and external edits. Test recovery quota behavior separately from successful explicit save.
6. Export viewport/frame/whole-board SVG and PNG at chosen scales; inspect bounds, transparency, resource handling, and actual files. Export multipage vector PDF and inspect dimensions/order/fonts. Check the portable HTML separately.
7. Record real browser versions/hardware and medium-fixture traces. Confirm no unnecessary inspector/source/thumbnail work during drag; measure p95 and long tasks against the plan. Address misses rather than marking them passed.
8. After local acceptance and an explicit release request, prepare/push runtime `main`, verify live URLs, and exercise installed/offline/waiting-update behavior without interrupting an open drawing.

## Known limits and next action

Recovery uses browser Storage and can exceed quota on image-heavy documents; failure is surfaced and explicit save remains available. Cross-document inherited CSS/nested-context clipboard appearance still needs acceptance; the new tests establish defs and sibling-reference integrity only. Wrapped text is a supported native structure, not a general rich-text engine. Node mode does not edit arcs or animations. Advanced typography/custom-font embedding, booleans, visual mask/filter/symbol authoring, smart bindings, CAD features, and a hierarchical Layers panel remain outside this update.

Next: obtain browser access and complete the sequence above, fix observed issues on the dev branch, then merge an accepted cycle into `main-local`. Keep release preparation/publication separate. No screenshot or browser-performance evidence should be invented to close the gates.
