# Architecture

Defines the complete intended project as currently understood, independently of its implementation status.

- WHY establishes foundational motivation and reasoning. It rarely changes.
- WHAT defines the intended project and gradually evolves as understanding develops.
- HOW describes the current proposed realisation. It is speculative and continuously evolves through experimentation and development.

This is a living theoretical definition, not a description of the current implementation or a commitment to deliver every capability.

## WHY

### Architectural information as a whole

Architecture involves far more than geometry: design intent, spatial and semantic relationships, computational rules, references, decisions, evaluation, representations and the knowledge that connects them. The broader research ambition is to develop a coherent language and environment for representing, interconnecting, developing and communicating architectural information. Archbook is a practical manifestation of that inquiry.

- Architectural information is fragmented across applications, file formats and disconnected documents. Exchange often loses relationships, semantics, provenance and intent.
- Computational workflows can be opaque, difficult to inspect, modify and reproduce. Generated geometry alone does not preserve the decisions and rules that produced it.
- Views, diagrams, drawings and presentation documents frequently become disconnected copies rather than linked representations of design information.
- Agents and humans should be able to understand, modify and evaluate the same information without treating an application's UI or proprietary internal state as its sole interface.
- The hypothesis is that a transparent, coherent, interconnected project information environment can make architecture more understandable, reproducible and collaborative. Prototypes test this hypothesis through actual architectural workflows.

The immediate practical motivation is to connect computational design and presentation, including the workflow previously explored in Arena. The long-term ambition extends beyond that workflow; the project is not defined by any particular geometry kernel or modelling interface.

## WHAT

### Vision and principles

Archbook is a file-first, local-first architectural project environment. Modular tools operate on shared information through commands and panels. Designers and software agents work on the same project sources, develop and evaluate designs and communicate them through linked representations.

- File-first and source-first: ordinary accessible files are authoritative; preserve design intent and authored decisions. Generated geometry and outputs do not replace source information.
- Local-first: ordinary work does not require a hosted service, cloud account or application backend.
- Transparent and agent-native: meaningful information and operations are accessible through files and explicit contracts, without a dedicated AI interface.
- Command-first: meaningful operations have named entry points independent of the way they are invoked.
- Modular and interconnected: explicit responsibilities and dependencies; stable identities and meaningful references across resources.
- Engine-independent: common application information does not depend on one geometry kernel; native geometry is not assumed universally interchangeable.
- Minimal and consistent: use ordinary files, direct implementations and infrastructure justified by actual requirements. Reuse interaction mechanisms across information types; minimise exceptions and specialised interfaces. Graphs are valid representations or computational models, not the overarching application interaction model.

### Application and project

- The application is software; a Project is the persistent repository of an architectural undertaking. They have independent lifecycles and locations. A project does not require a development checkout of Archbook or a Git repository.
- The project is the primary entity, not an application-owned database. Human and agent interfaces are means of interacting with it.
- Models and Canvases are the primary authored resources. Documents, references and assets remain ordinary project files. Views and Scenes are distinct entities owned by a Canvas, not independent project resources. Future information types should participate in the same identity/reference model where appropriate.
- Organise by design intent, study or package rather than modelling engine. The filesystem is the authoritative physical hierarchy; the Explorer extends it with clearly distinguished virtual evaluated entities, not a second persisted catalogue.
- A workspace opens one project and has one shared Context, containing multiple models and other resources. Panels share information rather than being manually wired together.

### Design information

- A Model is an independently identifiable package of related design information. A static CAD input and a computational definition have the same conceptual object contract but different capabilities.
- A computational Model or Canvas package consists of one or more Modules. Computational modules own distinct design operations. Helper modules supply supporting functions. Modules share the Model's identity and can publish intermediate and final Objects through it.
- Objects have stable identities within their model. They may represent input geometry, construction information, analysis, results or other domain entities; geometry is optional. Names and array positions are not identities.
- Typed attributes, named Relationships, Provenance, optional geometry, embedded material and optional appearance properties describe meaningful entities. Colour and opacity belong to material. Models establish their own semantics; do not impose a hardcoded BIM catalogue or mandatory output schema.
- Explicit references connect objects within and across models and eventually other project resources. Preserve and expose unresolved references rather than silently resolving them.
- Parameters and explicit computational Assignments are authored inputs interpreted by a Model. Every Model also supports independently authored Object attributes keyed by stable local ID. Generated values remain read-only; authored attributes may be added, edited and removed without a separate tagging Model or per-field declaration. The effective Object combines them for downstream computations, queries and presentation; generated fields cannot be overwritten. Preserve authored entries across rebuilds and temporary disappearance of their targets.
- Separate Source, Runtime and Output. These are information roles, not file extensions. An exported CAD file can later become an explicit input without replacing the original computational definition.
- Independent design studies can duplicate a model under a new identity; existing references remain attached to the original unless deliberately reassigned.

