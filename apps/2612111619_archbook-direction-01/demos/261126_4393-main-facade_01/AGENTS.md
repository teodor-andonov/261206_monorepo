# Facade project

## Working locally

- Run `npm run dev` at the root of the private Archbook checkout, then open this project folder in the local app. Read `../../docs/ARCHBOOK.md` for shared project contracts and agent guidance.
- This project is the active development project. Keep project-specific work in its Model or Canvas packages and application work outside this folder. Follow the repository development standard; no public release.
- See the [facade grid migration specification](https://github.com/teodor-andonov/261126_archbook/blob/main/docs/specs/261130-2218_facade-grid-migration.md) for historical scope. Use the [project glossary](GLOSSARY.md) for facade terminology. Keep generated Model outputs, comparison artifacts and browser captures local.
- Preserve any local `inbox/python-gh-modules/` as reference material for the grid and member geometry; it is not tracked.
- Keep grid generation in `models/main-facade-grid/`, authored Object properties in `models/main-facade-grid/properties.json` and member geometry in `models/main-facade-details/`. The packages are authoritative and use declared Model inputs and relative JavaScript imports.
- Keep development test Models and review artifacts under `.agents/work/`. Use Export saved Canvas or the `canvas.export` file request for a saved facade presentation in `exports/`.

## Rhino inputs

- Use `models/inputs_v01/model.3dm` in millimetres, Z-up, with a starting modelling tolerance of 0.1 mm. Classify object roles by Rhino layer. Read authored properties from object User Text, including `facade-area`, division `sequence` and guide `priority`.
- The current file has two single-face B-reps on `base-srf`, one shared closed circle on `grid-circle`, 360 lines and 240 straight NURBS curves on `radial-grid`, and 13 lines and two non-straight polylines on `division-lines`. Omit the `fritting-lines` layer from this cycle.
- The Model reads exact geometry and Object GUIDs directly from the linked Rhino file. Save edits in Rhino, then rebuild the grid in Archbook. Older local STEP and object-map files can serve as comparison references.
- Group bases and guides by `facade-area`. Extrude radial guides in both directions along world Z and division lines in both directions along world Y. Grasshopper supplies the Python module with already grouped, ordered and extruded cutters.

## Grid validation

- The 13 original grid tag rules have been migrated into `models/main-facade-grid/properties.json` (12,785 stable Object IDs); the separate tagged-grid Model is retired. Grid records expose `assignmentKind`; use the tags directly for grouping or derive review labels in Canvas computations rather than persisting duplicate tag-derived categories. The retired comparison Model is intentionally omitted from this project. The six-bay evaluation numbers its Objects separately and uses its own IDs.
- Open Maximum panel side length to evaluate the grid and its Canvas analysis. The Canvas sums native subdivision edge arc lengths for the left and right logical sides, then colours by the greater length in millimetres. The grid publishes `arcLength` separately from the existing straight edge `length`. Grey panels have a measurement diagnostic available on their Canvas result.
- Old Canvas packages are archived in `../../docs/archive/261209_4393-canvases/` for reference only.
