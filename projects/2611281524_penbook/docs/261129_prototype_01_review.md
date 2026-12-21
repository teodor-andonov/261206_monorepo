# Penbook Prototype 01 review

29 November 2026

The local app now supports the staged note, sheet, board, notebook, and mixed-composition workflows. Use the five demos under **Files** to review the editing experience. The test results below cover the browser flows and model behavior. The checklist leaves the native Windows file dialogs, installed launch, and judgments about editing feel for you.

## Start the review

Run these commands from the project folder and open the localhost address printed by Vite. Use this same address for your offline authoring check.

```powershell
npm ci
npm run build
npm run preview
```

Use desktop Chrome or Edge. From **Files**, pick a demo. Use **Save as…** for a disposable copy before trying changes you want to reopen. **Files → Import…** and **Download…** work without granting access to a file or folder. A requested download leaves the current document's dirty indicator in place because Penbook cannot confirm the write.

## Hands-on checks

1. **Stage 1 · Workshop follow-up.** Click at the end of the heading and type. Select a few words, use **Bold**, then change the heading to **Heading 2**. Undo and redo the formatting. Compare **Source** and **Preview**, save an HTML copy, open that copy directly in the browser, and reopen it with Penbook. See whether the caret, formatting tools, and view transitions feel natural. Use the preserved [plain-text JSON note](../public/demos/workshop-follow-up.json) if you want to start with the smallest file.
2. **Stage 2 · Architectural sheet.** In **Composition**, select **West approach** in **Hierarchy** even where the transparent annotation covers it. Select **Transparent annotation** and use **Send backward** a few times. Check the draw order on the sheet and the unchanged reading order in the hierarchy. In **Content**, choose one of the images and try **Choose image**. Save HTML and JSON copies, then reopen each. The unmodified demo uses the same image bytes for both pictures.
3. **Stage 3 · Moodboard and Mixed composition.** Drag a block and resize it by its green corner. Shift-click two siblings and duplicate or move them. Pan by dragging blank canvas, using the middle button, or holding Alt while dragging. Try changing zoom. Select the board root in **Hierarchy** and change **Layout** from freeform to grid to flow and back to freeform. Check that the original positions return. In **Mixed composition**, select a block in **Site row**, use **Destination container** and **Move into container**, then undo. Check how the clipped board and fixed grid read alongside the text.
4. **Stage 4 · Paged notebook.** Move between the two pages and click **Add page**. Type in the new page, save, reopen, and add another page. Confirm each copy can be edited independently. In **Presets**, change **Preferred view** or hide a panel, then use **Save to app** and **Save to document** separately. Reopen the file to confirm the documented settings. Note any friction when moving between blocks in Content mode or shifting into Composition to edit geometry.
5. **Stage 5 · Local files.** Use **Files → Choose folder…** with a disposable Windows folder. Try canceling once. Pick the folder, choose **Save a copy here**, reopen the copy from the list, edit it, and use **Save**. Check the result in File Explorer. If Chromium offers a permission prompt, exercise denial and check that you can still use **Import…** and **Download…**. Also confirm that canceling **Open** or **Save as…** leaves the current edits available.
6. **Stage 5 · Offline.** Open the production app online and wait for **Ready offline**. Use Chrome or Edge's installation control, close the app, disconnect the network, and launch it again. Open a demo or local copy and edit it. Separately open a saved sheet HTML directly in the browser with the network disconnected. Both copies of the image and the SVG annotation should be visible.
7. **Optional source and responsiveness checks.** For a source-only edit, make a copy of a saved HTML document. Change a Markdown string only in the JSON inside `script#document-source`, keeping the resource section and generated markup intact. The browser still shows the old presentation until you reopen and save the copy in Penbook. Import [the 240-block fixture](../public/demos/stress-240.json) to see how scrolling, selection, and Save as feel on your machine.

## Assumptions and choices to revisit

