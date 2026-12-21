# Archbook development

## Architecture

- Keep projects technically independent and portable, authored files authoritative and resource IDs stable across moves. The active development project is to live in this private checkout under `projects/` (see #42).
- Keep project-specific computational scripts in the owning project's Model or Canvas package. The package is the authoritative source and must run after moving the project to another folder or checkout.
- Keep geometry engines outside core; share project/computation operations across the UI and file requests. Use file adapters and explicit commands; separate Rebuild from Export. Rebuild/Build All evaluate missing or outdated resources in dependency order; Force Rebuild bypasses reuse.
- Keep the PWA browser-only. Point new projects and sample copies to [central Archbook project guidance](docs/ARCHBOOK.md). Update that guidance with file and command contract changes. Keep local requests, results and agent work in ignored subfolders of `.agents/`. Save explicit deliverables in the project-level `exports/` directory.
- Save authored changes explicitly from the editing panel. Preserve drafts on failures and external conflicts.
- Models and Canvases are resources; Views and Scenes belong to Canvases. Generated data is read-only; edit authored sources and never rewrite manual properties/assignments during computation. Follow the intended effective-Object contract and shared query logic in Architecture and #42.
- Publish flat Object properties, use explicit references and keep Scene styling in ordered query/set rules. Follow the current [project contracts](docs/archbook-contracts.md) when changing descriptors, queries and computations.
- Keep panels single-instance and dockable. Use one Explorer for physical files and evaluated entities, and the shared CodeMirror editor in the Inspector. Model is the working 3D panel; Canvas is composition. Minimise special cases and keep neutral UI in `src/app/theme.css`.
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
- One private checkout owns application and active 4393 development project. Use `npm run dev` and open `projects/261126_4393-main-facade_01/` in the local browser PWA. The original projects repository remains a historical safety copy; do not edit it as part of development here. The linked Rhino file supplies the exact facade inputs. Retain `projects/canopy-study/` as a synthetic verification fixture.
- Use npm scripts dev, build, preview, test and verify:browser where relevant. The browser verification script runs one integrated sample-project workflow against the preview server (or a supplied URL); the old --explorer flag is an alias. Exclude private project assets from dist/; private CI verifies builds without publishing.
- Use the existing checkouts without creating additional worktrees or clones for tasks. Checkpoint user changes separately. Use one persistent `spec/YYMMDD-HHmm_short-title` branch and one draft PR per affected repository. Use the same branch name across repositories and work sequentially. Keep unrelated work out of delivery.
- Verify agreed slices proportionally, including a representative browser check for meaningful UI changes. Prefer the real 4393 workflow and focused checks; avoid elaborate test/report requirements. Verify integrated changes locally before merging. No Pages publishing or public release.