### Computational design

- Express dependencies between Modules with ordinary JavaScript imports and exports. Declare dependencies between Models as named inputs so Archbook can resolve their build order.
- Expose authored Parameters at resource level through the Inspector, including nested groups reflecting Modules. Parameter values remain part of authored source.
- Develop and evaluate many independent but interconnected model packages. Models can query upstream records and consume precise geometry through supported contracts.
- A model can combine algorithmic rules and manual choices at any point. Meaningful intermediate results remain inspectable; only split into new model packages when an independent lifecycle is useful.
- Load, inspect, select, filter, isolate, classify, assign and evaluate design information; navigate relationships and provenance to understand why a result exists.
- Project open discovers resources without eagerly executing all computational sources. Rebuild and Build All evaluate missing or outdated computations and required dependencies; Force Rebuild explicitly bypasses reuse. Opening a computational Canvas evaluates missing/stale dependencies and its own results; open Canvases refresh on relevant saved changes. Export is explicit and independent of regeneration.
- Retain previous valid results when appropriate, clearly distinguish stale/failed/cancelled work and prevent obsolete builds from replacing newer results.
- Support native geometry from multiple engines and external CAD sources. Report conversion capabilities, loss and diagnostics; display geometry must never silently substitute for required precise geometry.
- External direct CAD modelling is a valid authored input workflow. Archbook is not required to replace Rhino's modelling commands or Grasshopper's entire feature set.

### Canvases, graphics and presentation

- A Canvas is an independently identifiable 2D composition. Size, boundary and layout are properties; fixed sheets and unbounded workspaces are the same resource type. Use millimetres for Canvas coordinates, distinct from model units and screen pixels.
- A Canvas owns Views, Scenes, manually authored graphical elements and at most one optional computational package. Views and Scenes can be reused within their Canvas; copying across Canvases creates independent copies. Live nested Canvas references are deferred.
- A View owns camera, projection, framing, placement, orthographic scale and spatial annotations/helpers; it references a Scene. A Scene owns defaults and ordered query/set rules. No duplicate View appearance settings. Spatial annotation anchors may use model coordinates or Object references; graphical sizes may use Canvas/paper units.
- Compose live Views with ordinary SVG-like text, paths/shapes, images, embedded SVG and nested groups. Specialised elements are justified by distinct behaviour (e.g. live Views), not by semantic names like legend, chart or table. A new Canvas normally contains a View and Scene showing the project Models; an empty Canvas is also supported. Perspective Views use framing rather than architectural scale.
- Canvas computation can act as a self-contained analysis or coordination tool consuming multiple Models. It may compute additional geometry, data, SVG and other presentation information. Results are local to the Canvas; Models cannot depend on them. Use ordinary Modules within one computational package rather than independent Compute sub-resources.
- Authored and generated Canvas elements share element types, identities and rendering. Generated elements and records remain read-only and separate from authored sources. Ordinary Views refresh from published Model results; open computational Canvases automatically evaluate affected results. Camera or layout-only edits do not trigger unrelated computation. Computation remains in memory until explicit export.
- Export bounded Canvases to their defined area, initially PNG/PDF. Exporting unbounded content extents or a selected region, richer compositions, accurate vector projection, hidden-line drawings and sections remain extensions.

### Human and agent workflows

