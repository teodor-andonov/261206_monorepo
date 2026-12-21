# Penbook Prototype 02 review

The 0.2.0 milestone adds direct authoring to the standalone editor. The built-in note, board, grid sheet, and paged notebook are presets for the same composition model. The five authoring examples are joined by the original workshop and mixed-composition examples and the 240-block regression fixture.

## Implementation decisions

- The shell uses locally bundled Lucide icons (ISC), grayscale light and dark themes, independently resizable panels, and a distraction-free view. The command registry bases availability on editor state. Document styling comes from the shared presentation stylesheet.
- Freeform placement supports rotation, edge and corner resizing, snapping, sibling selection, grouping, and layer-independent reading order. Hold Shift during a move for unsnapped placement. Alt-drag or the Pan control navigates the canvas. Cross-layout moves follow the destination layout and report the placement change.
- Markdown remains the text source. Inline image syntax and reference-link definitions open with Source available, while basic GFM-style tables and task items are visually editable. SVG is the authored vector source. Safe geometry outside the supported visual set remains available for Source editing. SVG import reports omissions from the safe subset.
- Autosave defaults to off. A writable file handle, a matching file fingerprint, and a closed write stream are required to mark a revision saved. The fingerprint check and the write are separate browser operations, so another application could still write in that interval. The app retains dirty edits on a save failure. IndexedDB stores the last folder handle. HTML remains the default portable format, and a download is reported as a download.
- The file identifier is still `format: "penbook", version: 1`. Freeform placement accepts optional `placement.free.rotation` in degrees. Images accept optional `data.crop` with `x` and `y` from 0 to 100 and `zoom` from 1 to 4. Missing values use the original placement and image display behavior. Page templates are cloned with fresh block IDs. Known clipboard content can be transferred with resource remapping. Unknown module payloads are preserved in their files.

## Verification

- `npm ci`, `npm test` (9 checks), and `npm run build` passed on Windows with Node 26.13.0. Chromium 158 ran `stage1`, `composition`, `workspace`, `redesign`, `authoring`, `autosave`, `offline`, and `timings`. The hosted smoke script also passed on the local production preview.
- The authoring walkthrough created, saved, and reopened a research note, moodboard, vector thinking board, architectural sheet, and paged portfolio. It exercised Chromium Japanese IME composition, image-only paste, crop, flow reorder, rotation and resize at zoom, gesture cancellation, group movement, grid spans, vector undo, and page-template identity. Automation took about 0.4–1.3 seconds per recorded authoring sequence, excluding reopen and human decisions. The five-minute usability target still needs a person to try the tasks.
- The offline suite reopened all seven editable examples and exercised Chromium's origin-private file handles. The file suite covered edits during writes, switching, conflicts, denied permission, failed writes, retry, collisions, and remembering and forgetting a folder. Standalone exported HTML was opened via `file://`. Light 1440×900 and dark 1180×760 screenshots were inspected.
- On the same 803-byte note and 69,768-byte stress fixture used in Prototype 01, the new run measured 9.4 ms and 12.2 ms for render and layout. The historical single observations were 22.5 ms and 29.5 ms. These were separate Chromium runs. The four-image, 5.14 MB standalone sheet measured 42.0 ms to parse, 21.9 ms to initialize history, 4.1 ms to commit a title change using previously validated resources, 69.5 ms to render, lay out and decode its images, and 30.6 ms to encode.

## Manual acceptance

- Create a note, board, and sheet with the keyboard and mouse. Check panel layout, find a tool from the palette with its panel hidden, and try the five-minute walkthrough.
- Test Windows picker cancellation, ordinary local folder access and re-grant after revocation, and a conflict caused by a second application editing the same file.
- Install Penbook, close the browser, go offline, then launch the installed app and reopen a local file. Try physical pen and touch on a drawing and on the canvas.

## GitHub Pages

The 0.2.0 release commit `9a7afdc4f2cc52cb0c6beb868db18a19dc68221b` completed the existing Pages workflow. A fresh Chromium session showed the release commit in the status bar, loaded the manifest and both launcher icons, and confirmed the installed start URL and service-worker scope under `/261129_penbook/`. With network access disabled, the hosted app reloaded and opened the five creative examples from its cache. [Deployment run](https://github.com/teodor-andonov/261129_penbook/actions/runs/46263441636) · [Live app](https://teodor-andonov.github.io/261129_penbook/)

## Reproduce

Run the dev server for `stage1`, `composition`, `workspace`, `redesign`, and `timings`. Use production preview for `authoring`, `autosave`, `offline`, and `hosted`. Use a fresh Chrome session for each browser script. The hosted check accepts `?expect=<short-commit>` on the Pages URL and checks the displayed commit, service-worker scope, manifest, launcher icons, offline reload, and five cached editable examples.

```powershell
New-Item -ItemType Directory -Force output/playwright | Out-Null
npx --yes --package @playwright/cli playwright-cli -s=penbook-authoring open http://127.0.0.1:4173/ --browser chrome
npx --yes --package @playwright/cli playwright-cli -s=penbook-authoring run-code --filename tests/authoring.browser.js
npx --yes --package @playwright/cli playwright-cli -s=penbook-authoring close
```
