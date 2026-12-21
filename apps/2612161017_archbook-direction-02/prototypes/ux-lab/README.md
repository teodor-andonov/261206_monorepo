# Archbook UX lab (historical reference)

**Discontinued after user review.** Do not develop this lab further or use its independent renderer, docking UI or styling as the production target. The real application is the development and review environment under revised #80. #81 is superseded, not accepted. The instructions below are historical.

Private standalone prototype for [#81](https://github.com/teodor-andonov/261126_archbook/issues/81) and [spec #80](https://github.com/teodor-andonov/261126_archbook/issues/80).

From the repository root, install dependencies with `npm ci` if needed. Run this command in PowerShell.

```powershell
npm.cmd exec -- vite --config prototypes/ux-lab/vite.config.js
```

Open [http://127.0.0.1:4381/](http://127.0.0.1:4381/) in desktop Chromium. The lab uses a separate Vite entry point and the existing Archbook theme and docking primitives. Reload to reset the fixture.

## Hands-on review

1. Start with **Panel assembly** selected. Its 18 panels are highlighted, while the input analysis stays hidden. Click its **analysis** input port in Graph to select the received collection. In Browser, try its Show or Isolate action, then **Exit isolation**. **Show all** clears temporary hides, shows and isolation and restores Scene inclusion. **Frame selection** moves the working camera.
2. Switch Browser to **Final assembly** or **Planarity by floor** using the preset selector. Search for `P-2.3` and inspect its measurements and producer. Use **Configure Browser** to change the query, grouping, sorting or displayed property. Create a preset with **+ Preset** and rename it in Inspector.
3. Select **South elevation** in Browser's Views and check that Model stays on its current camera. Double-click the row to activate it. Use the separate Scene selector to switch to **Panel classification** and **Planarity deviation**. Orbit by dragging, pan with Shift-drag and zoom with the wheel. The **View ⋯** menu saves, copies or restores the camera.
4. With **Panel classification** active, inspect its **Panel class** Lens. Change its mapping or disable it and watch Model update. Save to apply the same Scene to **Panel rationalisation** on Canvas. Inspect the Scene to add or reorder Lenses. Later matches take precedence for each property.
5. Open **Panel schedule** on Canvas. In Graph select **Subdivision grid**, change **Bays** to 7 and save. With **Auto-evaluate** off, observe stale downstream results. Evaluate the grid alone and check the schedule still has 18 rows. Enable **Auto-evaluate**, change Bays to 8 and save. The drawing generator now updates the schedule to 24 panels. **Clearance check** starts in error. Set its required clearance to 75 mm, save and evaluate to recover it.
6. Open **South elevation**, **Panel rationalisation** or **Typical panel joint** on Canvas. Select a generated title or representation, then edit its text, placement, size, nominal scale or saved View/Scene references in Inspector. Draft presentation changes preview immediately on the sheet. Save commits them to the drawing generator's simulated authored configuration.
7. Maximize Graph with its header button to compare **Depth** with **Layered**. Pan and zoom, use **Fit** and **Frame**, and select a node with **Trace** enabled. Drag **Panel option · linked → panels** onto **Clearance check → panels** to replace a connection. Right-click an input or wire to disconnect. Use **+ Add** for an available definition and **+ Planned** for an interface to describe in Inspector. Right-click a component to duplicate or remove its instance. Drag any panel tab to the center of another panel to dock as a tab, or to an edge to split. Drag separators to resize. **Ctrl+K** opens the command palette.

## Prototype boundaries

- The facade is synthetic. The SVG preview projects 3D coordinates and accepts orbit, pan, zoom and picking. Panel classifications use the distance of the fourth corner from the plane through the other three. The detail section is diagrammatic and paper scales are nominal.
- Saves and evaluation are simulated in the browser session. There are no project files, CAD kernels, external edit conflicts, exports or PWA installation in this lab. Graph definitions use built-in operations. The visual query editor supports one typed property predicate at a time, and an explicit object reference list is also available for Lenses.
- **Layered** uses the same dependency depths as **Depth**, with deterministic upstream/downstream ordering sweeps. The graph footer reports estimated crossings between straight connector segments. The drawn connectors use curves.
- The former #81 approval gate has been removed; production development proceeds through #82, #83 and #85.
