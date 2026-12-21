# Graphic Pad 05

A canvas-first SVG editor for designers and architects. Ordinary SVG XML is the document, with floating tools, selection properties, and named export regions. Chrome is neutral gray with one configurable highlight color. Compact Lucide icon bars expose controls directly, wrapping the top bar at smaller widths.

## Local Everyday Design candidate

The development build adds visible document/save state, local recovery (including unfinished text drafts), safer document switching, indexed snapping, grouped keyboard nudges, complete alignment/distribution, frame presets, typography controls, native wrapped text, contextual line/Bézier node editing, line/arrow endpoint handles, native gradient editing, and export preflights/PNG scaling. See [implementation and acceptance notes](logs/sessions/261028-2259_everyday-design-build.md).

This candidate is on `dev/everyday-foundation`. The public PWA still serves the earlier runtime release. Current browser screenshots, performance traces, native file-picker/download checks, and real installed-client acceptance remain open because local browser access is disabled. Automated checks are not a substitute for those gates.

## Run

Project memory starts at [logs/status.md](logs/status.md), [logs/roadmap.md](logs/roadmap.md), and [logs/decisions.md](logs/decisions.md). The existing first-build documents remain historical/detail references. V01 scope is not yet agreed.

Use Node.js 22 or newer. Run `npm install`, then `npm run dev`. Run `npm run build` to create `dist/graphic-pad.html`, a single portable HTML file. Open it in a modern browser. No account or backend is required. Direct file saving depends on browser support; downloads are the fallback. `npm test` runs the automated checks.

`npm run check` runs tests, TypeScript/build, and the generated portable/PWA artifact verifier. `node scripts/generate-acceptance.mjs` regenerates the deterministic SVG acceptance fixtures. The build verifier simulates SW caching; it does not verify real-browser installation or offline behavior.

Recovery copies are local to the browser and separate from explicit SVG file saving. Use the top-bar recovery button to restore a copy as a new unsaved document or discard it. Storage can fill or be cleared; the save-state indicator reports recovery failure. Save files and keep local source backups normally. Recovery does not silently overwrite the connected SVG.

## Publishing and development

Public runtime files only: https://github.com/teodor-andonov/261028_gaphic-pad

Installed web app: https://teodor-andonov.github.io/261028_gaphic-pad/

The repository name intentionally follows the requested spelling `261028_gaphic-pad`.

Develop on a feature branch:

```sh
git switch main-local
git switch -c dev/my-feature
npm run dev
```

After reviewing changes and exercising affected editor behavior in the browser:

```sh
npm test
npm run build
git add <changed-files>
git commit -m "Describe the change"
git switch main-local
git merge --no-ff dev/my-feature -m "Merge tested development cycle"
```

The local repository is the source of truth. `main-local` contains source, documentation, and development history; all development branches stay local. Keep a separate local backup of this folder: the public repository cannot restore the source project.

When ready to publish, stay on a clean, committed `main-local` and run:

```sh
npm run prepare:release
git ls-tree -r --name-only main
git push origin main
```

Preparation runs tests and builds, then updates the separate local `main` branch using only `index.html`, `manifest.webmanifest`, `sw.js`, two PNG icons, and `.nojekyll`. It does not upload anything or change your working branch. Publishing history has no source ancestors. A local pre-push guard rejects source branches, tags, and unexpected files anywhere in the publishing history. Plain `git push` is disabled; explicitly name `origin main`.

GitHub Pages serves the root of `main`, with no custom build workflow on GitHub. Only the explicit push publishes. Never merge `main-local` into `main`, use `git push --all` / `--mirror`, or push source branches/tags. Do not check out `main` for development: it deliberately contains no source or npm tooling. Compiled JavaScript remains readable in the public HTML because browsers need it to run the app; source maps are not published.

`npm run build` produces the hosted PWA at `dist/index.html` and the portable, self-contained download at `dist/graphic-pad.html`. Relative URLs support the GitHub Pages repository path. Preview the production build with `npx vite preview --host 127.0.0.1`.

Open the live URL in a supporting browser and choose Install app (or Add to Home Screen). After the first successful online visit, the app shell is cached for offline use. Linked external images/fonts still require their own network access; embedded artwork works offline. Saving artwork remains explicit. Installing the app does not back up drawings or upload them to GitHub.

New releases download in the background and activate after all existing app tabs/windows close; no forced reload interrupts drawing. Reopen the app to use the update. The portable HTML does not register a service worker.

## First working build

- Pan/zoom, selection and group navigation, move/resize/rotate, undo/redo, alignment, grouping, ordering, grid and snapping.
- Rectangles, ellipses, lines, native marker arrows, freehand paths, straight-segment pen, images, and native text/tspan editing.
- Raw SVG source editing for advanced geometry. Select a supported path and choose Edit path nodes (or double-click it): edit anchors/handles, add/delete nodes, smooth/corner, line/curve, and open/close subpaths. Arc and animated paths remain source-editing cases.
- Frames stored as standard `<view>` elements: independent regions, with names, a separate page overview, ordering, and SVG/PNG/vector PDF output.
- Open/save/save-as, external-file checks, and conflict protection. Saving is explicit, not automatic.
- Separate grid/object snapping, whole-unit geometry controls, persistent drawing tools by default, adjustable native cubic freehand smoothing, and Alt-drag to copy. Geometry input arrows/wheel and keyboard nudges step by grid spacing; Shift-nudge uses ten grid steps. Bounds exclude strokes and markers. Axis-aligned native rectangles/ellipses/images resize through geometry attributes without stretching their strokes.
- Compact Fill/Stroke rows with enable/remove controls, a palette, and one active color editor. HSL is the default; Document settings also offers Hex and RGB. It includes palette spacing, grid, font, and interaction defaults, with individual promotion to local app defaults. Root viewport and physical size are preserved in source; frame geometry defines page regions.
- Drawing-tool properties appear immediately. Each tool remembers its own paints, weight, opacity, typography, and fitting in file settings. The property picker copies compatible appearance from another object without changing geometry.
- Click an active shape, line, drawing or image tool again to reveal its variants. Rectangle/ellipse, line/arrow, and pen/freehand share remembered toolbar buttons. The complete current order is listed below.
- Freehand pressure uses stylus samples or mouse-speed simulation and emits ordinary filled SVG outlines. These remain editable paths; later changes to stroke weight do not reconstruct the original sampled brush. Rectangle corner radius uses native rx/ry.
- Image placeholders are ordinary embedded SVG images. Drop an image into a viewport or use Replace image; dimensions and Contain/Cover/Stretch are retained. Resizing edits the image viewport rather than stretching its transform.
- Text can be clipped inside a standard nested SVG viewport. Optional wrapping uses native paragraphs/line tspans, with weight/style, alignment, tracking, and line spacing. Resizing wrapped frames reflows on commit without stretching fonts. Styled, linked, mixed-content, and specialized transformed text is preserved and may require source editing.

