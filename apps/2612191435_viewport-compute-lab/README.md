# Viewport Compute Lab

A standalone Testlab experiment in editing computational geometry from either the viewport or the model source. Nothing is sent to a server.

## Try the studies

- **Command examples** opens one editable spatial model containing the full command catalogue. Four studies are arranged left to right and behind the centre: lines and planes, rails and lofts, fields and arrays, and guide-driven assembly and analysis. Orbit/select or use Explorer. Launch commands from the left list; the right Inspector becomes a draft with the same input rows used for editing. The viewport overlay prompts for the next missing reference; fill inputs in any order, pick an existing object or click empty ground for a new point, and Apply to commit everything in one undo step. Cancel leaves source untouched. Drag dividers to resize Commands, Inspector, Explorer and Source; header toggles still work.

- **Geometry study:** select `span`, use **Pick** on its End, and replace B with another point in 3D. The other line attached to B stays put. Select B and drag its Move point handle; only geometry still referencing B follows. Compare the vector line's origin, direction and length handles. For the intersection, follow either of its plane inputs: it has no reshape handle.
- **Façade study:** use the demo selector, then select `panels` and choose **New depth field…**. For a distance field, pick a point in the viewport and drag it or swap its reference. Choose a local U gradient to drive depth across the surface instead. Click one panel for its evaluated depth and cell coordinates; follow Grid to change columns or rows.

**Source** shows the same model file. **Commands** (or K) opens the docked searchable left panel with Open, Download and modeling operations. A viewport edit replaces source arguments or inserts a declaration. **Undo** / **Redo** work across both views. Switching demo is undoable; download your file to keep it. A syntax or evaluation error keeps the last valid preview visible and blocks stale edits. There are no hidden per-panel overrides.

## Model language and limits

The interpreter accepts single `const` declarations, numeric and string literals, references to named values, and calls to the app's built-in operations. A reference may point to a declaration later in the file; the evaluator resolves dependencies and rejects cycles. Arbitrary code, imports, loops and custom functions do not run. The finite plane demo covers orthogonal axis-aligned planes, and the façade is a synthetic curved surface. Neither is a CAD-kernel export. The 3D view needs WebGL.

The source/parser and operation registry do not depend on the renderer. The operation definition supplies input types, evaluation and handle semantics. The viewport turns those handles into source changes and maps a panel hit to the current grid, not to a persistent panel ID. The full TypeScript parser is the largest download in this prototype.

## Run and check

```sh
npm ci
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 4357
# In another terminal, after installing Playwright Chromium if needed:
node test/browser.mjs
```

The browser test uses installed Edge on Windows if available, or Playwright Chromium. Use `CHROMIUM_PATH` to supply another compatible browser executable, and pass a URL to test a production build.

## Guide-driven façade

Choose **Guide-driven façade** in the study selector. The rail control points, guides, topology, assemblies and review sheet are ordinary named definitions in the same local source:

- The complete assembly opens first, including orange fins, fitted mullions and transoms, and a top cap seated on the head grid. Choose **Grid → Inspect cells** to see the topology. Select a bay and **Insert bay guide**, or open a rail control point and move it. Under **All definitions → divisions**, replace a guide with the alternate one.
- Select **Panel types → Pick opaque faces** or **Hand-picked fins → Pick fin edges**. Click the members in 3D and apply. In **Fin rule**, tune or switch off the seeded primary-bay rule. Both routes are already visible and share an editable fin depth. Select a generated piece to follow its grid reference. The app reports invalidated picks instead of transferring them to neighbours.
- Open **Review** for three views and the analysis count. The cutoff button opens its source-backed parameter. The over-cutoff count highlights the matching glazing in 3D; select a panel to read the flatness value and follow its grid guides. For a view card, **Placement** edits the position on the page and **View** edits camera preset, display mode and member visibility independently.

This fixture is synthetic. The loft uses quadratic rails. A grid member's key records its guide construction, not its position in an evaluated buffer. Flatness is the largest distance from the four corners to their best-fit plane, reported in mm. It is not a fabrication check. Use `node test/study-browser.mjs` with a dev server at port 4364 (or pass the URL) for the integrated check.

## Executable projects (experimental)

Open **Executable projects** from the command gallery. The two-panel project is ordinary TypeScript in portable-project/ with project-owned recipes, a local runtime module and run.ts. Copy that directory anywhere and run node run.ts with Node 26. No global CLI or install is needed. The Lab uses a worker to evaluate the same local module files, with optional command descriptors and named exports; arbitrary local functions may run independently of the visual editing contract. Only open trusted source. External package resolution, broad CAD functionality and a universal source transformer are not part of this experiment.
### Try the editable project
- Click a generated panel and its member key in Explorer. Change **Depth override (mm)** on the second member to 350; the source argument changes, not an evaluated geometry buffer. Undo/redo re-evaluates the previous source.
- Create a line using compatible point picks, then create a loft from the quadratic rail and bounded-plane intersection. Explicitly reveal or isolate upstream geometry; selection alone does not change the saved view.
- Use **Active representation** to switch between the free model, named Views, and the Panel study Page. Create a View from named geometry, and a Page with view, table and text placements. Change the analysis threshold and see the analysis colors and table update. Page view drawings are simple SVG projections, not CAD hidden-line drawings.
- Select a source file at the bottom to inspect/edit the ordinary project modules; then Run. Download a lossless source archive to reopen in Lab, or Save folder for individual files and run Node 26 with node run.ts. No hidden model state. Generic user-authored calculations execute, but only supported literal/reference arguments or explicitly permitted member overrides are edited visually. Open only trusted local source.
