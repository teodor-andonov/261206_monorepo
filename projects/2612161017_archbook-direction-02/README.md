# Archbook

Archbook is a local-first architectural project environment for computational design and presentation. Humans and agents work on the same independent project folders.

Run the application locally in desktop Chrome or Edge. Choose **Copy curved facade to an empty folder** from Commands to try the component workflow, or **Create project folder** to start with an editable library and Rhino reference.

## Try the sample

1. Open **Graph** and choose **Evaluate All**. The sample imports two Rhino NURBS curves, builds a ruled host and an 18-cell grid, then generates native panels and framing and four drawing sheets.
2. In **Browser**, try **Intermediate geometry** and isolate a grid cell. Switch to **Panel analysis by class and floor** to inspect measurements and follow a panel's source. Edit the glazing limit in **Panel classification**, save, then evaluate **Facade panels** and **Facade drawings**. The Model's classification and planarity Scenes colour the result.
3. Select **Glazing by floor and bay** and use **Export saved Browser preset** for filtered native 3DM or STEP. In **Canvases**, open the elevation, analysis, assembly detail or panel schedule. Edit an exposed title, position or scale in Inspector, save and evaluate **Facade drawings** before exporting PNG or raster PDF.

The [project guide](docs/ARCHBOOK.md#curved-facade-study) describes the measurements, review workflow and geometry limits.

## Legacy projects

Open existing Model and Canvas packages with **Open project folder**. The private 4393 project uses its existing packages and local CAD references. See the project guide for loading and migration limits. [Legacy Model and Canvas workflow](docs/ARCHBOOK.md#working-with-legacy-model-and-canvas-packages)

## Development

Use Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

Open [the UI catalogue](http://localhost:5173/ui-catalogue.html) on the development server to try the production controls in both themes. Reuse or extend the shared controls when adding panel UI and update their catalogue examples alongside changes.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Serve the app locally with live updates. |
| `npm run build` | Build the static app, sample project and dependency notices into dist/. |
| `npm run preview` | Serve the production build at http://127.0.0.1:4387/. |
| `npm test` | Run automated project, runtime, request queue and geometry tests. |
| `npm run verify:browser` | Exercise project creation, the curved facade workflow and legacy package compatibility in Chromium while preview is running. |

Private GitHub Actions verifies tests, builds and browser startup without publishing. The locally served PWA is the development interface.

Use `projects/curved-facade/` for component development. The production build includes both synthetic fixtures and excludes private project assets.

## Work with an agent

Open a trusted project in Archbook and give the agent access to that folder. The agent edits project files directly and publishes JSON requests under `.agents/requests/`. The open PWA runs supported operations, writes matching results under `.agents/results/`, and writes explicit deliverables under `exports/`. Requests can execute project code, so share write access only with trusted agents.

New projects and sample copies receive an `AGENTS.md` pointer to the [central project guide](docs/ARCHBOOK.md). For existing projects, run **Update Archbook project guidance** in Commands. It preserves project instructions, cleans up recognised generated files and reports customised bundles for review.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): complete intended application, WHY/WHAT/HOW.
- [Glossary](docs/GLOSSARY.md): canonical domain vocabulary.
- [Decisions](docs/DECISIONS.md): consequential choices and rationale.
- [Prototype 01](docs/specs/261130-1514_initial-prototype.md): original increment, verification and limitations; concluded, not fully accepted.
- [Archived file-agent workflow](docs/archive/261130_file-agent-workflow.md): protocol and verification record.
- [Dependency notices and corresponding source](docs/archive/261130_dependencies.md): technical/licensing reference.

Historical material is retained in docs/archive/; do not treat historical implementation plans as current architecture.