Frames do not contain artwork: moving a frame changes its export region only. SVG has no universal artboard model, so another editor may preserve these views without presenting them as artboards.

Artwork is mounted in a script-disabled iframe. Editable saves preserve source nodes, including scripts, styles, definitions, and namespaces; static exports remove scripts and event handlers. Editor handles, grid, and selection decorations are never saved into artwork. Serialization can normalize XML formatting.

## Current limits

This is a development candidate, not complete SVG editing coverage. Arc parameters, complex styled text, transformed/inherited gradients, filters, masks, symbols, and animation may require source editing. Basic native linear/radial gradients have visual controls; edits make independent paint for the selected object. Clipboard copying remains within the application and carries native defs and cross-object references. Cross-document CSS inheritance and nested-context clipboard appearance still need browser acceptance. Geometry fields exclude stroke/filter extents. Whole-board export offers explicit padding; frame exports crop to the exact region.

PDF conversion keeps supported artwork vector. It reports unsupported effects and linked resources instead of silently rasterizing. Standard PDF fonts are mapped; exact custom-font embedding is not implemented. SVG output remains the fidelity-first exchange format. Photoshop, Illustrator, and CAD application round trips have not yet been tested.

File preferences are stored in a standard SVG metadata element containing namespaced GP5 settings (`urn:graphic-pad:settings:1`). This is an explicitly authorized, disposable convention: other editors can discard it without altering artwork. Missing or malformed settings fall back to local app defaults. Geometry, image fitting, clipping, path smoothing, and page regions use native SVG.

See [BRIEF.md](BRIEF.md), [LESSONS.md](LESSONS.md), [PLAN.md](PLAN.md), and [VERIFICATION.md](VERIFICATION.md). Discuss nonnative geometry or rendering semantics before adopting them; minor settings metadata is already authorized.

UI references: [Figma property panels](https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar), [Figma strokes](https://help.figma.com/hc/en-us/articles/360049283914-Apply-and-adjust-stroke-properties), [tldraw contextual styles](https://tldraw.dev/examples/contextual-style-panel), and [Janvas settings](https://www.janvas.com/draw-edit-svg/en/settings-panel.html). Icons use [Lucide](https://lucide.dev/guide/lucide); notices are in LUCIDE_LICENSE.txt and the portable build.


## Focused UI revision

Toolbar order: Select, Hand, Pen/Freehand, Eraser, Text, Shape, Image, Line/Arrow, Match properties, Frame. Click an active grouped tool again to open/close its variants. Image insertion is in the Image popover. Match keeps selected targets, copies applicable appearance from a clicked source, and returns to Select. E erases whole objects with one undo per sweep; groups and image frames stay atomic within the current editing scope.

Fill and Stroke have independent native paint opacity, plus overall object opacity. Their swatches open the shared HSL/RGB/Hex color popover. Missing paint, mixed paint, gradients and patterns are explicitly indicated; untouched complex paints remain preserved.

Frames are always text-only. The grid icon beside Frames opens a separate page overview with a thumbnail size slider; click a page to navigate. Previews are cached by document revision and frame bounds and generated only when visible in the overview. Properties and Frames visibility use browser-local UI preferences. Tab hides all editor chrome and decorations; Tab or Escape restores it. Canvas editing continues.

Double-click a supported image to move or proportionally scale its content inside a fixed crop. Enter or clicking outside commits one history entry; Escape cancels. A native nested SVG clips the inner image. The original object ID lives on that viewport, preserving references; no private geometry metadata is needed. Contain/Cover/Stretch reset the crop, and Custom indicates freely positioned content. Replacing an image preserves its frame and content placement. Images with specialized effects, styles, animation or nonnumeric dimensions are preserved and require source editing rather than automatic conversion. Crop edit mode uses a temporary native wrapper; cancellation or leaving without a gesture restores the untouched original.

Visual references and applied lessons: [references/ui/README.md](references/ui/README.md).

The full comment audit is in [COMMENT_AUDIT.md](COMMENT_AUDIT.md). SVG drops onto an image frame replace its image; SVG drops elsewhere open a document. Matching a standard image fitting mode also works on cropped image frames; custom crop geometry is not copied by the appearance matcher.


Choose **Document settings → Theme → Light / Dark** to change editor chrome and the canvas backdrop. Artwork, image pixels and export colors stay unchanged. Theme is saved with the SVG as disposable settings metadata; the arrow beside Theme promotes it to the browser default for new files. Existing files with an explicit theme keep their own choice.
