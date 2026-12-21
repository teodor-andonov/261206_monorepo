# Archbook Prototype 02

This prototype tests a file-first architectural workspace. Run `npm ci`, then
`npm run dev`. Open Commands with Ctrl+K and choose Open example project, or
start with an empty workspace and create a Model Object. Use the plus button
in its Compute stack to attach a compute or create one from a script. Select a
row to inspect it, and use the Explorer's row controls to change visibility or
activate a View or Canvas. Drag the workspace separators to resize its panels.

See [Architecture](docs/ARCHITECTURE.md), [Glossary](docs/GLOSSARY.md) and
[Decisions](docs/DECISIONS.md) for the project contracts and transfer assessment.
Only run JavaScript from project sources you trust.

## Inspect and edit

The viewport starts in Object mode. Choose Element mode for viewport element
picking, or select an element row to enter Element mode. Ctrl-click toggles
elements within one Model Object. Shift-click a table row to select a range
in the current sort and filter. Inspecting a compute or source file keeps the
current element selection. Choosing a different Model Object starts a new
selection. The table scrolls wide datasets, and property cells open the full
value or navigate to the referenced object or element. Selection and
visibility reuse viewport geometry and update existing table rows.

Expand a Compute card to edit its declared Inputs, Outputs and other controls.
The toolbar remains available when the card is collapsed. Show read and
Show write filter which cards are visible. Use the native picker to change a
reference, or the adjacent Inspect button to follow it.

## Facade study

Capture selection records object and element IDs. An action uses the current
inputs at its compute stage. The facade code decides whether an assignment
follows an ID or searches for the nearest stored host UV after a subdivision
change and reports unmatched rows. New overrides record their Model Object.
When migrating older override rows, fill their Target model before rebinding
the compute if they need to stay associated with the original model.
Disabling manual openings exposes the gradient again.

The panel compute builds capped native extrusions from planar triangles. On
warped cells, separate triangular bodies approximate the desired panel form.
Framing uses native rectangular extrusions. The Rhino file and the alternate
authored control-point compute populate the same Boundaries Object. The
independent Massing study uses the same controls and execution contract.

In the facade, **Analyse cell area** writes area in square metres and a status
to Cells without altering geometry. It sums two 3D triangles on the A–C
diagonal of each cell's four corners, an approximation for a curved surface.
Its minimum and maximum parameters drive the area colors. The cell area view
and schedule both read before classification. The sheet places them alongside
the technical and classification views. Free model display and Rhino export
use final model contents, with viewport stage previews available from the
stack. SVG export uses the final Canvas composition.

SVG exports contain vector paths from projected display edges and real SVG
text. Curves may be sampled and edges can overlap. There is no occlusion or
exact hidden-line solver. Optional raster image items remain embedded images.

## Save and export

Open facade example starts the bundled design study. Open example project
starts the smaller Massing study. Save source folder writes ordinary files in
`src/`, with the manifest written last. Download project packages those same
files for browsers that cannot open directories. The Files perspective lists
source files by folder. Edit downloaded or linked files in your usual editor,
then import replacement source files or reload the linked folder.

Reload project folder reads external changes. Where the browser exposes a
folder observer, the workspace can signal that the disk source changed.
Before saving into a linked folder it also compares the current source with
the last read or write and stops on a conflict. Save to another folder or
reload the external source before continuing. The project evaluates without
an `output/` folder. Export writes a new filename under `output/` for linked
projects or downloads the file for unlinked projects.

Rhino export writes native curves and B-reps, converting capped extrusions
to B-reps. User strings record object and element IDs, body index, and ordinary
properties. Model coordinates are interpreted as metres. Imported curves keep
their native coordinates, so the fixture and authored examples use metre units.

## Findings

The facade archive reopened in Rhino's reader with 783 objects, including 62
native curves, 720 closed B-reps, and one open host B-rep. The browser workflow
also reloaded an edited manifest, JavaScript helper and separate input file,
and reopened a portable source archive. Folder tests used Chromium file handles
with a test-selected directory. The native directory chooser is left to manual
acceptance.

Shared compute placement supported both an intermediate schedule and later
adaptive geometry. ID and UV assignment give different results when subdivision
changes. Test this distinction, stack discoverability, and the file handoff
with designers before migrating standalone Archbook. Higher-order CAD queries,
hidden-line projection and larger-model rendering remain open questions.

## Author a Compute

Use `type: 'object'` with `objectType: 'Model'`, `'View'` or `'Canvas'`
and `intent: 'read'` or `'write'` for a compute reference. A value is an
object ID, or with `collection: 'list'` or `'map'`, an array or named
record of IDs. References without intent, element references and file paths
do not create execution dependencies. Use `null` to clear a scalar default.

Set authored values in `config`. Declarations in `controls` can set typed
defaults and mark values as required. Project modules can use relative
imports. An explicit Action can return replacement parameters or
`{ kind: 'action-result', parameters, feedback }` to report its outcome.

### Update a v0.1.0 source project

Keep a copy of the old source. For each existing stack entry, add a compatible
object parameter to the compute's source or add an intent to an existing
parameter. Set that parameter's config value to the original target ID. If
the script uses `targets` or `input`, retain those arguments or use the named
config reference to resolve the target explicitly. Multiple registered computes
can use the same updated script with different bindings.

Keep the old stack entries and order for the first run. Archbook checks that
the declared bindings reproduce the old roles before converting the entries to
IDs. Save to persist the conversion. Existing parameters and assignments stay
in config. Arbitrary v0.1.0 scripts without declarations require these source
edits because their intended roles cannot be inferred from JS. The bundled
Massing and facade sources already use the new contract.

## Checks

Run `npm test` and `npm run build`. The Playwright CLI scripts under
`tests/browser-*.cjs` exercise the actual app at a local Vite URL. Open a
fresh Chrome session for each script and run it with
`playwright-cli run-code --filename tests/browser-project.cjs`, or select
the assignment or representations script. The project script exercises
real browser file handles in an isolated browser directory and replaces
the operating system folder chooser for automation.

On one headless Chrome run with 160 facade cells, the median synchronous
handler time across 20 table selections fell from about 1,416 ms to 48 ms.
The same rows stayed in the DOM and WebGL uploaded no new geometry buffers
during the latter sequence. The test measured handler time on one machine.
Evaluation and drawing preparation still run on the main thread.

For v0.3.0, the three browser workflows passed in Chrome. The blank-project
and Massing workflow covers same-source Computes, cycle rejection, filtered
reorder and removal, scalar/list/map bindings, folder save and external script
reload, and native 3DM output. The facade workflows cover viewport and table
selection, authored overrides and archive reopen, and stage-bound View and
Canvas output to SVG. Unit tests also verify that retained native geometry stays
available and superseded handles are released. The automated theme check
exercises tooltip colours in both Testlab palettes.
