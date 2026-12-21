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

### Foundational project contracts

- Project-first: project information exists independently of the application, can be moved, copied, backed up and versioned.
- Source-first and text-first: accessible authored files are authoritative; design intent, logic, parameters, properties and relationships are readable text/code wherever practical. Binary inputs and assets remain legitimate.
- Agent-native and edit parity: humans and agents independently navigate, understand and author the same project sources. Every persistent UI authoring edit has an equivalent source-file edit; meaningful non-authoring operations are available through shared commands.
- The app is an interface, evaluation engine and editor, not an exclusive owner of information. No essential authored project information is hidden in app state or caches.
- Local-first: no mandatory cloud service, permanent backend or application database.
- Explicit dependencies and reproducible results: computation can be reconstructed from source and declared inputs. Runtime and exports are distinct from source.
- Traceability and stable references where needed: inspect originating source, computation, relationships and input/output information. Do not infer global object identity across operations.
- Engine-independent: keep common design information and geometry-specific representations distinct; external CAD tools and files are legitimate parts of the workflow.
- Minimalism: prefer ordinary code, direct implementations, consistent interactions and abstractions justified by actual use. Do not let a chosen serialization format dictate the design abstraction.

## WHAT

### Component-first architectural design

Archbook is a local-first computational architectural design workspace. Designers compose and configure high-level computational components, inspect their intermediate and final information, and communicate it through generated representations. Agents implement and change ordinary source code directly.

- A Project is an independent repository of authored definitions, configured components, references, assets and saved views. The project is not an app-owned database.
- A Component Definition is a reusable ordinary-code computation with declared input roles, parameters, output expectations and intended behaviour. A Component Instance (Component in the UI) owns its configuration, connections and evaluated results; its logic may be shared.
- Definitions live in the project, including optional editable starter definitions copied on project creation. Available definitions may exist without graph instances; adding to Graph instantiates one and removing an instance retains its definition. No separate Library domain or panel. Duplicate linked shares a definition; Duplicate independent and Make independent copy it. Shared source edits affect linked instances, not their configurations. Explicit deletion of a definition checks references.
- A Component can be planned before implementation. Describe its intent, interface and expected results, connect it in the graph and implement it later by ordinary source edits. Missing implementations block dependent evaluation; they never imply valid results.
- A computational connection passes a collection through an explicitly declared input role. Inputs and outputs are native inspectable sections of components, not obligatory extra nodes. Multiple sources can be distinguished by named input roles. An input can independently filter/group/sort the received collection without changing other consumers.
- Ordinary code, loops, conditions and helper modules implement internal operations. The application does not abstract individual programming statements into nodes.

### Architectural objects and collections

- An Object is an identifiable entity with properties, relationships and optional geometry. Geometry, analytical records, graphical compositions and other project-defined information participate in the same computational abstraction.
- Components publish their own results. Scripts may copy properties and explicitly record relationships to upstream results; the application does not infer shared identity, inheritance or mutation across components. Stable local result references are retained where definition-declared authored properties and relationships require them.
- A Collection contains objects and may contain sub-collections (groups). Project-defined properties such as type can be used to organise them. No mandatory BIM taxonomy, object class/type hierarchy or automatic type-instance inheritance.
- Stream describes the flow of a collection between components, not a requirement for asynchronous streaming. Prefer in-memory transfer and precise geometry where needed; do not serialise disk deliverables merely to pass information.
- Query operations filter, group and sort collections, and are reused for input/output configuration, browsing, presentation and export. Start with ordinary JavaScript and lightweight helpers, not a custom language.
- The architectural model is a meaningful selection of project information, not a separate mandatory owning Model package. All evaluated information remains accessible through Browser Presets, which save query and organisation settings. Scene inclusion and temporary visibility are separate from browsing.

### Workspace and shared interaction

