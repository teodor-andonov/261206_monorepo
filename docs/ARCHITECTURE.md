# Architecture

## WHY

Consolidate independent development projects so they can share dependency installation, publication infrastructure and issue tracking while keeping their own release and runtime boundaries.

## WHAT

- `apps/` holds dated projects, including the launcher. Each project owns its source, dependencies and project-specific checks.
- `shared/` is for common resources. Add a workspace under `packages/` when multiple consumers justify a reusable library.
- `scripts/` holds repository automation written in Node.js.
- `apps/2611301342_skills/` contains the installable Codex skills and the shared development and documentation standards.
- The launcher owns a JSON catalog with explicit publication selection. The Testlab migration preserves gallery behavior, routes, PWA scopes and version/build provenance.
- The catalog assigns permanent four-digit IDs to apps. App-specific issue titles use these IDs as prefixes.

## HOW

- npm installs workspace dependencies from one root lockfile. Projects can use Vite where they need a build. Published applications run in the browser without a runtime backend.
- GitHub Actions assembles a static artifact from the selected projects and deploys it directly to GitHub Pages from this repository. Publishing is manual through the workflow on main; an explicit source branch input defaults to main. One complete site is live at a time; pushes and merges do not deploy. Workspace build caches and test receipts are keyed by app source, declared shared inputs, reachable npm lock records, internal dependency source and toolchain; actual shared build logic remains a global input. Each deployment assembles the full artifact and records its own commit.
- Testlab's install scope is `apps/`. Most apps run beneath it without an install manifest link. Doc Editor and Sketchnote each own a sibling URL prefix, their own manifest identity and a worker at that prefix. Gallery links to standalone apps open separately.
- The migration copies source snapshots without Git history. The monorepo issue tracker owns migration work and follow-up for migrated projects. See the [Testlab migration notes](261220_testlab-migration.md) and [Stage B notes](261221_stage-b-migration.md) for source retention and deployment decisions.
