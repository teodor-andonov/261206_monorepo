# Archbook

Archbook is a local-first architectural project environment for computational design and presentation. Humans and agents work on the same independent project folders.

Run the application locally (see Development) in desktop Chrome or Edge. Use **Open demo** to try Canopy Study in memory, and **Save demo to folder** to keep a copy.

## Try the sample

1. Run **Build All** to load the Rhino reference, build the canopy and frame, and evaluate the clearance check. Inspect the canopy Model in Explorer to edit its support depth, or select a support in Explorer to add authored attributes. Save in Inspector. Rebuild when the model's computational inputs change. Edit generated finish rules through their authored assignment JSON.
2. In Explorer, choose **attributes › classification › tags** in **Filter by** and **Group by**. Search for `north` and select the result to highlight that support in Model Editor.
3. Open **Canopy overview** or **study** using **Open saved Canvas**. Edit a View or a sheet element in Inspector and save in Canvas. Export a bounded Canvas to PNG or PDF, or export Model geometry to STEP or 3DM.

## Convert legacy presentations

For a project with standalone Views or Pages, run the app from the [migration revision](https://github.com/teodor-andonov/261126_archbook/tree/923fe59). Open the project and run **Convert saved Views and Pages to Canvases**. Review the generated Canvases and keep the original files until the conversion is confirmed. Then reopen the project in the current app and run **Update Archbook project guidance**.

## Development

Use Node.js 22.18 or newer.

```sh
npm ci
npm run dev
```

| Command | Purpose |
| --- | --- |
| `npm run dev` | Serve the app locally with live updates. |
| `npm run build` | Build the static app, sample project and dependency notices into dist/. |
| `npm run preview` | Serve the production build at http://127.0.0.1:4387/. |
| `npm test` | Run automated project, runtime, request queue and geometry tests. |
| `npm run verify:browser` | Exercise the production app in Chromium while preview is running, including exports in the browser's temporary sample project. |

Private GitHub Actions verifies tests, builds and browser startup without publishing. The locally served PWA is the development interface.

The synthetic fixture is tracked at `demos/canopy-study/`. For combined app and 4393 façade development, open `demos/261126_4393-main-facade_01/` in the local app. Follow the project's `AGENTS.md` for project-specific work and exact Rhino input. The Pages build includes Canopy Study and 4393. Choose **Open demo → 4393** to load the facade in memory.

## Work with an agent

Open a trusted project in Archbook and give the agent access to that folder. The agent edits project files directly and publishes JSON requests under .agents/requests/; the open PWA executes supported operations and writes matching results under .agents/results/ and saves exports beside the Model or Canvas descriptor. Requests can execute project model code, so share write access only with trusted agents. No standalone Archbook runtime is required.

New projects and sample copies receive an `AGENTS.md` pointer to the [central project guide](docs/ARCHBOOK.md). For existing projects, run **Update Archbook project guidance** in Commands. It preserves project instructions, cleans up recognised generated files and reports customised bundles for review.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): complete intended application, WHY/WHAT/HOW.
- [Glossary](docs/GLOSSARY.md): canonical domain vocabulary.
- [Decisions](docs/DECISIONS.md): consequential choices and rationale.
- [Prototype 01](docs/specs/261130-1514_initial-prototype.md): original increment, verification and limitations; concluded, not fully accepted.
- [Archived file-agent workflow](docs/archive/261130_file-agent-workflow.md): protocol and verification record.
- [Dependency notices and corresponding source](docs/archive/261130_dependencies.md): technical/licensing reference.

Historical material is retained in docs/archive/; do not treat historical implementation plans as current architecture.
