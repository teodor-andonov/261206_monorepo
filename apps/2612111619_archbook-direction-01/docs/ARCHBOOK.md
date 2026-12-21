# Work on an Archbook project

Project `AGENTS.md` files point here and record project-specific instructions. Read this guide in the current local Archbook checkout, on its active branch. If the checkout is unavailable, use the [Archbook repository on GitHub](https://github.com/teodor-andonov/261126_archbook).

- [Project contracts](archbook-contracts.md) covers folders, Models, Modules, Objects, assignments and Canvases. Read the relevant sections before editing authored files.
- [File requests](archbook-requests.md) covers commands, request publication and recovery.
- [CAD modelling notes](261130_cad-modelling.md) covers precise geometry, tessellation and tolerances.
- [Glossary](GLOSSARY.md) defines Archbook terms. [Application development and integration](../AGENTS.md#development-and-delivery) covers coordinated work on the app and its projects.

## Open the project

Run `npm run dev` in the private local Archbook checkout, then open the project folder in desktop Chrome or Edge. The active 4393 project lives under `projects/`; projects remain portable. Public deployment is suspended.

A person grants the browser folder access by opening the project. Edit authored files directly and save them before requesting computation. Keep one Archbook workspace open for the project while requests run. Share write access only with trusted agents because a request can execute the project’s model code.

Keep project guidance, source files and project-specific modelling decisions in the owning project. Keep general Archbook guidance here and update it when file or command contracts change.

Link Rhino input by setting the Model descriptor's `engine` to `rhino` and `file` to the package-relative `.3dm` path. Save changes in Rhino and run Rebuild or Build All to refresh dependent results. See the project contracts for supported exact geometry.

Keep authored files beside their Model or Canvas descriptor or in optional subfolders. Use Export to write deliverables to the project-level `exports/` folder. Rebuild reads the authored packages and keeps results in memory.

## Working in the app

Explorer includes project files, Model Objects and Canvas items. Single-click to inspect. Double-click a Model to focus the Model panel and isolate that Model's Objects. Double-click a Canvas to open it and evaluate missing or stale saved dependencies.

The Inspector shows source text and JSON data at full precision, with commands to collapse or expand JSON. Edit or add Object properties and use Save to write them to the owning Model's `properties.json`. Generated fields and Canvas results are read-only. Use `{"$ref":"grid/cell-01"}` for an Object link and follow it from the Inspector. Reload reads the saved source. Discard changes resets the inspected draft or the active Canvas's drafts, depending on which panel invokes it, after confirmation.

Use the Canvas toolbar to open, create, rebuild, edit or export a Canvas. The Console toolbar can toggle word wrap. Edit the header toolbar using its settings icon. Pinned commands are stored in `workspace.json`.

Use **Export Canvases to one PDF** from the command palette to select saved Canvases. Pages follow the list order, sorted by Canvas name, and keep their saved paper sizes. The PDF is written to the project’s `exports/` folder.
