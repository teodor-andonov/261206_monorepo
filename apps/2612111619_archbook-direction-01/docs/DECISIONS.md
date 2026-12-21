# Decisions

Consequential decisions and their rationale, maintained while relevant. Search headings to discover relevant records; Git preserves superseded history.

## D001 — Project independent of application

A Project is the persistent information repository, not a copy of the application checkout or an application-owned database. Separate lifecycles permit independent distribution, portability and ordinary human/agent file access. Git is optional.

## D002 — File-first, source-first authority

Authored files are authoritative and readable where practical. This preserves design intent and enables external editing, inspection and reproducibility without relying on hidden app state or a hosted service. Browser caches are not project authority.

## D003 — Stable resource identity

Use IDs independent of paths and names, discover resources from the filesystem and local descriptors. This supports moving/renaming packages without breaking semantic references and avoids maintaining a duplicate authoritative catalogue. Report ambiguous IDs.

## D004 — Modular tools and one shared context

Use Tools with explicit dependencies and one Context per workspace rather than manually wired panels or app-level visual graphs. Common data contracts allow capabilities to cooperate without direct UI coupling. Static registration suffices; no speculative plugin framework.

## D005 — Command-first operations

Named commands and shared underlying operations serve UI, keyboard and external invocation. This avoids separate implementations for different interaction surfaces and keeps meaningful effects explicit. Transient local interactions need not be public commands.

## D006 — Source, runtime and output are distinct

Persist authored information, retain evaluated information as disposable runtime state, and explicitly generate outputs. An export cannot reconstruct computational design intent. Rebuild and export remain separate so stale data and expensive work are not hidden.

## D007 — Engine-independent information

Use common model/object records and explicit geometry adapters rather than choosing a universal native geometry representation or format. Independent engines can contribute to the same selection, inspection and presentation workflow while retaining their own modelling semantics.

## D008 — Native geometry is not display geometry

Retain precise native geometry with its owning runtime and transfer display parts for visualisation. Exact dependencies use STEP exchange between computed Models or in-memory geometry from a linked Rhino Model. Rhino input preserves supported curve and trim topology for SMLib.

## D009 — Linked representations (resource structure superseded by D015)

Saved views describe model representations; pages reference views rather than embedding disconnected screenshots as their canonical source. This maintains the connection from design information to communication, while explicit exports serve snapshot deliverables.

## D010 — Browser-only local-first distribution

Use an installable static PWA and authorised project folders, rather than a permanent application backend or required desktop installation. The goal is direct local work and simple distribution; Node and automated browser tooling remain development/test dependencies.

## D011 — File requests replace independent runtime

