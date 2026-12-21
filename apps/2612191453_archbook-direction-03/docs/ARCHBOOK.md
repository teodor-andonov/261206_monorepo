# Archbook project guide

Start Archbook with npm run dev in the checkout. Open the project folder using Chromium or Edge and allow the app to evaluate its Compute modules. Use the [source contracts](archbook-contracts.md) for Object manifests and [file requests](archbook-requests.md) for agent operations.

## Author and evaluate

- Keep the registry, Compute modules, inputs and authored data within src/. Use relative source paths and retain stable project, Object and Element IDs. Use ordinary project modules for architectural design, analysis and graphics.
- Inspect Models, Computes, Views and Canvases from the Objects tab. Activate a representation explicitly. Use **Saved View settings** to configure the current View or **Display settings** for temporary Model display. **Capture camera** stores the current 3D camera in a draft. The viewport and Elements table share selection. Use the Source files tab or **Open Compute source** to open CodeMirror.
- Add a Compute from the TypeScript template or an existing TypeScript or JavaScript source. CodeMirror reports TypeScript diagnostics with local project and API types. Bind inputs and outputs using declared controls. Reorder participating Computes on the receiving Model or Canvas. A Compute can provide a selection-based action to record an authored decision.
- Review background results as valid drafts change. Enable, pause or recompute from the Compute inspector. Preview an ordered stage from its Model or Canvas. Use **Save changes** or **Save source** to persist authored files. If an external edit conflicts with a draft, copy your changes before reloading the source.
- Export produces explicit CAD or graphic deliverables under output/. Keep agent requests, results and scratch files in ignored .agents/ subfolders.

## Development scope

Application work maintains the general source, runtime and workspace contracts and checks representative browser workflows. Project work maintains architectural intent through project-owned code and checks useful design outcomes. The curved-facade sample is the main small verification workflow.

## Curved facade study

Use **Copy curved facade** or open projects/curved-facade in a development checkout. The Object registry is in src/project.json. Archbook evaluates valid authored changes in the background. Use **Save changes** to persist the manifest and source drafts.

- **Geometry.** Import the two exact Rhino NURBS boundary curves into SMLib. The grid Compute creates the ruled surface, shared isocurves and cells. The default split has 3 floors and 6 bays. The panel Compute insets each cell by its nominal joint and stitches two exact skins to four ruled perimeter walls. Default panel thicknesses are 26 mm for glazing and 80 mm for cassettes. The independent framing Compute sweeps T-sections on the grid edges.
- **Analysis.** Width and height use opposite mid-surface edge lengths, area uses the mid-surface area, and planarity uses the largest sampled deviation against the tangent plane at the cell centre on a 9 × 9 sampling grid. At the default 110 mm glazing limit, the 18 panels are classified into 14 glazed and 4 opaque. Change the limit in **Panel classification**. The framing Compute can reuse its result if its geometry inputs have not changed.
- **Authored decisions.** Select Elements in **Grid cells**, expand **Joint assignments** and apply a joint to the selection. The assignment is stored by cell ID in the Compute configuration. Save the manifest to retain the assignment.
- **Representations.** Activate a named View for the facade perspective, panel colours, sampled deviation, glazing mask or assembly detail. Activate **Panel rationalisation**, **Panel schedule** or **Typical panel assembly** for generated sheets. Views resolve the latest Model data. The sheet Computes use ordinary project graphics for labels, legends, tables and scale bars.
- **Exchange.** Export Model geometry in STEP or 3DM and Canvas sheets in PDF or PNG. The STEP sidecar maps the named products to Element IDs and typed property values. Outputs go in output/. Canvas PDF embeds raster artwork at the sheet dimensions in millimetres. Print at actual size for the stated scales.

## Private 4393_01 facade

Open projects/4393_01 from the private checkout. The project keeps the linked Rhino file and its authored tag dataset under src/. Evaluate the conical grid and use the individual Compute cards for member, fin, capping and FAO dimensions. The full grid retains the authored IDs. Detail Computes offer the six-bay review window, the wider lower curtain wall study and the full façade. Canopy fins and ramp FAO use the full tagged extent.

The analysis Compute derives panel height, four-corner deviation, glazing families and division colours across the full grid. The fin family Computes publish lightweight nominal profiles for the full-facade fin study using the same authored dimensions as the detail geometry. The generated sheets pair named Views with live quantities, diagrams and panel unrolls. Keep the project out of build and sample distribution assets.
