# Pen and Flow implementation and release handoff

Created: 29 October 2026 22:09, Europe/London. Development and initial browser evidence began at approximately 15:16; the user later requested wrapping up and pushing the completed work to save tokens.

## Delivered

`pen.ts` owns disposable construction state and native path generation: click corners, drag cubic handles, 15-degree constraints, Alt-broken tangents, close target/preview, construction undo/redo, finish/cancel, and continuation from either end of supported single open paths. Start extension preserves original source direction; cancellation restores the original SVG. IDs, source transforms and references remain intact. Arc, closed, multi-subpath and animated resume restrictions are explicit; existing node editing remains available where supported. Node handles preserve existing smooth tangents unless Alt breaks them.

Freehand retains coalesced pointer samples across events, paints once per animation frame, keeps the actual pen-up point and avoids zero-pressure release collapse. Preview/release share the same simplification/smoothing pipeline. Quick colour/width/opacity presets and directly accessible smoothing/pressure controls use existing disposable SVG settings. `?profile=1` enables bounded local Performance timeline measurements; profiling is off normally and sends no telemetry.

Browser acceptance exposed and fixed: browser DOMPoint accessors lost through object spread; text blur rebuilding the inspector before a following click; image-fit changes lost when finishing a crop; HSL strokes missing in PDF; embedded SVG images without viewBox exporting at intrinsic rather than placed size; and a PDF crop clipping following text. PDF fixes affect disposable output copies only. Crops are converted to native group/clipPath on that copy; styled/referenced crop cases that cannot be safely converted explicitly refuse PDF rather than silently changing artwork. Contextual/unsupported PDF colour expressions also refuse with an SVG alternative. No private renderer or raster fallback was introduced.

## Evidence and coverage

- `npm run check`: final **86 tests across 17 files**, TypeScript/build and generated-build checks pass. `git diff --check` passes. Regression tests cover native construction/history, resume/reference/cancel, browser point accessors, retained samples, crop transactions and output preparation.
- Codex browser: mixed corner/cubic drawing, construction undo/redo, finish, close and exact resume cancellation; native path data inspected. Drew freehand, exported actual SVG/PNG/PDF downloads and reopened the SVG. PNG 2400×1600 inspected; PDF independently rendered and inspected with PyMuPDF/Poppler.
- Three-frame layout: edited text, confirmed the first wrap click after commit, resized a wrapped viewport by the grid keyboard step (366→346 units; two native line tspans), changed image to Cover and finished the crop, moved an export region 20 units while comparing unchanged artwork XML, undid and reordered frames. Added pen/freehand marks. Multipage PDF dimensions 360×525pt, order Page 2 / Page 1 / Page 3, with text extraction and rendered pages inspected. Final crop-isolation PDF shows body text that earlier output had hidden.
- Foreground **production** build, Chrome 156 in Codex, Windows, i9-11900H, approximately 34.1GB physical RAM, viewport 1280×720. Existing deterministic fixture: 1,000 rectangles, 20 frames, 20 embedded 64×64 SVG images. Three pans and three short freehand drags each yielded 27 pointer-frame samples: pan p95 4.5ms / max 5.2ms; freehand p95 4.2ms / max 4.4ms; no browser long-task entries in these windows. Pan had zero serialization; freehand had three completion serializations and six inspector calls at down/up. Initial hidden-tab measurements were discarded because background rAF throttling made presentation timing invalid. These small samples are app-work timing, not sustained FPS/input-to-paint acceptance or a before/after speedup claim.
- Raw exports, PDF page renders and timings are disposable under `test-artifacts/261029-1528_pen-and-flow/`; the timestamps inside preserve their actual creation times. Some initial failed output is retained there for diagnosis. They are not public runtime files.

## Curated visuals

- [Pen and freehand study](../visuals/261029-1528_pen-and-freehand.png): actual running editor after native drawing.
- [Final layout overview](../visuals/261029-2209_pen-flow-layout-overview.png): current three-frame layout, reordered pages, wrapped heading, crop and drawn marks. This is app evidence; the separately attributed Spetchpad screenshot remains a reference only.

## Limits and publishing

No new claim for native OS save/poll/conflicts, physical stylus, exhaustive zoom/transformed/imported round trips, complete long-session latency, full Chrome/Edge matrix or installed PWA update/offline acceptance. Recovery, preservation and file-failure scenarios have automated coverage; that does not substitute for all native-client checks. The host's unattributed startup MutationObserver exception remains separate from confirmed GP5 failures. General Pen and Flow acceptance targets remain documented; not every environment has been qualified.

The user authorized ending this exercise and publishing its completed implementation. Merge this tested cycle into `main-local`, run the guarded `prepare:release`, inspect all six `main` paths, and push only `origin main`. Preserve local portable HTML. Record the actual merge/publishing revisions and live-verification result below once completed. No source push, tags, --all or --mirror is authorized.

### Completed publication

Implementation checkpoint `86808a5`; local merge `dfc9c19`. `npm run prepare:release` repeated all 86 passing tests and the successful build from clean `main-local`, producing independent runtime `main` commit `6c8a5c7bfe935308b449aab375b2ec2f57859fa9`. Inspected exactly `.nojekyll`, `index.html`, `sw.js`, `manifest.webmanifest`, `icons/icon-192.png`, `icons/icon-512.png`. Portable `dist/graphic-pad.html` remains local. Executed only `git push origin main`; push succeeded.

[Pages workflow](https://github.com/teodor-andonov/261028_gaphic-pad/actions/runs/40963840919) completed successfully for that exact head. The first HTTP fetch was still stale; after deployment, cache-busted requests for the HTML, worker, manifest and both icons all matched the local build SHA-256 hashes. Download checks are under ignored test-artifacts; no source/log files were published. [Live app](https://teodor-andonov.github.io/261028_gaphic-pad/). Installed clients may retain a waiting service worker; no forced reload was added. The exercise is wrapped with the qualification limits above intact.