Use the open PWA as the shared computation and rendering host. Agents edit project files and submit ordered JSON requests, read structured results and inspect artifacts. This removes the independently distributed Node/CLI runtime and its setup burden while preserving direct source access and shared operations. Computation now depends on an open authorised workspace; the request can wait while closed. The decision was implemented in commits [16755c3](https://github.com/teodor-andonov/261126_archbook/commit/16755c38d7dc886d780c956e0284bf3d4f1d879b) and [d3b1552](https://github.com/teodor-andonov/261126_archbook/commit/d3b155266a67cefdae42a043136c840ac96a688b) and confirmed as intended architecture. It remains a HOW decision that can be reconsidered if requirements change.

Developer mode uses the same open-project browser host and commands while allowing local changes to application source. Testing and iterating on application changes in a checkout requires no PWA release.

## D012 — Authored autosave with conflict protection (superseded by D014)

Autosave edits to source, parameters, assignments, views and pages instead of a separate manual-save lifecycle. Preserve drafts on write failure or external conflict; disk changes do not silently overwrite unsaved work. This supports a continuously shared project folder.

## D013 — Dependency-aware Rebuild (refined by D020)

Rebuild resolves necessary upstream models by default; Build All runs dependency order. Do not require a separate Rebuild with Dependencies or Remesh command. This keeps the execution workflow simple while preserving separate computation/preview internally and explicit export.

## D014 — Explicit Save and a project default View (default View superseded by D015; Save retained)

Save is an explicit editing-panel action. Drafts survive panel changes, failed writes and external conflicts. Rebuild and export read saved files. The Model Editor uses a saved View selected by project ID reference and keeps ordinary navigation and temporary visibility local. The Inspector exposes its View properties when no object is selected.


## D015 — Models and Canvases as resources (2026-12-08)

Replace independent View/Page resources with Canvas-owned Views and Scenes. A 2D Canvas has optional bounds, millimetre coordinates and a single authored descriptor; Views own cameras, framing, scale and spatial annotations and reference Scenes. Reuse within a Canvas; copy independently across Canvases. Keep one remembered working camera/Scene in the Model panel, not a saved View picker. This simplifies architectural composition while preserving live model representations. Nested Canvas references are deferred.

## D016 — Object and Scene representation (refined by D025)

Object material owns colour and opacity. Scene Defaults fill missing properties; ordered Scene Overrides replace specified properties. No separate View appearance or overlapping analysis/filter/lock mechanisms. Later matching overrides win per property. One query and value-assignment mechanism supports explicit references, property selection, grouping and grouped values across Scenes, Model Assignments, Explorers and computations. This reduces duplicated logic and makes effective appearance predictable.

## D017 — Authored assignments, evaluated Objects (superseded in part by D024)

All published computational Object properties are read-only results. Parameters and Assignments are authored inputs; the Model interprets them. Editing through an Object edits source, not runtime. Do not automatically rewrite assignments or transfer missing targets; retain unmatched entries. Use native JS records, embedded materials and optional input/presentation metadata rather than mandatory output schemas. Separate geometry and tag-enrichment stages where useful. More general property maps and referenced entity storage are future work.

## D018 — One optional computational package per Canvas (refined by D027)

Reuse the Model computation infrastructure and ordinary Modules. Canvas computation can consume Models and generate local geometry, data and SVG, including non-CAD computation. Models never depend on Canvas results. Generated elements are read-only; Canvas recompute is explicit while ordinary Views update from Model results. This supports self-contained analyses without independent Compute sub-resources or premature graphical editing complexity.

## D019 — Physical Explorer and contextual Inspector (superseded by D026)

Keep Project and Object Explorers distinct (source versus evaluated information), sharing tree components. Resource descriptors identify smart physical folders. Single-click inspects; double-click activates, isolating Models in the working Scene. Consolidate parameter and source editors into the dockable Inspector and View/Page composition into Canvas. Use a generic Property Editor with provider-supplied metadata and shared resource/file drafts. Save and Rebuild remain explicit and separate.

## D020 — Incremental resource evaluation

Rebuild and Build All skip fresh results; evaluate missing or outdated resources and necessary dependencies, reuse native geometry where valid and avoid unnecessary preview work. Force Rebuild is separate. Whole-resource caching first; module caching and deeper scheduling are deferred.

## D021 — Lean prototype delivery

Work in independently usable vertical slices. Keep implementation tickets brief with observable acceptance criteria and dependencies only where useful. Discussion tickets resolve questions; wishlist tickets are not implementation instructions. General work belongs in the app repository, project-specific changes in the owning project repository. Verify proportionally with focused checks, not production-grade test or reporting requirements.

## D022 — Central Archbook project guidance

Maintain general project contracts, file requests and CAD guidance in the app repository. Project `AGENTS.md` points agents to the active local app checkout first and GitHub when the checkout is unavailable. This keeps guidance aligned with contracts during combined development and avoids maintaining per-project copies. Keep project-specific knowledge with its authored files. Reconsider version-matched project bundles when the contracts stabilise.

## D023 — Integrated private development (2026-12-09)

> The current monorepo publishes 4393 as a bundled demo. See [monorepo decision D013](../../../docs/DECISIONS.md#d013---bundle-4393-with-the-archbook-demos) for the current publication policy.

Consolidate the application and active 4393 development project into one private repository, with the project under projects/. Preserve independent project identity, portability and ordinary folder access (D001). Use the local development PWA and suspend public publishing. Retain synthetic fixtures where useful; never include private project assets in public distribution. Keep the previous private checkout intact until migration is verified.

## D024 — Universal authored Object properties (2026-12-09)

Every Model supports independent authored attributes keyed by stable Object ID. Keep generated values read-only and authored values separate at source; expose one effective record to consumers and one property tree with editability/source indicators. Inspector edits update the owning Model's authored JSON, including arbitrary typed values and multi-value tags. Preserve unmatched entries, reject generated-key collisions, and avoid geometry regeneration for property-only changes unless explicitly required. Ordinary tagging does not warrant a separate enrichment Model; computational assignments remain useful for explicit procedures. Refines D017.

## D025 — Direct Scene editing (refined by D028)

Retain defaults and one ordered query/set rule mechanism, with multiple properties per rule and later matches winning per property. Edit the Scene through the shared JSON editor; no dedicated override forms or mandatory styling commands. Legends are Canvas compositions, not part of the Scene contract. Refines D016.

## D026 — One Explorer and one JSON Inspector (2026-12-09, Inspector refined by D029)

Extend the physical tree with clearly distinguished virtual entities under their owning resources; share selection, navigation, queries, filtering and grouping. Resource folder and descriptor inspect the same data. One structured JSON editor (with raw mode) supports typed values, add/remove/reorder, references, back/forward and shared drafts. Generated fields remain read-only in both modes; avoid duplicate property panels. Prefer minimal, general interaction mechanisms over special cases. Supersedes D019; retains D014 explicit Save.

## D027 — Composable graphical elements and automatic Canvas evaluation (2026-12-09)

Use ordinary SVG-like elements and nested groups; introduce specialised elements only for distinct behaviour such as live Views. Authored and generated elements share types and rendering while generated elements remain read-only. Legends, charts and tables are compositions of ordinary elements. Opening a computational Canvas evaluates missing/stale dependencies; relevant saved changes refresh open Canvases incrementally, without rebuilding for layout or camera-only edits. Preserve explicit Export and one optional computational package per Canvas. Refines D018.

Agreed delivery increment: [Core consolidation #42](https://github.com/teodor-andonov/261126_archbook/issues/42). These decisions define intended direction, not completed implementation.

## D028 — Flat Object properties, explicit references and ordered Scene rules (2026-12-10)

Publish Object properties in one flat map with meaningful nested values. Keep separate Model-owned authored property files and protect generated keys. Carry references as explicit JSON values and resolve them by stable identity in the relevant Project or Canvas. Use scoped paths for files. Keep Canvas layout, Views, Scenes and computation as distinct parts of the descriptor. Use one ordered Scene rule list with an optional query per rule and preserve executable parameter validation in computation Modules. Refines D024 and D025. [Data-contract simplification #66](https://github.com/teodor-andonov/261126_archbook/issues/66).

## D029 — Shared CodeMirror editing (2026-12-10)

Use one code editor for authored text files and contextual JSON. Make explicit references navigable using the project resolver, and derive property provenance from the evaluated data and its authored source. Retain the JSON draft until Save validates and persists the owning source. Reload and Discard changes operate on the active editor draft. Refines D026. [Inspector editing #67](https://github.com/teodor-andonov/261126_archbook/issues/67).