| Choice | Behavior in this prototype |
|---|---|
| Direct text editing | Content mode stays active as you click between blocks. Text editing happens in place. Image replacement and SVG source editing use contextual controls. Composition uses clicks and the hierarchy to select blocks. |
| Reading and stacking order | The hierarchy sets reading order. Grid and freeform overlap use a separate draw order. Converting to grid assigns cells row by row in reading order. Converting back to freeform restores stored positions. Newly inserted or reparented blocks get default placement in the target. Returning to grid through conversion generates fresh cells and spans. |
| Geometry and sizing | Width and height are independent. A number means fixed CSS pixels. The inspector also offers auto, fit, fill, and unbounded where the model can use them. The flow main axis uses intrinsic sizing for fill when the parent supplies no definite size. Freeform can include negative coordinates and calculates a finite frame for them. A fixed axis keeps its authored origin. Explicit clipping hides overflow. Placed width and height control the rectangle inside a freeform parent. |
| Direct manipulation | Freeform supports dragging and resizing, with numeric fields for precision. Grid spans and reparenting use inspector controls. Shift-selection applies among siblings. During a group drag the grabbed block tracks the pointer, then the group moves together on release. |
| Presets and pages | The active preset is temporary. Save to app stores configuration in browser settings. Save to document stores a snapshot that the next file save persists. Applying a preset keeps existing content and geometry. New pages use the document snapshot and receive independent IDs. In the app, Paged shows one fixed-size root child at a time. Standalone HTML shows the entire composition in reading order. |
| Images and SVG | Images keep original bytes. Identical imported bytes with the same MIME type share an ID. Saved files retain unused resources, including earlier replacements. The HTML viewer uses a small, fixed resolver to load shared images offline. SVG keeps its native source and displays an allowlisted subset of static SVG. Scripts, event handlers, external references, and unsupported elements or attributes are omitted from the generated presentation. |
| Files and offline | Directory access lasts for the session. The production service worker caches the app and demos. Files you edit remain ordinary local files. Folder save reports success after the browser completes the write. |
| Review copy | The original Workshop follow-up HTML and JSON stay available as Stage 1 material. The Files menu uses the [image-bearing workshop demo](../public/demos/workshop-note.html) for the full prototype review. |

The main questions for your review are whether content editing feels direct, whether the hierarchy gives you enough control over covered blocks and nested structure, and whether the save and reopen workflow is comfortable enough for daily use.

## Format and implementation

The current document is version 1 Penbook JSON. Its top-level fields are `format`, `version`, `id`, `title`, `preset`, `root`, and an optional `resources` map. Every node has a stable `id`. Containers have a registered `layout` and ordered `children`. Content blocks have a registered `type` and native `data`. Optional common fields cover names, sizing, draw order and appearance. Parent placement uses `placement.grid` for one-based cells and spans and `placement.free` for pixel coordinates and dimensions. A conversion can retain both placements. Preset trees store ordinary container and content nodes for independent creation.

JSON resource entries are keyed by resource ID with `mime` and Base64 `bytes`. HTML stores composition in `script#document-source` and resources in `script#document-resources` when present. The visible document is rebuilt from validated source when opened in Penbook. Document Source in the app omits resource bytes and retains them on Apply. If an image reference has no resource, it stays in the document and displays a placeholder. A text-only HTML save contains its inert source and generated markup and CSS.

Registrations are in [setup.js](../src/setup.js). A content module supplies `validate` and `present`, with optional creation, source, resource, property, editor, and tool hooks. The [test-only module](../tests/smoke-module.js) exercises the contract without a production registration. Layout modules arrange immediate children. View modules frame the same rendered document using camera or page state. [DocumentHistory](../src/document.js) validates each change before publishing it and holds a shared undo timeline. Typing is grouped by block and time. The [renderer](../src/presentation.js) keeps block hosts keyed by ID and refreshes affected presentation or editor state. The current history uses snapshots, which is a point to measure when documents get larger.

## Acceptance evidence

Seven model tests and the production build passed on Windows 11 Pro (build 26300) with Node.js 26.13.0. Chrome 158.0.8127.38 ran the browser workflows below. Browser file-handle tests used Chromium's origin-private sandbox, plus simulated cancellation, denial, and write failure. Desktop picker selection, OS permission prompts, installed-app launch, and physical pen or touch input remain for hands-on verification.

