# Viewport Compute Lab

One editable spatial command-examples project, in ordinary TypeScript. Explore the spatial command groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Double-click geometry with declared handles to activate a visual edit. Inputs highlight during command execution. Script and Graph are alternate views of the same source. Pan the graph by dragging the background and zoom with the wheel; resize the bottom panel freely. Space opens command search, Up/Down selects and Space/Enter confirms a ready command. The Graph shows known call dependencies, labelled output ports and selectable inputs. Click an output then a compatible input and Apply wire; unsupported expressions are marked partial/read-only.

The project contains core.ts (types and geometry helpers), commands.ts (public reusable and project-specific commands), project.ts (named invocations, views and pages), and run.ts (independent execution). Files are a convention, not a schema. Z is up. Transforms create additive results with evaluated geometry. The Explorer is a compact construction history: binding name and actual function name, one row per authored call or value. The Inspector keeps one owner header, Inputs, Used by, a lazy Outputs tree and selected output properties. Branches start collapsed; real returned array indices and record keys are shown. Normal click selects the named result, Alt-click its exact member. Typed reference picks resolve compatible members directly. Point/curve hit tolerance and hover preselection are in screen pixels; Script marks the selected declaration and Graph highlights its call. Shift selects a range and Ctrl/Cmd toggles individual rows; a selected visibility checkbox changes them together in one source edit. Viewport selection and the Inspector share the same address. Blue is selection, orange editable upstream, translucent green derived upstream. Normal selection colors visible dependencies. Edit (E) temporarily reveals upstream controls, retains the pinned target in opaque neutral tones when not selected, and makes unrelated context non-pickable. Isolate (I) keeps a fixed set of selected geometry visible and selectable even when selection is cleared. Escape exits either mode (returning to Isolate if Edit was entered there). Unknown dependencies are marked partial. Pick/filter selections reference existing members, rather than copying them. Named record-of-records literals have a generic editable table (including row/property changes); bay and division data use ordinary records consumed by guideGrid. Use New data table to create a named literal. The app renders generic primitives and views, not project-specific geometry. See [Glossary](docs/GLOSSARY.md).

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

For curve definitions, parameter domains, tolerance and composable curve evaluations, see [Lightweight geometry contract](docs/GEOMETRY.md).

## Interface implementation
The UI uses the stock shadcn Base Nova neutral theme, Geist, and checked-in registry components (Button, Input, Checkbox, Label, NativeSelect, Tabs, Accordion, Badge, Card, Table, Dialog, Separator and Resizable). React composes every workspace control, including the graph and page controls. Use the standard component variants and simple Tailwind layout utilities; do not override the registry or add global form-control styling. The app's components.json and @ alias allow adding further registry components directly. The command descriptors in portable-project/commands.ts declare optional serializable Lucide icon keys, reused in the command palette and Explorer. Project-defined icons resolve through the same small UI registry, with category/data fallback. Edit uses the same interaction palette as normal selection, with faint non-selectable gray context. Custom CSS is reserved for geometry surfaces, graph coordinates, semantic selection highlights, responsive layout order and syntax colors. Three.js, CodeMirror and the SVG projection function remain independent rendering adapters; the controller owns the executable project, selection and edit history. No extra project serialization or geometry dependency.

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
node test/focus-browser.mjs
node test/polish-browser.mjs
```

New project initializes a blank executable project. Open project chooses a source folder (Chrome/Edge with File System Access). Save project attaches a folder or synchronizes an attached folder: app-only edits push; disk-only edits pull; concurrent edits require an explicit choice. Export project copies runnable source into a separate folder without switching the attached folder. Other files are preserved. Browser folder access is needed for these file commands. Run node run.ts with Node 26 inside a saved folder to print the computed result; no installation or browser is required. This JSON is an evaluation report, not a source document.

For a blank-project authoring walkthrough, repeatable desktop acceptance and known gaps, see [Cold-start acceptance](docs/COLD_START.md).

## Interaction contract

| Mode | Explorer / Graph | Viewport | Visibility |
|---|---|---|---|
| Normal | Select a named call or data value; Inspector shows inputs and precise returned data | Click the containing named result; Alt-click the exact member; typed picks resolve compatible members | Checkboxes edit the saved view. Hidden results remain hidden on selection; F or Follow previews the exact result temporarily. |
| Edit (E) | Target, its contained/parent addresses and known upstream calls/data remain selectable; unrelated rows are locked | Reveal upstream, fade unrelated context; pinned target remains opaque and neutral when inspecting an input | Temporary visibility indicators are read-only. Esc restores prior view. |
| Isolate (I) | Only calls/addresses overlapping the fixed isolated set are selectable | Only isolated geometry is visible and selectable; empty space clears selection but not isolation | Temporary read-only visibility; Esc restores saved view. |

Both Explorer and viewport feed the same selection and Inspector. Explorer does not enumerate generated members; select them in the viewport or from Inspector output. If outputs share the same geometry primitive, draw it once but retain their exact output addresses. In normal mode the default pick is the first projected eligible occurrence in evaluated binding/member order, not saved-view order. A currently selected exact compatible address wins (including an explicitly chosen shared address that is hidden in the saved view). Edit prioritizes the target appearance and restricts picking to its scope; Isolate retains exact isolated addresses. Explicitly selected result groups prefer their own contained occurrences, and command picks prefer a compatible saved-visible address over a temporary alias. The Inspector offers Shared geometry addresses only when another valid address exists. Choosing another address never changes saved visibility or the project source. Explorer Shift selects a range, Ctrl/Cmd toggles rows; viewport Ctrl/Cmd/Shift toggles the picked result or Alt-picked member. Blue means current selection; orange means editable upstream and handle points; translucent green means derived upstream; faint gray is locked context. Transform gizmo uses standard red X, green Y, blue Z axes. Mode changes and navigation do not rewrite the project. Commands begin inside the current mode and may reuse compatible selected references. The pick bar offers **Use full model** if more scope is needed; this suspends the temporary scope without changing the saved view. Escape cancels a reference pick first, then the draft, then the mode; the draft Cancel button cancels the whole command. Cancellation restores the exact prior selections, temporary visibility and camera. Apply explicitly returns to Normal after successful creation and shows the newly created result; unsuccessful or cancelled commands never clear the pinned target or isolated set.

## Publication and exchange (v0.14.0)
**Export Project** still copies ordinary runnable source and assets. **Publish** instead writes a named set of selected occurrence geometry, JSON provenance, schedule CSV, SVG/PNG views or sheets, and a multi-page vector PDF. Select geometry in the Explorer/viewport, choose named schedules/views/pages and formats in Publish, then choose the destination folder. Artifacts are written to its exports subfolder; collisions are refused. Native Rhino geometry uses the optional 3DM codec, with a separate explicit faceted/tessellated option and per-occurrence report including source identity. Rhino reference import preserves project-relative raw source bytes and GUID metadata; converted copies are independently editable source values.

For fully standalone publication, see [portable project README](portable-project/README.md). PDF preserves physical sheet sizes, vector paths and embedded Noto Sans text; PNG uses shared WASM rasterization and explicit DPI. PDF and SVG/PNG are sampled, depth-sorted projections, not hidden-line CAD drawings. Table overflow or missing saved references produces a diagnostic, not cropped output. The prototype does not implement a proprietary/general CAD kernel.
