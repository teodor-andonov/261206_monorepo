# Architecture

## WHY

Consolidate independent development projects so they can share dependency installation, publication infrastructure and issue tracking while keeping their own release and runtime boundaries.

## WHAT

- `projects/` holds dated projects, including the launcher. Each project owns its source, dependencies and project-specific checks.
- `shared/` is for common resources. Add a workspace under `packages/` when multiple consumers justify a reusable library.
- `scripts/` holds repository automation written in Node.js.
- The launcher will own a JSON catalog with explicit publication selection. The Testlab migration preserves gallery behavior, routes, PWA scopes and version/build provenance.

## HOW

- npm installs workspace dependencies from one root lockfile. Projects can use Vite where they need a build. Published applications run in the browser without a runtime backend.
- GitHub Actions will assemble a static artifact from the selected projects and deploy it directly to GitHub Pages from this repository. The [Testlab migration notes](261220_testlab-migration.md) describe the imported snapshot and workspace dependency layout.
- The migration copies source snapshots without Git history and keeps the original repositories and deployments in place. Stage A starts with Testlab.