- Five core single-instance dockable, resizable and repositionable panels: Browser (Project Browser), Inspector, Model, Canvas, Graph. Commands and Console are optional auxiliary dockable panels. The current visual language is retained; use consistent simple reusable trees, property editors, query controls, reference selectors, context menus, toolbar and command palette. No dedicated file browser or Library UI, no inline configuration forms.
- Browser has All, Model, Canvases, Components, Views and Scenes perspectives over the same project information. Browse entities and collections through compact trees with expand/collapse, search, filters, grouping, sorting and displayed properties. Named Browser Presets are independently saved configurations, not camera Views. Available component definitions and configured instances are both discoverable. Schedules and Materials as independent entities are deferred.
- Inspector is the primary contextual property editor; shared typed controls, meaningful labels and units, validation, explicit read-only fields, source navigation as needed. No raw JSON-first workflow. Graph nodes are compact, auto-arranged in clear dependency stages, with free pan/zoom, fit, smooth connections and upstream-only emphasis on selection. A component has an explicit Isolate action beside its contextual menu; double-click does not isolate. All configuration editing is in Inspector.
- Single-click selects, double-click opens/activates, right-click exposes contextual operations. Tree disclosures and action controls do not implicitly select or open. Component selection targets its outputs only while Inspector shows configuration; input selection explicitly targets received collection. Groups select their objects, objects and Canvas elements select individually. Shared selection across panels never implicitly changes visibility, camera, active Canvas, source or evaluation.
- Hide/Show, Isolate, Exit isolation, Show all, Frame selection and Evaluate are distinct shared operations. Isolate temporarily displays selection and restores previous visibility on exit; frame moves camera only. No competing viewing modes for selected/all/input/output. Browsing or querying alone does not change visibility.
- Direct geometric editing is deferred. External CAD references remain valid authored inputs; export can be edited externally without modifying the originating computation automatically.

### Evaluation and authored properties

- Definitions declare available editable properties and defaults, including supported per-object/element properties. Configured values live in the authored source of the owning instance. Both geometry and graphical results follow this contract; no separate generated-output override layer. Generated results remain read-only. Do not arbitrarily rewrite JS. Shared logic changes affect linked instances; local property edits affect only their instance.
- Explicit Save, Evaluate and Export remain separate; drafts survive failures and external conflicts. Presentation-only changes give immediate feedback without unnecessary geometry evaluation. Temporary navigation/visibility is never silently saved.
- Manual Evaluate resolves required stale/missing prerequisites but not downstream components; Evaluate All and Force retain dependency-aware semantics. An automatic evaluation toggle optionally evaluates the affected downstream chain after committed computational edits; off means invalidate only. Retain previous valid results with honest stale/error/blocked status; selection, preview, opening a Canvas and export do not trigger evaluation.

### Independent View, Scene and Canvas

- A View is a reusable camera definition: position, target, up/orientation, projection, perspective field of view, orthographic extent and optional clipping/crop. No object query, appearance or Scene ownership.
- A Scene is a reusable representation definition: object inclusion/visibility, appearance defaults, environment and ordered Lenses. A Lens is an individual named, optionally enabled query/set rule targeting property matches or explicit object references. Later enabled matching Lenses win per property. Fixed values, categorical mappings and numerical ranges/gradients visualise properties; counts and legends reuse the same mapping. Analysis computes properties; Lenses visualise them. Use the same visual query controls as Browser and component inputs/outputs.
- Model is a representation using a View and a Scene, just like a representation on a Canvas. Automatically create defaults if absent and allow designation of independent saved defaults. Navigation, isolation and exploratory appearance changes are temporary working state; save/update or save as new explicitly. Saved changes propagate to referencing representations; temporary changes do not.
- A Canvas is a generated graphical composition with identifiable elements, optionally including representations referencing independent Views and Scenes. Placement, dimensions and paper scale are element properties. No duplicate embedded camera/Scene definitions in the new component model. Canvas is a pure generated composition viewer: select elements and edit declared authored properties through Inspector only; manual creation, drag/resize and freeform graphical authoring deferred.
- Explicit export of selected/query-defined geometry membership, with grouping/properties where supported, and ready bounded Canvases to PDF/PNG. Export is not determined by camera frustum and does not implicitly evaluate. Preserve exact native CAD geometry where supported, distinct from tessellation.
- Notebook is a separate application. Potential interoperability is deferred.

### Scope and workflow

The immediate goal is a usable architectural computational design workflow, not full direct CAD modelling, fine-grained visual programming, a BIM catalogue or a universal data format. The designer can compose a system with planned components, hand the readable project to an external agent, implement, evaluate, inspect, adjust, present and export. Long-term architectural information ambitions remain broader than geometry.