- In PWA mode, designers and agents work through the running application, authorised project files and file requests.
- In Developer mode, designers and agents can also change application source in a local checkout. Run Archbook locally, open the project as an authorised folder, and iterate on both sources without publishing the application. The browser executes the same model and command contracts in both modes.
- A designer opens a project, loads references, evaluates Models, inspects Objects, authors assignments and composes Canvases. External agents edit the same sources, request computational operations, inspect structured results and visually validate outputs.
- Agents primarily operate through project files rather than a dedicated chat panel, GUI automation or agent-specific modelling API. Project operations and computational commands should be shared across invocation surfaces.
- Authors can collaborate with agents without copying authoritative project data into a separate system. Access and execution trust remain explicit.
- Primary panels are Explorer, Model, Canvas, Inspector, Console and Commands. Explorer combines physical files and virtual evaluated entities in one navigable hierarchy, with shared selection, queries, grouping and filtering. Model is for working geometry; Canvas is for composition. Inspector uses the shared CodeMirror editor for source text and JSON data, with JSON folding, clickable references and navigation history. A resource folder and its descriptor inspect the same data. Explicit Save validates drafts and writes to the owning source. Runtime provenance identifies and protects generated fields.
- Dockable panels, command discovery, contextual actions, shortcuts, configurable header commands and neutral visual language support a flexible, minimal workspace. Layout does not define project information.

### Scope and direction

- The complete environment may grow to integrate design, computation, documentation, research, project knowledge and coordination, including documents, correspondence, people, tasks and decisions where useful.
- It is not fundamentally a geometry kernel, CAD format, visual programming environment, BIM authoring system, document editor or project management platform; these are capabilities or possible extensions.
- Do not invent schemas for every future information category or introduce universal geometry, dynamic plugins, a graph database, permanent backend, internal revision database or cloud collaboration merely to anticipate future requirements.
- The original adoption target is a representative Arena façade workflow; the synthetic prototype demonstrates architecture, not real-project readiness. Project-specific algorithms belong in project definitions rather than general tools.

## HOW

### Application architecture

The six conceptual software elements are defined in the [glossary](GLOSSARY.md): Core, Tool, Data type, Command, Panel and Context.

- Core supplies workspace lifecycle, shared context/subscriptions, registration/discovery, command invocation, file abstraction, panel hosting and basic diagnostics. It must not depend on geometry engines, architectural schemas or renderers.
- Tools are the principal modular capability boundaries. A tool may contribute any combination of functionality, data types, commands and panels; none are mandatory. Explicit dependencies are normal, and static registration/ordinary modules suffice.
- Data types describe shared persistent or runtime contracts, not necessarily file formats. Avoid a general-purpose type system or mandatory framework.
- Commands have stable IDs, labels, input/result/error contracts and optional shortcut/availability metadata. UI-specific commands may require a browser; meaningful mutations and computation share operations. Transient high-frequency interactions need not each be commands.
- One Context per workspace holds shared runtime state. Panels consume relevant state and publish changes through commands or responsible tools; keep local interaction state local. Avoid circular imports and unrestricted cross-tool mutation.
- Logical tool boundaries include project/files, model/runtime, object/selection, engine/adapters/conversion, display, Canvas/Scene, query/assignment, source editing and diagnostics. Combine related responsibilities where cleaner; these do not prescribe one folder per tool.
- Current baseline: `src/core/commands.js` provides commands/context; `src/tools/project/` and `src/tools/model/` hold discovery, filesystem and computation functions; `src/app/` holds browser integration, orchestration, UI, presentation and project guidance migration. Tool registration and panel contributions are not yet fully modular; `main.js` and `panels.js` remain central. The intended architecture is not invalidated by this prototype arrangement.

### Project files and identity

Illustrative project structure (create only relevant resources):

```text
project/
  project.json
  workspace.json
  AGENTS.md
  .agents/
    skills/archbook/
    requests/
    results/
    work/
  models/
    reference/
      model.json
      geometry.3dm
    design/
      model.json
      properties.json
      main.js
      assignments.json
  canvases/
    panel-analysis/
      canvas.json
      main.js
      assets/
  exports/
    model-design.step
    model-design.objects.json
    canvas-panel-analysis.pdf
  documents/
  references/
```

- Root descriptor: schema version, stable project ID, name, units and up axis. Discover Model and Canvas packages by their `model.json` and `canvas.json` descriptors, not folder names or a duplicated catalogue. Each Canvas initially stores all authored layout, Views, Scenes and elements in its descriptor; code, assets and exports remain separate files. Migrate old View/Page resources rather than maintain competing systems.
- Stable resource IDs survive moves and renames; duplicate resources obtain new IDs. Use IDs for semantic references and paths for file access/imports. Project Model Object identity is `{ modelId, id }`. Report duplicate identities, invalid descriptors and unresolved references.
- Authored inputs resolve relative to their package descriptor and may use optional subfolders. Build results live in memory. The root `exports/` directory holds explicit deliverables and is outside resource discovery.
- Project access uses a user-selected permission-granted folder through a file adapter. Keep paths project-relative; external resources require explicit supported resolution. Git is optional.
- New projects and sample copies point to the [central project guide](ARCHBOOK.md). Use the active local app checkout first and GitHub when the checkout is unavailable. Project-specific instructions stay with the project. Guidance updates preserve custom instructions and report legacy files needing reconciliation. Ignore local requests, results and work directories.

