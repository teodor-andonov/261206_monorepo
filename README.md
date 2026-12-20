# Development monorepo

Independent browser projects with a shared npm install. [Projects](projects/) contains the Testlab prototypes, the unified launcher, and static demos. Run `npm run dev --workspace @monorepo/testlab` to open the [Testlab gallery](projects/261114_testlab/README.md) locally.

## Development

Use a supported Node.js LTS release with npm. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm install` | Install workspace dependencies and update the root lockfile. |
| `npm ci` | Install exactly what the root lockfile records. |
| `npm run dev` | Preview the launcher and local projects. |
| `npm test` | Run the workspace and static project tests without using cached results. |
| `npm run build` | Test and build selected projects incrementally, then assemble `dist/`. |
| `npm run preview` | Serve the assembled site locally. |
| `npm run dev --workspace <name>` | Start a workspace's development server if it defines a `dev` script. |
| `npm run build --workspace <name>` | Build one workspace using its existing build script. |

Use `npm run build -- --force` to rerun preparation for every selected project. `npm run build:plan --silent` prints the current cache key. The ignored `.testlab-cache/` directory stores successful test receipts and raw compiled builds. Changes to a project or its declared shared inputs invalidate its receipt. Changes to the root lockfile, Node/npm toolchain, and build scripts invalidate all receipts. Use `npm ci` to match the lockfile. Project builds that fetch public dependencies still need access to those registries on a cold build.

Open http://127.0.0.1:4173/ after starting the preview. Set `TESTLAB_PORT` to choose another port. The assembled site includes release metadata, legacy route redirects, and the gallery and standalone workers. Separate working-tree changes are marked in the release metadata and app badges. Static projects publish files tracked by Git.

The [migration specification](https://github.com/teodor-andonov/261206_monorepo/issues/1) tracks GitHub Pages deployment.

See [Architecture](docs/ARCHITECTURE.md) for the repository layout and publication design.
