# Archbook development

## Direction-specific development

- `dev/direction-2` is the integration baseline for the component-first direction. Branch specifications from it, target PRs to it, and return local checkouts to it after delivery. This overrides the shared development standard's default main-branch delivery. Keep `main` and `dev/direction-1` independent until the user explicitly selects a direction. Specs #73 and #80 were delivered on `dev/direction-2`.
- Treat `main`, `dev/direction-1` and `dev/direction-2` as permanent local and remote branches. Exclude them from branch cleanup. Deleting, renaming or rewriting one requires explicit authorization for that branch and operation.

## Production UX baseline (#80)

- [Spec #80](https://github.com/teodor-andonov/261126_archbook/issues/80) defines the production interaction baseline. Develop directly in Archbook and verify changes in the browser. #88 remains a deferred discussion.
- Retain the component-first core, both geometry engines, Canvas terminology, existing docking UI (including tabs/header controls), Three.js viewer and navigation, and current visual language. Five core panels: Browser, Inspector, Model, Canvas, Graph; Commands and Console are optional auxiliary dockable panels. Shared selection never implicitly changes visibility, navigation or evaluation; component selection targets outputs only. Inspector is the primary typed editor. No file browser, separate Library, raw JSON-first UX or manual Canvas authoring.
- Consolidate existing production controls/styles into shared UI components. Reuse or extend existing components before adding new generic controls; keep the living HTML/JS catalogue importing the actual production components and styles up to date. No separate mock implementation, new visual language or framework.
- Independent camera Views, Scenes with ordered Lenses, Browser Presets, declaration-backed authored properties and optional automatic evaluation are the intended direction. Current source/request contracts and #73 implementation details remain the technical migration baseline, not constraints that override #80. Reconcile contracts and operational guidance during implementation.
- Use the existing `projects/curved-facade/` for the precise CAD, analysis and Canvas workflow. Follow the [facade fixture guidance](docs/ARCHBOOK.md#curved-facade-study) when changing or verifying its geometry and drawings. Do not investigate, modify or migrate 4393. The existing UX lab is a historical reference only; do not continue or port its independent viewer, docking interface or styles.

## Component-first development

- Component projects use project-owned definitions and component instances; existing library folders are physical organisation, not a required Library UI. Follow the [component source and evaluation contract](docs/archbook-contracts.md#components) and [shared file requests](docs/archbook-requests.md). Existing Model and Canvas packages use the [legacy compatibility contracts](docs/archbook-contracts.md#models-and-modules).
- Use `projects/curved-facade/` as the primary component verification workflow. Preserve private 4393 project sources and use `tests/fixtures/legacy-canopy/` to verify legacy compatibility.
- Preserve source authoring parity, shared operations and project portability. Use ordinary JavaScript and shared query helpers in component definitions.

## Architecture

- Keep projects technically independent and portable, authored files authoritative and resource IDs stable across moves. The active development project is to live in this private checkout under `projects/` (see #42).
- Keep project-specific computational scripts in the owning project's library or legacy Model/Canvas package. Authored sources must work after moving the project to another folder or checkout.
- Keep geometry engines outside core and share operations across the UI and file requests. Use file adapters and explicit commands. Save, Evaluate (Rebuild for legacy packages), and Export are distinct. Evaluate missing or outdated dependencies in order and bypass reuse on force. Optional automatic evaluation after committed computational edits is scoped by #80.
- Keep the PWA browser-only. Point new projects and sample copies to [central Archbook project guidance](docs/ARCHBOOK.md). Update that guidance with file and command contract changes. Keep local requests, results and agent work in ignored subfolders of `.agents/`. Save explicit deliverables in the project-level `exports/` directory.
- Save authored changes explicitly from the editing panel. Preserve drafts on failures and external conflicts.
- Generated data is read-only. Edit authored sources and never rewrite manual properties or assignments during computation. In legacy projects, Models and Canvases are resources, and Views and Scenes belong to Canvases. Follow the effective-Object contract and shared query logic in Architecture and #42.
- Publish flat Object properties, use explicit references and keep Scene styling in ordered query/set Lenses. Follow the current [project contracts](docs/archbook-contracts.md) when changing descriptors, queries and computations.
- Keep panels single-instance and dockable. Follow #80 for Browser, Graph, Inspector, Model and Canvas interactions. Retain neutral UI in `src/app/theme.css`; reuse basic controls. Deliberate source editing may remain available, but raw CodeMirror/JSON is not the primary Inspector.
- Keep manifest ID unique/stable for the Pages path; scope worker and namespace caches/storage.

## Documentation

- Treat `docs/ARCHITECTURE.md` as intended reality (WHY motivation, WHAT functionality, HOW proposed realisation), specs as agreed increments, code/tests as actual reality.
- Search headings before reading; retrieve only relevant sections. Do not load full conceptual documents for orientation or recursively follow references. Use `docs/GLOSSARY.md` for terms and `docs/DECISIONS.md` for rationale.
- Before implementation, read the agreed task and its parent specification when applicable. Retrieve only relevant architecture, glossary and decision sections. Consult archived files only for relevant historical evidence. Record durable knowledge in canonical docs.
- Publish new specs directly as parent GitHub issues titled `YYMMDD-HHmm — Short title` (UTC creation timestamp, stable across revisions). Existing Markdown specs in `docs/specs/` remain historical snapshots or references; do not duplicate or maintain a separate live spec file. Use `YYMMDD_` for other supplementary docs/notes; exempt canonical and required filenames.

## Issue workflow

- Follow the [shared development standard](https://github.com/teodor-andonov/261130_skills/blob/main/docs/development.md), also packaged with `dev-go`. Use one category per issue (`spec`, `task`, `discussion` or `wishlist`) and keep relationships in issue bodies. Use ordered task checklists in specs, `Part of #N` in child tasks and a `Blocked by` section in each task. Use `owner/repo#N` across repositories. Use `Originated from` for related discussion and wishlist issues.
- Keep one parent spec in the primary repository and tasks in the repository they change. Follow the spec order and work on unblocked tasks. Close verified tasks after their commits are available on the specification branch and update the parent checklist. Close the spec after integrated delivery.

## Development and delivery

- This repository is private; public publishing is suspended. Do not publish or mirror private project sources or include them in distribution assets. Keep useful synthetic fixtures, exclude disposable outputs and preserve dependency notices and corresponding source.
- Use `npm run dev` and open the owning project folder in the local browser PWA. The original projects repository remains a historical safety copy. Keep the legacy canopy fixture in `tests/` and outside distribution assets.
- Use npm scripts dev, build, preview, test and verify:browser where relevant. Browser verification covers project creation, the curved facade and legacy package compatibility against the preview server or a supplied URL. Exclude private project assets from dist/. Private CI verifies builds without publishing.
- Use the existing checkouts without creating additional worktrees or clones for tasks. Checkpoint user changes separately. Use one persistent `spec/YYMMDD-HHmm_short-title` branch and one draft PR per affected repository. Use the same branch name across repositories and work sequentially. Keep unrelated work out of delivery.
- Verify agreed slices proportionally, including a representative browser check for meaningful UI changes. Verify integrated changes locally before merging. No Pages publishing or public release.
