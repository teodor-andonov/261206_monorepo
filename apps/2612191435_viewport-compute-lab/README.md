# Archbook Prototype 03

One editable spatial command-examples project, in ordinary TypeScript. Explore the spatial command groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Select the orange writable handle to move its actual source input. Tab or double-click shows immediate inputs, using ordinary selection. Inputs highlight during command execution. Explorer offers List and Graph with shared filters. Related limits either view to the selected call, its inputs and consumers. Drag the graph background to pan and use the wheel to zoom. Script stays available in its own resizable panel. The catalogue contains design functions, app actions and project operations. The compact toolbar retains model/representation, Run, Save, Undo/Redo, Zoom, Show inputs and panel toggles; all operations remain in the searchable command list. Space opens command search, Up/Down selects an available entry and Space/Enter invokes it; a design draft then follows the normal input/confirmation workflow. The Graph shows known call dependencies, labelled output ports and selectable inputs. Choose an exact member in Inspector Outputs to use its address on the graph port. Click an output and a compatible input, review the change in Inspector and choose Apply. Unsupported expressions open in Script.

The project contains core.ts (types and geometry helpers), commands.ts (public reusable and project-specific commands), project.ts (named invocations, views and pages), and run.ts (independent execution). Files are a convention, not a schema. Z is up. Transforms create additive results with evaluated geometry. The Explorer is a compact construction history: binding name and actual function name, one row per authored call or value. Inspector shows the selected occurrence, ancestors and properties, then inputs, consumers and lazy outputs. Click the hovered member or use Alt for overlapping hits. Typed reference picks resolve compatible members directly. Point/curve hit tolerance and hover preselection are in screen pixels; Script marks the selected declaration and Graph highlights its call. Shift selects a range and Ctrl/Cmd toggles individual rows; each visibility checkbox controls its binding. H hides the exact selection in one source edit. Viewport selection and the Inspector share the same address. Explorer selection temporarily reveals hidden data. Unknown dependencies are marked partial. Pick/filter selections reference existing members, rather than copying them. Named record-of-records literals have a generic editable table (including row/property changes); bay and division data use ordinary records consumed by guideGrid. Use New data table to create a named literal. The app renders generic primitives and views, not project-specific geometry. See [Glossary](docs/GLOSSARY.md).

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

For curve definitions, parameter domains, tolerance and composable curve evaluations, see [Lightweight geometry contract](docs/GEOMETRY.md).

## Interface implementation
The UI uses the stock shadcn Base Nova neutral theme, Geist, and checked-in registry components (Button, Input, Checkbox, Label, NativeSelect, Tabs, Accordion, Badge, Card, Table, Dialog, Separator and Resizable). React composes every workspace control, including the graph and page controls. Use the standard component variants and simple Tailwind layout utilities; do not override the registry or add global form-control styling. The app's components.json and @ alias allow adding further registry components directly. The command descriptors in portable-project/commands.ts declare optional serializable Lucide icon keys, reused in the command palette and Explorer. Project-defined icons resolve through the same small UI registry, with category/data fallback. Input exploration uses the same role palette across viewport, Explorer, Inspector relationships, Script and Graph. Custom CSS is reserved for geometry surfaces, graph coordinates, semantic selection highlights, responsive layout order and syntax colors. Three.js, CodeMirror and the SVG projection function remain independent rendering adapters; the controller owns the executable project, selection and edit history. No extra project serialization or geometry dependency.

## Run and check
From the monorepo root install dependencies, then in this app workspace:

```sh
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 4383
node test/portable-browser.mjs http://127.0.0.1:4383/
node test/selection-browser.mjs
node test/nested-browser.mjs
node test/occurrences-browser.mjs
node test/mode-transition-browser.mjs
node test/cold-start-browser.mjs
node test/tree-browser.mjs
node test/graph-browser.mjs
node test/keyboard-browser.mjs
node test/command-catalogue-browser.mjs
node test/focus-browser.mjs
node test/polish-browser.mjs
```

New project initializes a blank executable project. Open project chooses a source folder (Chrome/Edge with File System Access). Save project attaches a folder or synchronizes an attached folder: app-only edits push; disk-only edits pull; concurrent edits require an explicit choice. Export project copies runnable source into a separate folder without switching the attached folder. Other files are preserved. Browser folder access is needed for these file commands. Run node run.ts with Node 26 inside a saved folder to print the computed result; no installation or browser is required. This JSON is an evaluation report, not a source document.

For a blank-project authoring walkthrough, repeatable desktop acceptance and known gaps, see [Cold-start acceptance](docs/COLD_START.md).

## Interaction contract

Click a result to inspect it. Ctrl toggles selections in order. Tab or double-click shows immediate inputs. Esc cancels the active pick, drag or draft, then steps back through exploration and clears selection. F frames without rotating. H edits saved visibility. Undo and Redo traverse authored changes only.

Orange controls identify writable inputs. Select a control to drag its axes. Show inputs reveals actual point references for normal selection rather than overlaying a second handle on them. Use the Inspector to replace a reference or insert Move before a consumer. Edit an existing Patch boundary list with preview and Apply; newly authored traceable prerequisites can be brought before the Patch in source order, with cycles and opaque expressions refused. Delete/Del removes selected authored bindings and display/group/visibility bookkeeping in one undoable transaction. Generated output members or calls still used by other bindings are protected. See [Commands](docs/COMMANDS.md) for preview and Apply.

## Publication and exchange (v0.14.0)
**Export Project** still copies ordinary runnable source and assets. **Publish** instead writes a named set of selected occurrence geometry, JSON provenance, schedule CSV, SVG/PNG views or sheets, and a multi-page vector PDF. Select geometry in the Explorer/viewport, choose named schedules/views/pages and formats in Publish, then choose the destination folder. Artifacts are written to its exports subfolder; collisions are refused. Native Rhino geometry uses the optional 3DM codec, with a separate explicit faceted/tessellated option and per-occurrence report including source identity. Rhino reference import preserves project-relative raw source bytes and GUID metadata; converted copies are independently editable source values.

For fully standalone publication, see [portable project README](portable-project/README.md). PDF preserves physical sheet sizes, vector paths and embedded Noto Sans text; PNG uses shared WASM rasterization and explicit DPI. PDF and SVG/PNG are sampled, depth-sorted projections, not hidden-line CAD drawings. Table overflow or missing saved references produces a diagnostic, not cropped output. The prototype does not implement a proprietary/general CAD kernel.
## Boundary geometry study
Use **Boundary geometry demo** in the command catalogue, or append `?demo=boundary` to the app URL. Double-click a mixed corner curve or use Show inputs to expose Sharp/Smooth/Radius controls at each editable point; drag radius horizontally. The planar network accepts overhanging curved dividers and a curved 3D canopy demonstrates four shared-boundary patches. Select unordered curves or lists and run Patch to preview bounded regions; connecting curves are the only patch shape controls. The Patch command offers quadratic fit, generalized Coons and sampled thin-plate minimum bending for spatial patches; the comparison view shows identical translated canopy and pentagon boundaries. Tangency across independent patches is not enforced. Concave spatial charts may show projected-fold warnings. Default shaded geometry uses a neutral metallic studio material. See [Geometry](docs/GEOMETRY.md) for details and [Performance](docs/PERFORMANCE.md) for measured limitations.
