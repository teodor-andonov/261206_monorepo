# Viewport Compute Lab

One editable spatial command-examples project, in ordinary TypeScript. Explore the spatial command groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Double-click geometry with declared handles to activate a visual edit. Inputs highlight during command execution. Script and Graph are alternate views of the same source. Pan the graph by dragging the background and zoom with the wheel; resize the bottom panel freely. Space opens command search, Up/Down selects and Space/Enter confirms a ready command. The Graph shows known call dependencies, labelled output ports and selectable inputs. Click an output then a compatible input and Apply wire; unsupported expressions are marked partial/read-only.

The project contains core.ts (types and geometry helpers), commands.ts (public reusable and project-specific commands), project.ts (named invocations, views and pages), and run.ts (independent execution). Files are a convention, not a schema. Z is up. Transforms create additive results with evaluated geometry. The Explorer is a compact construction history: binding name and actual function name, one row per authored call or value. Inspect returned data and search nested outputs on demand in the Inspector; selected geometry shows its real source address. Shift selects a range and Ctrl/Cmd toggles individual rows; a selected visibility checkbox changes them together in one source edit. Viewport selection and the Inspector share the same address. Blue is selection, orange editable upstream, translucent green derived upstream. Normal selection colors visible dependencies; Edit (E) temporarily reveals upstream controls, keeps the target visible, and makes unrelated context non-pickable. Escape exits Edit. Isolate (I) keeps a fixed set of selected objects visible even when selection is cleared; Escape restores normal visibility. Unknown dependencies are marked partial. Pick/filter selections reference existing members, rather than copying them. Named record-of-records literals have a generic editable table (including row/property changes); bay and division data use ordinary records consumed by guideGrid. Use New data table to create a named literal. The app renders generic primitives and views, not project-specific geometry. See [Glossary](docs/GLOSSARY.md).

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

## Interface implementation
The UI uses the stock shadcn Base Nova neutral theme, Geist, and checked-in registry components (Button, Input, Checkbox, Label, NativeSelect, Tabs, Accordion, Badge, Card, Table, Dialog, Separator and Resizable). React composes every workspace control, including the graph and page controls. Use the standard component variants and simple Tailwind layout utilities; do not override the registry or add global form-control styling. The app's components.json and @ alias allow adding further registry components directly. The command descriptors in portable-project/commands.ts declare optional serializable Lucide icon keys, reused in the command palette and Explorer. Project-defined icons resolve through the same small UI registry, with category/data fallback. Edit uses the same interaction palette as normal selection, with faint non-selectable gray context. Custom CSS is reserved for geometry surfaces, graph coordinates, semantic selection highlights, responsive layout order and syntax colors. Three.js, CodeMirror and the SVG projection function remain independent rendering adapters; the controller owns the executable project, selection and edit history. No extra project serialization or geometry dependency.

## Run and check
From the monorepo root install dependencies, then in this app workspace:

```sh
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 4383
node test/portable-browser.mjs http://127.0.0.1:4383/
node test/nested-browser.mjs
node test/tree-browser.mjs
node test/graph-browser.mjs
node test/keyboard-browser.mjs
node test/focus-browser.mjs
node test/polish-browser.mjs
```

New project initializes a blank executable project. Open project chooses a source folder (Chrome/Edge with File System Access). Save project attaches a folder or synchronizes an attached folder: app-only edits push; disk-only edits pull; concurrent edits require an explicit choice. Export project copies runnable source into a separate folder without switching the attached folder. Other files are preserved. Browser folder access is needed for these file commands. Run node run.ts with Node 26 inside a saved folder to print the computed result; no installation or browser is required. This JSON is an evaluation report, not a source document.