| ID | Result and evidence |
|---|---|
| F01 | Automated model and browser checks covered ordered trees, unique IDs, invalid structure and source rejection, and an unknown content placeholder, and retention of its payload on save. |
| F02 | Automated sheet workflow registered the test module, inserted it through the ordinary block menu, changed a declared property and its source, then verified preview and standalone output. |
| F03 | Automated browser run covered grid, flow, and freeform conversion, negative board coordinates, and reparenting between nested layouts. The full sizing and clipping combinations are for hands-on inspection. |
| F04 | Automated sheet workflow selected a covered image and changed stacking with reading order intact. The offline sheet displayed both images and the SVG. |
| F05 | Automated model and browser checks covered freeform to grid to flow to freeform, retained placement, and undo history. Try explicit extent changes in the inspector during the review. |
| F06 | Automated model and browser checks covered identity on transfer, cycle rejection, distinct duplicate IDs, shared image references, and undo of reparenting. |
| F07 | Automated browser checks covered zoom and view switching with identical saved JSON, notebook navigation, and page creation. Physical pointer and pan feel are for hands-on review. |
| F08 | Automated note and workspace workflows covered direct editing, formatting, Source and Preview, reopened formatting, composition properties, and image replacement after switching modes. |
| F09 | Automated checks covered ordered undo and redo across text, geometry, and an image replacement. Invalid transfers kept the last valid model. |
| F10 | Automated checks confirmed that an unrelated text editor stayed mounted during typing, formatting and undo, and an unchanged board block stayed mounted during a move and resize. |
| F11 | Automated browser checks covered an app preset distinct from the document snapshot, explicit save to the document, geometry preservation, and independent template pages after reopen. |
| F12 | Automated note and sheet workflows reopened text-only and image-bearing JSON. Document Source hid embedded bytes in the production browser test. |
| F13 | The sheet browser workflow confirmed one copy of the image bytes in exported HTML and two rendered uses with networking disabled. |
| F14 | The note workflow changed only embedded source, observed the stale standalone view, and reopened and saved to refresh it. |
| F15 | The note and sheet reopened with generated presentation removed. The sheet retained its embedded images. Missing source was rejected. |
| F16 | Actual `file://` note and sheet HTML loaded offline in the browser. The built app reloaded offline from its service worker. Native PWA installation and launcher behavior remain for hands-on verification. |
| F17 | Chromium sandbox handles exercised open, save, save-as, folder save and reopen. Automated checks included fallback import/download, cancel, simulated permission denial and a failed write. Desktop dialogs and grants remain for hands-on verification. |
| F18 | Automated checks covered malformed source, duplicate IDs, script-closing text, unsafe links, inert imported markup, SVG stripping, and missing resources after reopening. |
| F19 | In the offline production app, all five HTML demos opened. Each accepted a title change, downloaded as JSON, and reopened from that copy. |
| F20 | Timing observations are recorded below. Native picker or disk write timing and device variation remain unmeasured. |

### Timing observations

One Chrome run measured the listed fixture bytes. Read is localhost fetch plus decoding. Parse includes document validation. Render includes DOM creation and a forced layout. Encode includes the standalone render for HTML. These are single observations, in milliseconds.

| Fixture | Bytes | Read | Parse | Render and layout | Encode |
|---|---:|---:|---:|---:|---:|
| Plain text note JSON | 803 | 11.1 | 0.5 | 22.5 | 0.8 |
| Image-bearing workshop HTML | 18,025 | 7.7 | 1.4 | 5.3 | 3.1 |
| Architectural sheet HTML | 20,306 | 9.4 | 6.7 | 6.6 | 2.5 |
| Moodboard HTML | 20,747 | 12.1 | 2.0 | 3.4 | 3.1 |
| 240-block JSON | 69,768 | 8.3 | 2.0 | 29.5 | 0.9 |

On that moodboard, a committed move plus layout took 2.4 ms. Conversion to grid plus layout took 3.5 ms. The stress file contains 220 text blocks and 20 image references to a single embedded asset. Its timings exclude opening all 220 rich-text editors in Content mode and decoding full-size photographs.

## Reproduce the automated checks

Run `npm test` and `npm run build`. The browser scripts use the Playwright CLI and Windows desktop Chrome. Start the dev server for [note](../tests/stage1.browser.js), [sheet](../tests/composition.browser.js), [workspace](../tests/workspace.browser.js), and [timing](../tests/timings.browser.js) runs. Start the built preview for the [offline workflow](../tests/offline.browser.js). Use a fresh CLI browser session for each run so prior unsaved edits cannot interrupt navigation.

```powershell
New-Item -ItemType Directory -Force output/playwright | Out-Null
npx --yes --package @playwright/cli playwright-cli -s=penbook-note open http://127.0.0.1:5173/ --browser chrome
npx --yes --package @playwright/cli playwright-cli -s=penbook-note run-code --filename tests/stage1.browser.js
npx --yes --package @playwright/cli playwright-cli -s=penbook-note close
```

Use the localhost port printed by your server. The [demo generator](../tests/generate-demos.browser.js) uses the ordinary adapters to save the editable review fixtures and the stress file.
