# Viewport Compute Lab

One editable spatial command-examples project, in ordinary TypeScript. Explore the spatial command groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Double-click geometry with declared handles to activate a visual edit. Inputs highlight during command execution. Script and Graph are alternate views of the same source. Pan the graph by dragging the background and zoom with the wheel; resize the bottom panel freely. The catalogue contains design functions, app actions and project operations. Toolbar controls invoke the same actions as the left command list, with matching availability and shortcut labels. Space opens command search, Up/Down selects an available entry and Space/Enter invokes it; a design draft then follows the normal input/confirmation workflow. The Graph shows known call dependencies, labelled output ports and selectable inputs. Click an output then a compatible input and Apply wire; unsupported expressions are marked partial/read-only.

The project contains core.ts (types and geometry helpers), commands.ts (public reusable and project-specific commands), project.ts (named invocations, views and pages), and run.ts (independent execution). Files are a convention, not a schema. Z is up. Transforms create additive results with evaluated geometry. The Explorer is a compact construction history: binding name and actual function name, one row per authored call or value. The Inspector keeps one owner header, Inputs, Used by, a lazy Outputs tree and selected output properties. Branches start collapsed; real returned array indices and record keys are shown. Normal click selects the named result, Alt-click its exact member. Typed reference picks resolve compatible members directly. Point/curve hit tolerance and hover preselection are in screen pixels; Script marks the selected declaration and Graph highlights its call. Shift selects a range and Ctrl/Cmd toggles individual rows; a selected visibility checkbox changes them together in one source edit. Viewport selection and the Inspector share the same address. Normal shows selection only. Tab toggles Edit on an independent pinned target; translucent orange identifies directly viewport-editable upstream, green other upstream and pink downstream. Gray unrelated context can be hidden or made pickable. Explorer selection temporarily reveals hidden data; Esc clears selection without leaving Edit. Unknown dependencies are marked partial. Pick/filter selections reference existing members, rather than copying them. Named record-of-records literals have a generic editable table (including row/property changes); bay and division data use ordinary records consumed by guideGrid. Use New data table to create a named literal. The app renders generic primitives and views, not project-specific geometry. See [Glossary](docs/GLOSSARY.md).

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

For curve definitions, parameter domains, tolerance and composable curve evaluations, see [Lightweight geometry contract](docs/GEOMETRY.md).

## Interface implementation
The UI uses the stock shadcn Base Nova neutral theme, Geist, and checked-in registry components (Button, Input, Checkbox, Label, NativeSelect, Tabs, Accordion, Badge, Card, Table, Dialog, Separator and Resizable). React composes every workspace control, including the graph and page controls. Use the standard component variants and simple Tailwind layout utilities; do not override the registry or add global form-control styling. The app's components.json and @ alias allow adding further registry components directly. The command descriptors in portable-project/commands.ts declare optional serializable Lucide icon keys, reused in the command palette and Explorer. Project-defined icons resolve through the same small UI registry, with category/data fallback. Edit derives the same role palette across viewport, Explorer, Inspector relationships, Script and Graph. Custom CSS is reserved for geometry surfaces, graph coordinates, semantic selection highlights, responsive layout order and syntax colors. Three.js, CodeMirror and the SVG projection function remain independent rendering adapters; the controller owns the executable project, selection and edit history. No extra project serialization or geometry dependency.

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

| Mode | Selection | Viewport and visibility |
|---|---|---|
| Normal | One named result / exact Alt-picked member | Blue selection tint, original materials otherwise; hidden Explorer picks temporarily reveal their geometry |
| Edit (Tab) | Fixed edit target, independent current selection | Show/hide orange direct viewport-editable upstream, green other upstream and pink downstream independently; gray unrelated context has separate show, pick and opacity controls |

The same exact addresses connect Explorer, Inspector, viewport, Script and Graph. Explicit Explorer and Inspector selections can reveal and edit an output outside the current viewport context where its source permits. Deselect restores temporary visibility; the anchor is independent. Shared primitives draw once; the selected exact compatible address wins, with saved-visible occurrences preferred during typed picking. Shift selects ranges in Explorer; Ctrl/Cmd toggles results or Alt-picked members. Selected output properties remain readable even when geometry is hidden. **H** and Explorer checkboxes write saved visibility as one source edit; temporarily revealed results disappear when explicitly hidden. Edit visibility settings only change the session. The renderer mixes translucent semantic tints with authored materials (blue edge outline for selection); transform gizmo retains its XYZ axis colors. Known relationship annotations are call-level except explicit reference paths; arbitrary source expressions may be partial.

Tab (outside native controls/text inputs) or the Edit button enters/exits Edit. Escape cancels the reference pick, draft or active drag first, then clears selection. Commands may begin in Edit and reuse preselection. **Use full model** temporarily expands command scope. Cancel restores exact selection, context and camera; Apply commits source and selects the result without leaving Edit. Undo/Redo follows source commits and completed selection/mode/context gestures in chronological order. Session-only history never rewrites or evaluates project source; a source edit evaluates and restores its associated session state. Hover, previews, camera movement and individual drag frames are not history steps.

## Publication and exchange (v0.14.0)
**Export Project** still copies ordinary runnable source and assets. **Publish** instead writes a named set of selected occurrence geometry, JSON provenance, schedule CSV, SVG/PNG views or sheets, and a multi-page vector PDF. Select geometry in the Explorer/viewport, choose named schedules/views/pages and formats in Publish, then choose the destination folder. Artifacts are written to its exports subfolder; collisions are refused. Native Rhino geometry uses the optional 3DM codec, with a separate explicit faceted/tessellated option and per-occurrence report including source identity. Rhino reference import preserves project-relative raw source bytes and GUID metadata; converted copies are independently editable source values.

For fully standalone publication, see [portable project README](portable-project/README.md). PDF preserves physical sheet sizes, vector paths and embedded Noto Sans text; PNG uses shared WASM rasterization and explicit DPI. PDF and SVG/PNG are sampled, depth-sorted projections, not hidden-line CAD drawings. Table overflow or missing saved references produces a diagnostic, not cropped output. The prototype does not implement a proprietary/general CAD kernel.