The current delivery increment is [#80](https://github.com/teodor-andonov/261126_archbook/issues/80), retaining the core of #73 but redesigning interaction from a clean slate. Develop the existing small curved facade (distinct top/bottom curves, three floors and six bays) into precise CAD geometry, meaningful analysis and architectural Canvases. The tagged 4393 project is available alongside the synthetic demo. Retain both SMLib and Replicad; use SMLib for the demo where appropriate. Component version management, advanced graph layouts, custom query languages and Notebook integration are deferred.

## HOW

### Interaction redesign delivery (#80)

Develop the five-panel interaction model directly in the existing application through substantial vertical slices. The standalone UX lab is discontinued; its interaction examples remain historical reference only, not production code or visual target. Preserve working docking UI, Three.js renderer and navigation, original visual language and source/runtime infrastructure. Consolidate the actual production controls into shared UI components and a living HTML/JS catalogue importing the same code/styles; use or extend existing components for new UI and maintain catalogue examples. Verify each slice against the real facade workflow and obtain integrated user acceptance before merge. Preserve explicit save safeguards and introduce declared property editing, independent Views/Scenes, Lenses and automatic evaluation. Both geometry engines remain supported; precise SMLib demo geometry is distinct from display parts. Prefer the simplest practical migration.

### Historical #73 implementation baseline

#73 established the component-first source and evaluation model. #80 retains that core and introduces the five-panel workspace, Browser presets, independent Views and Scenes, declaration-backed editing and optional automatic evaluation. Source compatibility for earlier component descriptors and legacy packages is described in the project contracts.

### Agreed realisation boundaries

Retain the browser-only PWA, existing geometry adapters where suitable, explicit authored saves, source-conflict protection, shared command operations and authorised local project folders. Use project-owned ordinary JavaScript definitions with explicit interfaces and dependencies. The implementation agent chooses concise source representations and engine/storage details consistent with the foundational contracts; a JSON or pure JS Canvas format is not mandated. Use lightweight native JS querying and deterministic dependency-depth layout initially. Keep project-specific algorithms and starter definitions in project sources. Preserve exact native geometry where practical, with existing conversions as necessary. Keep exports explicit and project-local.

### Component workflow in the application

Graph presents component nodes and named ports. Inspector edits instance configuration and declaration-backed result properties through explicit source drafts. Browser shows instances, available definitions, Objects, collections and Canvases, with saved presets backed by the shared collection query. Selection projects the chosen target into the Model preview and preserves working visibility. Canvas opens drawings published by a component.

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

The root project descriptor owns the stable project ID, units, up axis, independent Views and Scenes, and Browser presets. Keep instances in `components/`, shared definitions and JavaScript in `library/`, and reference assets in `references/`. Component IDs come from instance filenames. Result IDs are local to the producing component and should remain stable for references and authored properties. The [project contract](archbook-contracts.md) specifies source paths, identifiers and reference encoding.

The file adapter works on the user-selected folder. New projects copy editable starter definitions and references. Guidance points to the active checkout's project guide. Keep requests, results and local work under ignored `.agents/` subfolders, and write explicit deliverables to `exports/`. The optional `workspace.json` holds layout, camera, working Scene and toolbar preferences.

### Computation and geometry

Definitions export ordinary JavaScript. The browser reads saved sources, bundles project-local modules and evaluates in a worker. Source and dependency changes invalidate affected results. Evaluation resolves upstream prerequisites and preserves previous valid results with stale or error status. Component workers pass collections in memory, including optional typed-array preview parts.

Definitions can opt into exact Rhino import and publish native SMLib shapes alongside separate display tessellation. Filtered input collections carry only the relevant native snapshots in memory. The curved facade uses this path from imported NURBS curves through the ruled host, panels and framing. CAD export uses published native geometry in supported STEP and 3DM conversions and carries query grouping and Object properties. The [component contract](archbook-contracts.md#components) covers shape passage, conversion and preview export limits.

### Workspace and drawings

The five panels remain single-instance and dockable. Graph handles connections and selection. Typed Inspector controls edit authorised component fields and support provenance navigation. Deliberate source edits use the shared draft mechanism. Save, Evaluate and Export have separate effects. Failed saves and external conflicts preserve drafts.

A generated Canvas has stable local IDs for representations and graphical elements. Representations combine evaluated Objects with independent project Views and Scenes. Later enabled matching Lenses win per property. Values edited through Inspector belong to the producing instance and take effect after evaluation. Ready, bounded drawings export as raster PDF and PNG through the shared renderer. Working cameras, selection and visibility are workspace interaction state.

### Legacy package compatibility

Existing Model and Canvas descriptors retain their source and command contracts. A Model can publish native geometry with independently authored Object properties. A saved Canvas owns its Views, Scenes and optional computation. Opening a saved Canvas can evaluate missing or stale dependencies. Generated component drawings use explicit evaluation. The shared Inspector, Viewer, Canvas and geometry adapters keep the legacy workflow available in projects with existing packages.

The legacy canopy test fixture checks rebuild, properties, authoring and exact exchange. 4393 remains on its existing packages and project-local inputs. Archbook provides no automatic component migration. The [legacy contracts](archbook-contracts.md#models-and-modules) describe package handling. Earlier design choices and their rationale remain in [Decisions](DECISIONS.md).

### Agent interaction and execution

- The intended execution architecture is the running browser-only PWA as a shared command/computation/rendering host. Agents edit authoritative files directly and publish filesystem requests to that host; the agent does not need an Archbook runtime installation or a GUI-control bridge.
- A human grants folder access by opening the trusted project. Computation requires the project to be open in Archbook; authored edits can occur while closed. Pending requests can run on reopen. This is the stable current approach within HOW; independent execution can be reconsidered if future needs justify it.
- The original independent Node/CLI runtime was explicitly retired on 30 November 2026. Do not treat that old requirement as current. Preserve shared operation boundaries and browser-independent computational functions where useful, not a second implementation.
- Use the [project contracts](archbook-contracts.md) and [request protocol](archbook-requests.md) in the app repository. Agents use normal filesystem operations without a global CLI, API server or MCP.
- Agent writes complete UTF-8 JSON via temporary file then rename to a fresh lowercase UUID under .agents/requests/. Schema version 1 has ordered operations. The PWA preflights the batch, records running status before executing, refreshes sources and executes allowlisted operations using shared UI operations.
- Matching .agents/results/ records include status (running, succeeded, failed, interrupted), timestamps, step results, diagnostics, zero-based failure index and project-relative artifacts. A failed step stops the batch; previous effects may remain. Never automatically replay an interrupted request; inspect outputs before retrying with a new ID. Preserve request/result pairs while needed.
- The [request contract](archbook-requests.md#commands) lists component evaluation, inspection and export, project inspection, and commands for legacy packages. Export results report the project-relative paths under `exports/`. Put dependent operations in one ordered batch because evaluated results are workspace-local.
- Browser locks coordinate computation/request processing for the same project ID within an origin/browser profile; not a general multiuser concurrency system. Keep one workspace open for predictable build state. The monitor and result protocol avoid replay of completed/interrupted batches and retry result writes.
- Request publication can execute project source automatically; share project write access only with trusted agents and open only trusted projects. Opening a trusted project grants trust for explicit UI builds and file requests. Do not bypass filesystem permissions or treat source imports/workers as a security sandbox.
- The [archived request workflow](archive/261130_file-agent-workflow.md) records the design and native-folder verification. For implementation details consult `src/tools/project/request-queue.js`, `src/app/project-operations.js`, `src/app/project-monitor.js`.

### Distribution and verification

- Browser-only installable PWA, initially desktop Chromium (Chrome/Edge). No permanent application backend, normal-use Node installation or separate agent executable.
- Current build uses JavaScript, Vite, Three.js, CodeMirror, WASM engines, pdf-lib and ordinary HTML/CSS. Node and Playwright are development/test tooling only.
- Current development direction is a single private application repository containing the active development project under `projects/`. The project remains portable and independent at runtime. Use the local dev-server PWA; suspend public publishing. Preserve a stable manifest ID, scoped service worker and namespaced caches/storage.
- Keep useful small synthetic fixtures for development checks. Private project sources may be version-controlled only in the private repository; exclude them from distributable assets and public mirrors. Exclude disposable outputs; preserve pinned dependencies, license notices and corresponding source archives as applicable. See [dependency reference](archive/261130_dependencies.md) when changing packaging/dependencies.
- Verify component changes on the curved facade and legacy compatibility with the test fixture. Check geometry fidelity for changed geometry operations. Profile viewer bottlenecks with the same representative workflow before and after the change. Report material limitations.
- The [initial prototype record](specs/261130-1514_initial-prototype.md) and [original application definition](archive/261126_application-definition.md) preserve the workshop lineage and superseded prototype requirements.