### Computation contracts and execution

- Models and optional Canvas computational packages share source loading, parameters, inputs, execution, result publication and dependency/status tracking. Computations need not use a CAD kernel. Model inputs are named resource IDs; Canvas packages may consume several Models but only publish local results. Use ordinary JavaScript imports/exports between Modules.
- The Model source loader uses esbuild-wasm. Model and Canvas Modules share build arguments, reference helpers and optional parameter validation. The optional `computation` section in `canvas.json` uses an entry file reference, named Model inputs and the relevant build settings. Without an engine, the computation can use upstream records and publish display parts. Use `inputPreviews` for upstream display parts and `inputGeometry` for exact Object references when using a CAD engine.
- Use flat Object property maps with stable local IDs and preserve meaningful nested data such as provenance, material and appearance. Relationships are explicit reference-valued properties. [Project contracts](archbook-contracts.md#references) defines identifier escaping, target scope and file references. Native shapes stay in the owning worker, and display parts use typed arrays. Non-geometric records are valid.
- Authored Object properties are Model-owned `properties.json` entries keyed by stable local Object ID. Merge authored properties at publication, protect generated keys, and retain unmatched entries. Preserve exact geometry when property-only changes do not affect the originating computation and invalidate affected dependants. Inspector edits update the authored source draft.
- Explicit computational assignments remain available where a Model needs to interpret authored rules at a particular stage; use the common query/value logic and keep assignment sources intact. Ordinary manual tagging uses the general authored Object property mechanism, not a dedicated provider Model or separate assignment editor. Exact contract migration is part of the current implementation specification.
- Use source revisions, dependency versions and relevant scope/quality settings to skip unchanged computations and previews. Rebuild resolves needed dependencies; Build All evaluates only missing/outdated Models in dependency order; Force Rebuild bypasses reuse. Keep cancellation, stale-state checks and previous valid results on failure. Distinguish native computation from tessellation; changing preview quality may reuse native geometry.
- Reopen discovers files without automatic project-wide evaluation. Explicit Save, Rebuild and Export are separate operations. Opening a Canvas evaluates stale/missing dependencies and its computation, and relevant saved changes refresh open Canvases incrementally. Export uses valid evaluated results; it must not silently rebuild. Module-level caching and persistent computed caches are deferred.

### Geometry and interoperability

- Use the simplest precise geometry that represents the operation. Defer B-rep construction where curves, planes, points and derived topology suffice. See [CAD modelling notes](261130_cad-modelling.md).
- Current engines: SMLib WASM (primary initial Arena route) and Replicad/OpenCascade WASM. A linked Rhino .3dm is an authoritative external source. rhino3dm reads source GUIDs, layer paths, Object User Text and geometry. Archbook monitors the saved file with the same revision and dependency checks as other package inputs.
- SMLib computation uses millimetres. Rhino input converts supported source units to project units and rotates coordinates for Y-up projects. Legacy STEP companions must already use compatible project coordinates.
- Native shapes remain in their workers. Transfer common records and tessellation for display; do not serialise a complete CAD file simply to pass preview geometry.
- Current computational dependency exchange uses per-object STEP data (including across workers using the same engine), imported by the receiving engine. The model can restrict imported objects by input slot. This is a practical conversion route, not a universal native geometry format.
- Linked Rhino Models pass exact curves and supported trimmed NURBS sheets to SMLib in memory. Sheets retain the surface, 3D edges, UV trims, shared seam edges and loop orientation. Display parts are prepared independently. Existing descriptors with explicit STEP companions remain readable.
- Explicit STEP export writes one combined geometry file and one JSON sidecar per Model. The sidecar uses the STEP object names to associate geometry with Archbook records and includes a SHA-256 digest of the geometry file. Internal per-object dependency exchange stays in memory.
- Exports use `exports/model-<id>.step`, `exports/model-<id>.objects.json`, `exports/model-<id>.3dm` or `exports/canvas-<id>.<format>`, with IDs normalised for filenames. Scoped Model results, including results built from a scoped upstream Model, add `.evaluation` to the stem. Occupied destinations add a numeric suffix to the stem for the whole export.
- Object `layer` is a normal record property. Rhino reads and writes the layer path using `::` for nesting. The current STEP writer leaves layer data in the JSON sidecar.
- 3DM export writes supported B-reps and standalone curves into one Rhino 8 archive via OpenCascade. Object User Text flattens nested record keys with `__` and stores lists as JSON array strings. Face conversion supports planes, cylinders, cones, spheres, tori, and NURBS faces with valid trim topology. It preserves trim coordinates by using Rhino surfaces of revolution for the curved analytic faces and clamping periodic NURBS to their trimmed domains. Partial exports write to the usual path and report the exported count and each failed object's ID and reason. If every object fails, the existing file is preserved.
- USD-BRep and other interchange paths remain potential future capabilities. Validate conversion with representative trimmed surfaces, curves, topology, orientation, units, tolerance and downstream operations; publish supported scope instead of claiming universal interoperability.
- Longer-term exact exchange strategy, efficient native sharing and performance on real design packages are open implementation questions.

### Canvas and Scene contracts

- Canvas descriptor owns identifiable Views, Scenes, layout and manual graphical elements, plus optional computational definition. Views reference Scenes within that Canvas; a default Scene reference can serve its Views. Use stable local identities. No authored saved Views in the Model panel.
- Begin with renderer fallbacks and Object-owned material and appearance. Apply one ordered list of Scene query/set rules. An absent query matches all, and later matching rules win per property. Set the background with a match-all rule. Use one representation resolver and edit the Scene through the generic Inspector.
- One dependency-light query system supplies explicit Object references, property conditions, optional grouping and nested property paths; reuse it in Explorer, Scene rules, computational assignments and computations. Value assignment supports explicit values, group mappings and deterministic random colour as needed. List values replace, not implicitly merge. Preserve deterministic precedence for overlapping group membership. Cover visibility, locks, material, curves and edges without competing analysis-colouring paths. Scene rules may query local computed geometry.
- Authored Scene changes do not mutate Model Objects. Selection/highlighting and temporary interaction remain workspace state. A saved Canvas View uses explicit camera drafts; exports use saved authored definitions rather than transient selection. The working Model camera/Scene are remembered workspace state.
- Reuse a common display pipeline. Legends, charts, title blocks and tables are ordinary authored or generated graphical compositions, not special Scene mechanisms. Canvas computation can use effective representation to generate a legend as a group of text and shapes. Reusable project helpers are appropriate; keep project-specific semantics in project sources.
- Initial Canvas export may reuse existing raster View rendering and PDF text/PNG pipeline. Mark missing/stale inputs and do not silently export invalid results. Canvas builds publish local records and ordinary graphical elements (including embedded SVG) through the shared Canvas element contract. Records use the Model record contract and are available to local Scene queries under `modelId: "canvas:<canvas ID>"`. Elements have stable local identities and positions/dimensions in Canvas millimetres; groups may nest. Generated elements are read-only. Nested Canvas references and advanced vector projection remain deferred.

### Workspace and persistence

- Retain single-instance dockable/resizable panels and shared selection. Single-click selects for inspection; double-click activates a Model or Canvas. Model activation focuses the working 3D panel and isolates that Model's Objects without rebuilding or modifying authored information. Double-click a Canvas View to navigate it in place; authored camera changes require explicit Save.
- One Explorer extends the physical tree with clearly marked virtual Object/element branches under their owning resources. Share tree, icon, selection and query/filter/grouping behaviour; an all-Objects perspective is a view of the same information. Recognise folders by descriptors. Keep large collections responsive.
- One generic structured JSON editor renders nested objects, arrays, scalar values and references, supports typed add/edit/remove/reorder and navigation history, and switches to raw JSON/text. Providers supply minimal type/reference/editability metadata and write destinations. Show generated and authored Object attributes together with source/editability indicators; enforce write boundaries in both modes. Avoid specialised forms and duplicate property sections.
- Selecting a resource folder and its descriptor opens the same JSON draft. Select Objects, Scene entries or Canvas elements to inspect their data through the same editor. Object property changes write the owning Model's authored property map; multi-selection supports common authored edits. Use generic controls for type-specific values where useful, not a separate UI for every information type.
- Keep neutral styles in `src/app/theme.css`, consistent icons and focus/selection outlines. Provide header toolbar add/remove/reorder using registered commands. Use unit-aware compact numeric display (lengths normally 0.1 mm), retaining exact raw/source/runtime precision and appropriate tolerance, UV and vector formatting. Dock layout, working camera, working Scene and toolbar preferences travel in workspace state; theme is a browser preference.
- Resource and direct file editing share drafts. Save commits relevant source files explicitly; preserve drafts on failure/external conflict. Multi-file Save is not necessarily atomic. Rebuild and Export read saved files. Maintain the existing disk monitor and source revision checks.

### Agent interaction and execution

- The intended execution architecture is the running browser-only PWA as a shared command/computation/rendering host. Agents edit authoritative files directly and publish filesystem requests to that host; the agent does not need an Archbook runtime installation or a GUI-control bridge.
- A human grants folder access by opening the trusted project. Computation requires the project to be open in Archbook; authored edits can occur while closed. Pending requests can run on reopen. This is the stable current approach within HOW; independent execution can be reconsidered if future needs justify it.
- The original independent Node/CLI runtime was explicitly retired on 30 November 2026. Do not treat that old requirement as current. Preserve shared operation boundaries and browser-independent computational functions where useful, not a second implementation.
- Use the [project contracts](archbook-contracts.md) and [request protocol](archbook-requests.md) in the app repository. Agents use normal filesystem operations without a global CLI, API server or MCP.
- Agent writes complete UTF-8 JSON via temporary file then rename to a fresh lowercase UUID under .agents/requests/. Schema version 1 has ordered operations. The PWA preflights the batch, records running status before executing, refreshes sources and executes allowlisted operations using shared UI operations.
- Matching .agents/results/ records include status (running, succeeded, failed, interrupted), timestamps, step results, diagnostics, zero-based failure index and project-relative artifacts. A failed step stops the batch; previous effects may remain. Never automatically replay an interrupted request; inspect outputs before retrying with a new ID. Preserve request/result pairs while needed.
- Supported operations are project.inspect, model.rebuild, model.buildAll, model.inspect (bounded query), model.export (STEP/3DM), canvas.rebuild and canvas.export (PDF/PNG). Export results report the actual project-relative paths under `exports/`. Dependent operations belong in one ordered batch, since retained build results are workspace-local.
- Browser locks coordinate computation/request processing for the same project ID within an origin/browser profile; not a general multiuser concurrency system. Keep one workspace open for predictable build state. The monitor and result protocol avoid replay of completed/interrupted batches and retry result writes.
- Request publication can execute model source automatically; share project write access only with trusted agents and open only trusted projects. Opening a trusted project grants trust for explicit UI builds and file requests. Do not bypass filesystem permissions or treat source imports/workers as a security sandbox.
- The [archived request workflow](archive/261130_file-agent-workflow.md) records the design and native-folder verification. For implementation details consult `src/tools/project/request-queue.js`, `src/app/project-operations.js`, `src/app/project-monitor.js`.

### Distribution and verification

- Browser-only installable PWA, initially desktop Chromium (Chrome/Edge). No permanent application backend, normal-use Node installation or separate agent executable.
- Current build uses JavaScript, Vite, Three.js, CodeMirror, WASM engines, pdf-lib and ordinary HTML/CSS. Node and Playwright are development/test tooling only.
- Current development direction is a single private application repository containing the active development project under `projects/`. The project remains portable and independent at runtime. Use the local dev-server PWA; suspend public publishing. Preserve a stable manifest ID, scoped service worker and namespaced caches/storage.
- Keep useful small synthetic fixtures for development checks. Private project sources may be version-controlled only in the private repository; exclude them from distributable assets and public mirrors. Exclude disposable outputs; preserve pinned dependencies, license notices and corresponding source archives as applicable. See [dependency reference](archive/261130_dependencies.md) when changing packaging/dependencies.
- Prototype verification is proportional: use a quick representative workflow or focused check, including the active real project and a browser exercise for meaningful UI changes. Check geometry fidelity for changed geometry operations. Profile actual viewer bottlenecks and compare the same representative workflow before/after; avoid speculative engine changes, arbitrary FPS gates and elaborate acceptance reports. Report material limitations.
- Current synthetic verification, remaining acceptance gaps and superseded prototype requirements are recorded in [Prototype 01](specs/261130-1514_initial-prototype.md). The original [application definition](archive/261126_application-definition.md) preserves the workshop lineage and earlier Arena references; consult only for historical reasoning.
