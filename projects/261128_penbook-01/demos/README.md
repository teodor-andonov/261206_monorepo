# Penbook 01 — editable demonstration files

All files were generated in Chromium through the same registered Engine, content modules and format adapters used by the editor. The illustrated courtyard study, drawings and raster massing studies are synthetic original media, not external project information. Files are ordinary disposable Penbook schema-1 documents. Open a copy from **Demo documents…** in the app or download a file and use Open. HTML also opens directly offline in an ordinary browser. Use Save As to create your own editable file; do not edit the shipped source copy in place.

| Demo | Exercises |
|---|---|
| [01 Text note](01-text-note.html) · [JSON](01-text-note.json) | Text and image in vertical flow; switch to composition, reorder, resize, edit Markdown, save/reopen. |
| [02 Moodboard](02-moodboard.html) | Unbounded freeform, negative coordinates, pan/zoom, overlapping text and image, stacking, layout conversion and retained placements. |
| [03 Architectural sheet](03-architectural-sheet.html) | Fixed grid, spans, original raster, native SVG plan/section, transparent annotation across the entire grid. Select the covered plan in Hierarchy; change annotation draw order separately. |
| [04 Paged notebook](04-paged-notebook.html) · [JSON](04-paged-notebook.json) | Two fixed pages, paged content mode; select an editable text block, Add page from active template, save and reopen. Added pages remain independent. |
| [05 Mixed composition](05-mixed-composition.html) · [JSON](05-mixed-composition.json) | Horizontal and vertical flow, nested grid and unbounded/auto freeform; move a nested note to the narrative column, duplicate a shared image, switch view, undo and redo. |

To regenerate using the exact same engine, run the local static server from the prototype folder (`npm run serve:tests`), then in another development terminal with Node 22 and Chromium installed:

```sh
node tests/generate-demos.mjs "$(command -v google-chrome)" http://127.0.0.1:8080/ demos
```

Use the appropriate Chromium executable path on your machine. Generation is a development-time convenience only; neither the editor nor the saved HTML requires Node or a server. Canvas PNG bytes and generated measured styles can vary by browser version; the committed files are the canonical demonstration instances. Do not require byte-identical regeneration on another browser.

**Agent source editing:** see [Stage 05 format contract](../docs/PENBOOK_STAGE_05_FORMATS.md). Modify the inert document-source JSON, preserve document-resources, reopen in Penbook and save to refresh standalone markup.
