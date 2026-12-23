# Development monorepo

Independent browser projects with a shared npm install. [Apps](apps/) contains the Testlab prototypes, the unified launcher, and static demos. Run `npm run dev --workspace @monorepo/testlab` to open the [Testlab gallery](apps/2611142042_testlab/README.md) locally.

## Development

Use Node.js 26 with npm to match the Pages workflow. Run these commands from the repository root.

With npm 12, review dependency lifecycle scripts using `npm install-scripts ls`. The root package explicitly denies esbuild, @parcel/watcher and core-js scripts: locked platform binaries cover supported Windows/Linux installations, and the core-js postinstall message is not required. This avoids running unnecessary scripts while keeping npm audit enabled. If a platform lacks a prebuilt binary, review only the required package before approving its installation script; do not use blanket approvals. Run `npm audit` to check advisories.

| Command | Purpose |
| --- | --- |
| `npm install` | Install workspace dependencies and update the root lockfile. |
| `npm ci` | Install exactly what the root lockfile records. |
| `npm run dev` | Preview the launcher and local projects. |
| `npm test` | Run the build-cache tests and workspace/static project tests without using cached results. |
| `npm run test:build-cache` | Verify workspace dependency fingerprints and receipt reuse. |
| `npm run build` | Test and build selected projects incrementally, then assemble `dist/`. |
| `npm run preview` | Serve the assembled site locally. |
| `npm run dev --workspace <name>` | Start a workspace's development server if it defines a `dev` script. |
| `npm run build --workspace <name>` | Build one workspace using its existing build script. |

Use `npm run build -- --force` to rerun preparation for every selected project. `npm run build:plan --silent` prints the current cache key. The ignored `.testlab-cache/` directory stores successful test receipts and raw compiled builds. Changes to a project, its declared shared inputs, or its resolved build/test dependency graph invalidate its receipt. The root lockfile is scoped by npm workspace, including nested, transitive, dev, optional and peer dependencies; a version bump in one independent app no longer invalidates every other app. Unknown dependency layouts conservatively use the whole lockfile. Root tooling and actual build implementation changes still invalidate all receipts. Deployment-only configuration and issue-import scripts do not invalidate raw app builds. Use `npm ci` to match the lockfile. Project builds that fetch public dependencies still need access to those registries on a cold build.

Open http://127.0.0.1:4173/ after starting the preview. Set `TESTLAB_PORT` to choose another port. The assembled site includes release metadata, legacy route redirects, and the gallery and standalone workers. Separate working-tree changes are marked in the release metadata and app badges. Static projects publish files tracked by Git.

## Add or migrate a project

Create `apps/YYMMDDHHmm_slug/` using the project's original start date. Keep its source, scripts and dependencies in that workspace. Run dependency installation at the root and commit the updated root lockfile. Keep generated output and local data out of Git.

For a migration, copy the agreed source snapshot without Git history and record its provenance. Register the project in the [launcher catalog](apps/2611142042_testlab/README.md), set `publish` explicitly, and retain any established route, manifest identity and service-worker scope. Run the workspace checks, then build and preview the assembled site.

## Codex skills

The [skills package](apps/2611301342_skills/README.md) contains four development workflows and their installation and update instructions. After installation, invoke a skill such as `$dev-think` or `$dev-go` in Codex.

## Publication

GitHub Actions runs the root pipeline and deploys `dist/` directly to [GitHub Pages](https://teodor-andonov.github.io/261206_monorepo/). Publishing is manual: open **Actions → Deploy GitHub Pages → Run workflow**, leave **Use workflow from** on `main`, and enter the source branch (default `main`). Or run `gh workflow run pages.yml --ref main -f source_branch=main`. A selected branch temporarily replaces the live site; dispatch with main to restore the regular site. Pushes and merges do not publish. Workflow execution and Pages environment are restricted to main; only the checked-out source varies. The [release metadata](https://teodor-andonov.github.io/261206_monorepo/release.json) records the deployment SHA and each app's version, source SHA and build SHA. Publication selection comes from the launcher catalog.

The [migration specification](https://github.com/teodor-andonov/261206_monorepo/issues/1) tracks delivery. See the [Testlab migration notes](docs/261220_testlab-migration.md) for the source snapshot, issue tracker relationship and Stage A verification.

See [Architecture](docs/ARCHITECTURE.md) for the repository layout and publication design.
