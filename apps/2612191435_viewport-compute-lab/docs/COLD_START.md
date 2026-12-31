# Cold-start acceptance (v0.13.0)

This is an authoring exercise, not a finished demo or a port of 4393. Start from **New project**; it has no named model outputs. The executable project files remain the source of truth.

## Authoring comparison (spec #241)

Run `node test/authoring-browser.mjs` with the same server as the cold-start check. With Script collapsed and Explorer in List, the Chromium run recorded 37 click events from New through the first applied rewire. This counts DOM clicks, excluding keyboard entry and programmatic select changes. There were no panel switches, repeat attempts, unintended targets or permanent mode changes. The route entered ten creation drafts, followed inputs twice, edited point2 (shared by line1 and vectorLine1), undid that edit and replaced just the first Loft input. Navigation revisited move1, its first member, point2 and loft1. The rewire deliberately picked line1 again. The test then opens Script and Graph and compares the resulting project source after each equivalent edit and Undo.

The command-first Move collects line1 and line2 before Done and the vector. Loft starts with both exact members selected in Outputs. The complementary cold-start test preselects both original lines and picks the returned curves in the viewport during Loft. It verifies 24 m² and exported Node evaluation. The mode-transition test separately exercises shared P2 with cancellation, release and Undo.

## Repeat it in the UI

1. Add four Points at (-3,0,0), (3,0,0), (-3,0,4), (3,0,4). Use **Line through points** twice, picking the two points of each line via the Explorer or Inspector. Add a **Vector** (12,0,0).
2. Ctrl-select both lines and choose **Move**; select the vector and Apply. Select the result and Zoom (F). Launch **Loft between curves** and pick the two actual moved curves in the viewport, not the originals. The Inspector/reference and source must say `move1[0]` and `move1[1]` (either order), not merely `move1`.
3. Select the loft and press Tab. Follow a moved section and press Tab again to see its inputs. Select point1 in Explorer, edit X to -4, and observe the derived geometry change. Undo and check that its X is -3 again. Press Esc to step back through the input path. Open Graph and inspect the Loft input ports; open Script and check that the same two exact addresses are present.
4. To extend the project, append this ordinary TypeScript to project.ts and Run:

   ```ts
   function offsetPoint(x: number) { return point(x, 1, 2) }
   commands.push({
     name: "offsetPoint",
     label: "Offset point",
     category: "Project recipes",
     ports: [{ label: "Offset", kind: "number", default: 2 }]
   });
   export const opaquePoint = offsetPoint(2 + 3);
   ```

   **Offset point** is now available in Commands. Create one, edit its numeric port, and check that the same source argument changes. Inspect opaquePoint: the expression executes, but the unsupported input is read-only; Graph marks it partial and the Inspector links to Script. Changing that expression is a code edit, not a hidden object override.

## Twelve-bay logic exercise

Use **New data table** twice. Rename the initial property `value` to `at`. Rename row1 to b0 in the first table and d0 in the second (position 0). Add b1–b12 with positions i/12, and d1–d2 with positions i/2. Apply each table once. Choose **Subdivide surface by guide sets**, with the loft, first record and second record as inputs. The grid contains 24 cells. Alternatively **Subdivide surface** can make equally spaced columns/rows without named guide tables.

Create **Local U gradient** (start depth 0.1, end 0.3) and **Panels from field** using that grid and field. Create **Build panels** on the same grid; **Panel analysis** uses those 24 generated panels. Toggle off coincident loft/grid/ordinary panel geometry using Explorer visibility so the field-colored panels are legible. The analysis remains a computed object, independent of view visibility.

Create a folder with **Save project**; **Export project** copies the current executable files to a separate folder without switching the attached folder. Run `node run.ts` (Node 26) from the exported folder; it prints evaluated geometry and analysis. Open the exported folder and confirm source/outputs match.

## Desktop review checklist

- Blank start is real: no geometry until commands are applied.
- Exact moved member addresses are selected and reused by Loft; original curves are still present in source.
- Edit and Undo do not accidentally change view visibility or source unrelated to the selected input.
- Custom palette entry and direct literal edit work; arbitrary expressions are visibly read-only if a visual editor cannot safely rewrite them.
- Named guide tables produce 12 bays / 2 tiers; panel field and analysis update from the same grid; the independent exported project reproduces both the geometry and computed analysis.
- Save/Open/Export should preserve project source files, not an app-only graph or duplicated model database.

## Remaining limits

- In the Inspector, computed analysis rows are currently raw JSON properties rather than a dedicated editable schedule; pages/tables can present generated data, but a better standalone schedule viewer is still future UX work.
- Geometry is sampled prototype geometry; this exercise is not a NURBS/B-rep kernel or an architectural production facade.
- The named guide-record convention is a project command contract (`at` in [0,1] and optional `primary`); the generic table can author it, but it does not explain this schema, evenly distribute rows automatically or validate it until evaluation. Thirteen manually authored rows are repetitive; use ordinary source for bulk generation when appropriate.
- A complex recipe/command descriptor is still authored in Script. The visual editor only safely changes supported literal/reference arguments, not arbitrary expressions. Create and modify reusable logic in source.
- Generated results have precise source-derived addresses, but positional array indices and procedure-specific guide/member keys may change when the topology changes. No automatic reassignment promise.
- Viewport selection/Zoom is intentionally local; finding a distant upstream point and framing it can place the edited loft off-screen. Camera/focus navigation still needs exploration for large spatial chains.

## Automated verification

In the app workspace, run `npm test`, `npm run build`, start Vite on port 4383, and execute `node test/cold-start-browser.mjs`. The browser test builds the geometry and guide tables via the UI; source edits are limited to the explicit custom function/descriptor exercise. It uses real File System Access handles in Chromium's origin-private storage to exercise save/export/open, copies the exported files into a temporary folder and independently runs Node. Screenshots are written to the OS temp folder as `bobi-191-*.png`.

Rechecked at v0.14.0 after Rhino exchange and publication integration: full cold-start browser workflow passed with 24 cells, 24 field panels, 24 schedule rows and total depth 4800 mm, real folder save/export and independent Node run. Additional integrated building, ordered command session, point-placement, handle/navigation, source-revision, Rhino and named-publication browser workflows passed.
