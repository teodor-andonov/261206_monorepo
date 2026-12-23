# Viewport Compute Lab

One editable spatial command-examples project, in ordinary TypeScript. Explore the spatial command groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Double-click geometry with declared handles to activate a visual edit. Inputs highlight during command execution. Script and Graph are alternate views of the same source. The Graph shows known call dependencies, labelled output ports and selectable inputs. Click an output then a compatible input and Apply wire; unsupported expressions are marked partial/read-only.

The project contains core.ts (types and geometry helpers), commands.ts (public reusable and project-specific commands), project.ts (named invocations, views and pages), and run.ts (independent execution). Files are a convention, not a schema. Z is up. Transforms create additive results with evaluated geometry. The Explorer expands call rows into actual nested output data (including singleton outputs). Search a source address, expand only needed branches, and inspect actual computed properties. Viewport selection, source references and Inspector breadcrumbs share the same address. Pick/filter selections reference existing members, rather than copying them. The app renders generic primitives and views, not project-specific geometry. See [Glossary](docs/GLOSSARY.md).

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

## Run and check
From the monorepo root install dependencies, then in this app workspace:

```sh
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 4383
node test/portable-browser.mjs
node test/nested-browser.mjs
node test/tree-browser.mjs
node test/graph-browser.mjs
```

New project initializes a blank executable project. Open project chooses a source folder (Chrome/Edge with File System Access). Save project attaches a folder or synchronizes an attached folder: app-only edits push; disk-only edits pull; concurrent edits require an explicit choice. Export project copies runnable source into a separate folder without switching the attached folder. Other files are preserved. Browser folder access is needed for these file commands. Run node run.ts with Node 26 inside a saved folder to print the computed result; no installation or browser is required. This JSON is an evaluation report, not a source document.
