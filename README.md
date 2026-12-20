# Development monorepo

Independent browser projects with a shared npm install. [Projects](projects/) contains the Testlab prototypes, gallery source, and static demos. Open [the demo launcher](projects/261206_home/index.html) locally to try them.

## Development

Use a supported Node.js LTS release with npm. Run these commands from the repository root.

| Command | Purpose |
| --- | --- |
| `npm install` | Install workspace dependencies and update the root lockfile. |
| `npm ci` | Install exactly what the root lockfile records. |
| `npm test` | Run workspace test scripts where defined. |
| `npm run build` | Run workspace build scripts where defined. |
| `npm run dev --workspace <name>` | Start a project's development server if it defines a `dev` script. |

The static demos open directly from disk. Serve other static projects over HTTP when they use browser modules or service workers. The workspace build command runs project builds. Site assembly and GitHub Pages deployment are tracked in [the migration specification](https://github.com/teodor-andonov/261206_monorepo/issues/1).

See [Architecture](docs/ARCHITECTURE.md) for the repository layout and publication design.
