# Architecture

## WHY

Consolidate independent development projects so they can share dependency installation, publication infrastructure and issue tracking while keeping their own release and runtime boundaries.

## WHAT

- `projects/` holds dated projects, including the launcher. Each project owns its source, dependencies and project-specific checks.
- `shared/` is for common resources. Add a workspace under `packages/` when multiple consumers justify a reusable library.
- `scripts/` holds repository automation written in Node.js.
- The launcher owns a JSON catalog with explicit publication selection. The Testlab migration preserves gallery behavior, routes, PWA scopes and version/build provenance.

## HOW

- npm installs workspace dependencies from one root lockfile. Projects can use Vite where they need a build. Published applications run in the browser without a runtime backend.
- GitHub Actions assembles a static artifact from the selected projects and deploys it directly to GitHub Pages from this repository. Workspace build caches and test receipts are keyed by inputs and toolchain. Each deployment assembles the full artifact and records its own commit.
- The migration copies source snapshots without Git history and keeps the original repositories and deployments in place. The monorepo issue tracker owns migration work and follow-up for migrated projects. See the [Testlab migration notes](261220_testlab-migration.md) for Stage A and [Decisions](DECISIONS.md) for rationale.
