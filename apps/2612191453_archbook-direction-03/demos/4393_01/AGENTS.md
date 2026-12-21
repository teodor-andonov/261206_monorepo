# 4393_01 facade project

Choose **Open demo → 4393** for an in-memory copy, or open this source folder in the local app. The [project manifest](src/project.json) registers the Models, Computes, Views and sheets. Use the [Archbook project guide](../../docs/ARCHBOOK.md) for application operations and the [glossary](GLOSSARY.md) for facade terminology.

- Keep the linked Rhino input under src/references/. Geometry uses millimetres and Z up. The import reads exact boundaries and guides, Rhino GUIDs, layer roles and User Text. The conical subdivision uses the full guide set and retains the full-grid IDs.
- The grid tag file in src/authored/ contains 12,785 authored assignments. The tag Compute applies them to the evaluated grid. Select grid Elements and use that Compute's action to record overrides, then save the manifest.
- Detail Computes have independent dimensions and scope. The six-bay review window is centred on the reference radial. The curtain wall study widens it on the lower cone. Canopy fins and ramp FAO use the full facade to include their tagged locations.
- Named Views and generated Canvases cover geometry, detail, panelization, quantities, height, planarity, repetition, fin metrics and Object type colours. Full-facade analysis uses the complete grid. The three fin family Computes also publish full-facade nominal profile geometry with the same dimensions as their local detailed assemblies. Keep review outputs under output/ and local requests and experiments under .agents/. Preserve any local inbox material as a reference.
- Project development prioritizes design intent and representative results. Keep project code here and shared application mechanisms in Archbook. Keep generated review artifacts local.
