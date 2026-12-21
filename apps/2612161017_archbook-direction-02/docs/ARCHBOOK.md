# Work on an Archbook project

Project `AGENTS.md` files point here and record project-specific instructions. Read this guide in the current local Archbook checkout, on its active branch. If the checkout is unavailable, use the [Archbook repository on GitHub](https://github.com/teodor-andonov/261126_archbook).

- [Project contracts](archbook-contracts.md) covers components and the legacy Model and Canvas workflows. Read the relevant sections before editing authored files.
- [File requests](archbook-requests.md) covers commands, request publication and recovery.
- [CAD modelling notes](261130_cad-modelling.md) covers precise geometry, tessellation and tolerances.
- [Glossary](GLOSSARY.md) defines Archbook terms. [Application development and integration](../AGENTS.md#development-and-delivery) covers coordinated work on the app and its projects.

## Open the project

Run `npm run dev` in the private local Archbook checkout, then open a project folder in desktop Chrome or Edge. Open `projects/curved-facade/` or choose **Copy curved facade to an empty folder** in Commands (Ctrl+P or Cmd+P). Choose **Create project folder** to start with the same library and Rhino reference and add your own component instances. Public deployment is suspended.

A person grants the browser folder access by opening the project. Edit authored files directly and save them before requesting computation. Keep one Archbook workspace open for the project while requests run. Share write access only with trusted agents because a request can execute the project’s model code.

Keep project guidance, source files and project-specific modelling decisions in the owning project. New folders receive an editable copy of the starter definitions and their Rhino reference in `library/` and `references/`.

## Working with components

Open **Graph** from Commands to follow dependencies. **Evaluate All** runs the graph. In Browser, use **Components** to find project definitions, including unused ones. Open a definition's context menu and choose **Add to Graph** to instantiate it. Select a Graph node to inspect its configuration and highlight its outputs in Model. Select a named input port to inspect the collection received through that connection.

Scroll over Graph to zoom around the cursor, drag the background to pan, and use **Fit graph** to show every stage. Selecting a component emphasizes its upstream connections. Use the isolate icon beside the component's actions to show its outputs in Model, then use **Exit isolation** to restore the previous visibility. **Open Commands** and **Open Console** add optional dockable panels. The command palette is also available with Ctrl+P or Cmd+P.

Select **Facade grid**, change **Bays** in Inspector and click **Save** or press Ctrl+S or Cmd+S. Edit `components/grid.json` for the same change from source. Drag an output to a named input in Graph or use the input selector in Inspector, then save the receiving component. Graph's **Auto evaluate** starts off each time you open a project. With it off, committed changes mark results stale. Use **Evaluate** to run the selected component and its required prerequisites. With it on, committed computational changes also evaluate affected downstream components. Agents can call `component.evaluate` through the file queue.

Use **Create planned component** to declare its behaviour, named inputs, parameters and expected output. Connect it and save its configuration, then write the JavaScript entry shown in Inspector. A missing entry leaves the component planned and its consumers blocked. Use Graph's context menu to duplicate linked or independent instances, make a component independent, or remove it. Disconnect consumers before removing an instance. Browser shows its definition until you explicitly remove the definition descriptor. That operation requires removing or making independent all of its instances first.

Choose the **Facade assembly**, **Intermediate geometry** or **Glazing by floor and bay** Browser preset. Presets configure Browser search results and grouping. Use the row actions to hide, show or isolate their Objects in Model. Exit isolation restores the previous working visibility. **Show all objects** temporarily bypasses Scene inclusion and Object visibility. Reset or reactivate the Scene to restore its visibility. Press **F** with Model focused to frame the selection or visible Objects. In Inspector, follow a panel's source reference or edit **Joint (mm)** and save to its component's `resultProperties`.

Use **Edit Browser preset** to change its filters, grouping, sorting or displayed properties in Inspector. Save persists changes to `browserPresets` in `project.json`. **Export saved Browser preset** writes 3DM or STEP under `exports/` using the saved membership and grouping. STEP includes an Object sidecar. The export reports skipped collections and conversion failures. Input and output queries are saved in the receiving or producing instance configuration.

See the [component contract](archbook-contracts.md#components) for references, connections, queries and results. **Export component collection** writes ready Object properties and preview parts as JSON.

### Views, Scenes and generated drawings

Switch the camera and presentation independently with the Model **View** and **Scene** selectors. In Browser, click either entity to inspect it and double-click to activate it. Use the selector menus to reset, update or save temporary changes as a new definition. To choose a project default, use **Set as project default**, then **Save** in Inspector.

Select **Panel classification** under **Scenes** in Browser to edit its appearance or Lenses in Inspector. Activate it to preview the edits in Model, then save to share the changes with drawings. To use the current Browser preset as a Lens target, open the Lens and choose **Use active Browser preset**. Archbook copies its filters and component scope at that point.

Evaluate **Facade drawings**, then open a sheet from Browser's **Canvases** perspective. Select the title, drawing notes or model representation on the sheet or in Browser. Edit the declared fields in Inspector, save and evaluate **Facade drawings** again. `components/drawings.json` holds the authored `resultProperties` and shared sheet parameters. The Canvas toolbar exports ready sheets as raster PDF or PNG in `exports/`. Print at actual size to preserve the stated scale. The renderer draws visible tessellated surfaces and edges. CAD hidden-line projection and vector PDF output remain deferred.

## Curved facade study

- **Geometry.** In a fresh copy, **Evaluate All** builds a ruled NURBS surface from the two clamped Rhino curves named `Bottom` and `Top`. The baseline splits the surface at equal parameter intervals into 3 floors and 6 bays. Shared isocurve segments drive aluminium T-section sweeps. Panel clearances are nominal insets scaled by the corresponding mean edge lengths. SMLib translates the exact curved skins by 26 mm for glazing or 80 mm for cassettes along each panel's centre normal. It stitches them to four ruled perimeter walls to make closed solids. The model represents the main envelopes and framing profiles. Fasteners, individual glazing layers, mitres and manufacturing tolerances are outside the study.
- **Analysis.** Width and height are averages of opposite native mid-surface edge lengths in mm, and area is the mid-surface area in m². Azimuth is measured clockwise from +Y, and tilt is the signed elevation angle of the outward normal in degrees. The cell planarity metric is the largest absolute distance of a 9 × 9 parameter grid from the tangent plane at the cell centre, rounded to 0.01 mm. It is a sampled deviation, with no global maximum guarantee. The glazing limit defaults to 110 mm on the unjointed cells. At baseline it classifies 14 glazed and 4 opaque. Lower it in **Panel classification**, then evaluate through **Facade drawings** to update panel classes, both analysis maps and the schedule. The framing branch can be reused for a threshold-only change.
- **Review.** In **Intermediate geometry**, isolate the ruled host or a cell and exit isolation to restore the assembly. In **Panel analysis by class and floor**, inspect a panel and follow its source to the classification and grid. Use the Model selectors to try **Technical linework**, **Panel classification** and **Cell planarity deviation** with the independent elevation or detail camera. Compare the Scene colours and counts with the generated **Panel rationalisation** sheet. Open the **Typical panel assembly** and **Panel schedule** sheets to inspect a dimensioned profile and all baseline measurements.
- **Exchange.** Export **Glazing by floor and bay** for native solids grouped by floor and bay. **Facade assembly** includes the independent framing branch. **Intermediate geometry** includes exact curves and the ruled and subdivided surfaces. Inspect the resulting Rhino layers, groups and user text or the STEP product names and Object sidecar.

On the development machine, Chromium evaluated and inspected the baseline in about seven seconds. The verification also opens both CAD formats in readers and checks the five-bay variant with 15 panels and 38 framing members.

## Working with legacy Model and Canvas packages

Existing package folders open in the same app with their legacy commands. Archbook leaves package sources in place and has no Model/Canvas-to-component migration. The private 4393 project still requires the external inputs documented in its own `AGENTS.md`. Its geometry and drawings have not been revalidated under the component workflow. For historical projects with standalone Views or Pages, use **Convert saved Views and Pages to Canvases** at the [migration revision](https://github.com/teodor-andonov/261126_archbook/tree/923fe59) on a copy before reopening it in the current app.

Link a Rhino Model by setting its descriptor's `engine` to `rhino` and `file` to a package-relative `.3dm` path. Save changes in Rhino and use Rebuild or Build All to refresh its results. Keep authored files beside their Model or Canvas descriptor or in its subfolders. Rebuild keeps results in memory. Export writes deliverables under `exports/`.

Browser includes Model Objects and Canvas items. Use **Open source file** in Commands for deliberate source editing. Single-click to inspect. Double-click a Model to focus the Model panel and isolate that Model's Objects. Double-click a Canvas to open it and evaluate missing or stale saved dependencies.

The Inspector shows source text and JSON data at full precision, with commands to collapse or expand JSON. Edit or add Object properties and use Save to write them to the owning Model's `properties.json`. Generated fields and Canvas results are read-only. Use `{"$ref":"grid/cell-01"}` for an Object link and follow it from the Inspector. Reload reads the saved source. Discard changes resets the inspected draft or the active Canvas's drafts, depending on which panel invokes it, after confirmation.

Use the Canvas toolbar to open, create, rebuild, edit or export a Canvas. The Console toolbar can toggle word wrap. Edit the header toolbar using its settings icon. Pinned commands are stored in `workspace.json`.

Use **Export Canvases to one PDF** from the command palette to select saved Canvases. Pages follow the list order, sorted by Canvas name, and keep their saved paper sizes. The PDF is written to the project’s `exports/` folder.
