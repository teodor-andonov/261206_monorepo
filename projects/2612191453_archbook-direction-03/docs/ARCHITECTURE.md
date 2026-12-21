# Architecture

## WHY

Architectural work couples computations, geometry, provisions for authored decisions, inspection and drawings. The project should contain enough ordinary source to reproduce those links and remain portable. Archbook provides the shared mechanisms for authoring, evaluation and exchange. The project supplies the design and analysis logic.

The application is a browser-only local-first PWA. Humans and agents edit the same files. App development maintains reusable contracts and checks representative interactions. Project development serves the architectural intent, with freedom to reorganize project code and verify useful results proportionally.

## WHAT

### Projects and Objects

A project declares its identity, units, up axis and registered Objects in src/project.json. Its source tree can contain TypeScript, JavaScript, authored data, input geometry and reference files. It has four Object types:

- Model contains a typed dataset. Each Element has a Model-scoped ID and can carry native geometry or ordinary properties.
- Compute executes a project-owned TypeScript or JavaScript module with independent configuration, declared parameters and optional actions and feedback.
- View declares which Models to display and their camera, rendering and Element property selections.
- Canvas contains computed graphical composition. It supports ordinary graphics and placements of Views and nested Canvases.

Object registration is independent of evaluation. Models and Canvases can be empty. Structured references identify Objects or Elements. Semantic references remain available for inspection and navigation. Compute bindings govern execution.

### Authoring and representation

Project navigation presents registered Objects, authored group hierarchies and source files. Inspecting an Object and activating a representation are separate actions. The inspector edits Compute parameters and participation. The Elements table shares selection with the viewport, and Compute relationships derive from evaluated bindings and authored stack order. A source action opens CodeMirror for explicit text edits.

Viewer hosts Three.js Model and View navigation and the 2D renderer for Canvas sheets. A View resolves the latest available Model contents. Project code supplies analysis quantities, classification, visibility flags, colors, materials, schedules and legends. App controls select declared properties and render generated graphics.

Valid authored drafts initiate evaluation. Save persists authored source. Export writes an explicit deliverable to output/. File requests use the same project inspection, evaluation and export operations as the application.

## HOW

### Source and evaluation

A Compute declares read and write Object parameters. A Compute participates once per bound Model or Canvas, with write intent taking precedence. The authored order on each participating Object constrains execution. A shared stage runs once across all participants against their preceding states. The worker rejects contradictory order, validates the full set of replacements, and publishes writes together. Read bindings pass state through.

Stage caching follows inputs, configurations, code imports and files read. Failed or paused stages can retain the last good state, and dependent stages report when inputs are stale. Disabled stages pass through. A session only publishes current revisions, retains the previous display during evaluation, and exposes contextual snapshots. An authored action receives the applicable stage inputs and selection and returns a proposed configuration.

### CAD and drawings

The worker transpiles Compute modules and uses SMLib and Replicad/OpenCascade adapters and Rhino3dm integration. Native geometry lives with the worker's retained states. Display buffers are distinct and can be reused across revisions. STEP export uses native CAD geometry. The 3DM adapter preserves exact convertible geometry and reports conversion failures. Canvas export renders generated artwork to PNG or a raster PDF at the sheet size.

Canvas placements resolve declarative Views at representation time. Nested Canvas placements draw the bound preceding Canvas state and report absent or circular references. Compute stages declare Model inputs when their graphics depend on Model data.

### Workspace and delivery

The [experimental branch](https://github.com/teodor-andonov/261126_archbook/issues/102) opens the React workspace at the application root and uses shadcn/ui Base UI with the stock neutral theme. Its single viewport hosts either Three.js or a generated Canvas.

The project session in `src/engine` owns authored drafts, source revisions and accepted evaluation results. It accepts a file adapter and a runtime factory. React and file requests use the typed project client for inspection, evaluation and export. The client also exposes draft editing and explicit Save. Change callbacks notify consumers to read the current snapshot. The browser host supplies filesystem access, worker transport, monitoring, locking and visual export rendering. Model inspection returns property records and body counts. Native geometry stays in the worker.

The inspector uses Compute control definitions to edit scalar values, references, collections and table rows. Camera vectors, View settings and Object groups have dedicated editors. New Compute source uses the public TypeScript authoring contract. CodeMirror checks types in a diagnostics worker using local declarations. The evaluation worker transpiles TypeScript and JavaScript and validates runtime inputs and results.

Folder access uses the browser's filesystem permissions. Archbook monitors source changes and preserves unsaved drafts on external conflicts. Theme preference stays in browser storage. Active representation, temporary visibility and Element selection stay in the frontend. Runtime data is reproducible from the source and kept in memory.

The release service worker provisions all application assets, the curved-facade sample and dependency notices in a cache keyed by the registration scope and build version. The editor and PDF generator load when used. Both are provisioned alongside CAD WASM and the diagnostics worker for offline use. Private projects and independent fixtures stay outside the distribution.

The supported application and its [contracts](archbook-contracts.md) were consolidated under [spec #92](https://github.com/teodor-andonov/261126_archbook/issues/92). Curved-facade is the small verification workflow for precise geometry, analysis and drawing exchange. The private 4393_01 project verifies architectural development at larger scale. Direction checkpoints remain in the annotated direction-01 and direction-02 tags.

Parallel scheduling, kernel changes, multiple Viewer instances and direct CAD modelling remain deferred.
