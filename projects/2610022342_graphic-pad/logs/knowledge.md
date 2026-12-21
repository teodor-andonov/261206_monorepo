# Knowledge and implementation baseline

Consolidated 28 October 2026. This is an inspected baseline, not a new full acceptance run.
The Everyday Design candidate is now implemented locally; [current evidence and limits](sessions/261028-2259_everyday-design-build.md) supersede the first-build capability descriptions where noted below. Browser acceptance is still open.

## Architecture and document contract

Vite/TypeScript, direct SVG DOM editing. `document.ts` owns parsing, preservation, named views, and history; `geometry.ts` owns transforms; `main.ts` owns interactions/UI; `files.ts` guards disk writes; `export.ts` handles output; preferences/styles/images/pressure have separate modules. Editor decorations live outside saved artwork. Artwork is mounted in a script-disabled iframe. Editable serialization preserves active source; static exports remove scripts/events. XML formatting can normalize; preservation is semantic, not byte-identical.

History uses SVG snapshots with an 80-entry undo bound. This is not autosave recovery. Embedded images are portable; external or relative resources and fonts can still fail without their original context. Summarize large images/paths during agent inspection rather than dumping embedded bytes into context.

## Capabilities and limits

| Area | Implemented baseline | Coverage/limits |
| --- | --- | --- |
| Board editing | Pan/zoom, selection, grouping/navigation, transforms, duplication, stacking, alignment, snapping, undo/redo | Historical browser checks; broad rotated/nested-document acceptance remains open |
| Drawing | Shapes, lines, marker arrows, straight-segment pen, smoothed/pressure freehand outlines | Native SVG; physical stylus untested; no persistent smart binding claim |
| Node editing | Contextual lines/Bézier anchors/handles and native operations in local candidate | Arcs/animations remain source cases; browser acceptance pending |
| Text | Native text/tspan, typography controls, explicit lines, opt-in native wrapping in local candidate | Complex/mixed/linked/path text preserved; simple editor refuses destructive replacement |
| Images | Embed, placeholders, fitting, replace, native move/scale crop | Unsupported effects/CSS/animation preserved; OS dragging and some rotated cases remain manual |
| Frames | Named views, ordering, navigation, SVG/PNG/vector PDF page outputs, separate overview | Frames are regions, not containers or guaranteed cross-app artboards |
| Paint/theme | Independent opacity, HSL/RGB/Hex, defaults, light/dark chrome; basic native gradient edits in candidate | Transformed/inherited gradients remain source cases; visual acceptance pending |
| Files | Save/open/conflicts plus visible identity and local recovery, including unfinished text drafts | Recovery quota limits are surfaced; native picker/polling acceptance remains open |
| Export | SVG, scaled PNG, vector PDF for supported artwork | PDF rejects certain effects/external resources; exact custom font embedding absent; PNG completion not fully accepted |
| PWA | Manifest, PNG icons, scoped versioned shell cache, waiting updates | Real installed-client update/offline browser checks remain open |
| Portable build | Self-contained `dist/graphic-pad.html` alongside hosted `dist/index.html` | Portable file has no SW registration; direct file-origin acceptance remains open |

## Release mechanics

From clean committed `main-local`, `npm run prepare:release` runs tests/build then writes an independent runtime-only Git tree. It does not upload. Allowed files: `.nojekyll`, `index.html`, `manifest.webmanifest`, `sw.js`, `icons/icon-192.png`, `icons/icon-512.png`. The local pre-push hook checks branch names and all reachable publishing history. Plain push is disabled by local config. Publish only on an explicit release request.

The public repo cannot restore local source. A separate local backup remains necessary; no backup process was created in this session. The SW caches its own shell version and waits for existing clients to close before activation. External resources are not guaranteed offline.

## Open questions for V01 planning

1. The user selected boards/layouts, sketching/diagrams, and general SVG editing for the next update. Which concrete representative documents prove V01 acceptance remains to be finalized.
2. Which SVG editing features must have visual controls versus source preservation/editing?
3. Desktop mouse/keyboard is confirmed for the next update. Exact browser coverage, document-size targets, and performance acceptance remain proposed in the [update plan](next-update.md).
4. What save/recovery guarantees and external-file behaviors are needed?
5. What PNG/PDF font, dimension, crop, resource, and compatibility guarantees are required?
6. Contextual nodes, basic gradients, and simple native wrapping are included in the approved local update. Their browser acceptance and later connector/boolean/mask/symbol scope remain open.
7. How should V01 relate to package version `0.1.0`, and what is its acceptance/release procedure?

Direction and implementation start were approved by the user; current code/evidence and remaining gates are in [roadmap](roadmap.md) and D11 in [decisions](decisions.md).
