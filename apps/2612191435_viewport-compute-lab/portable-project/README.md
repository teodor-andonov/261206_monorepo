# Executable command examples
Run with Node.js 26: `node run.ts` or `npm run run` in this directory. No install or browser globals are required. Shared types and geometry helpers live in core.ts, public and custom design functions in commands.ts, and design invocations in project.ts. These are ordinary local modules. Only run trusted source.

## Rhino reference (optional)
Reference 3DM copies original bytes into assets/<name>.3dm and stores explicit GUIDs in project.ts. Lab coordinates are metres, Z-up. Refresh Rhino reference replaces only the project copy, retaining GUID addresses and reporting removed objects. Original native geometry stays in the 3DM. Points, polylines and meshes preview directly; other curves are sampled, B-reps use existing render meshes or sampled edges, standalone surfaces are sampled. Unavailable previews are flagged.
For a folder containing 3DM assets install only the optional codec first: npm install --no-save rhino3dm@8.35.0, then node run.ts. No codec installation is necessary for ordinary projects. Never run untrusted project source.

Import 3DM selection explicitly copies selected reference objects into ordinary editable importedPoint, importedCurve or importedMesh definitions in project.ts. Exact geometric locus conversions cover points, lines, polylines, single-span nonrational quadratic/cubic Bézier, circular arcs and meshes. Curve parameterization follows the Lab's own model, not necessarily Rhino's original parameter domain. Import proxies permits labeled sampled polyline/mesh conversions; no exactness or tolerance is claimed for those. Unsupported objects remain as references. Original GUID and metadata are copied into the authored source, not used as the imported copy's identity; refreshing the reference does not alter the copy.

## Export geometry to Rhino
Select named outputs (including an individual child) and use Export 3DM native or explicitly permit mesh/polyline fallback using Export 3DM + mesh. The browser downloads a new timestamped artifact, not the source. The full per-occurrence report, selected address, stable logical ID, native Rhino GUID, geometry definition (when available) and authored/computed properties are embedded in document/object User Text. A Rhino GUID is assigned by the codec and may differ between exports; Lab::logicalId is stable for the same requested address. Aliases are independent occurrences rather than merged by render order.

Node: in the exported project folder, install the pinned codec if needed (npm install --no-save rhino3dm@8.35.0), create a request.json such as:
```json
{"occurrences":[{"binding":"lower","path":[]},{"binding":"panels","path":["left/middle"]}],"units":"meters","fidelity":"native-or-tessellated"}
```
Then run node export-3dm.ts request.json result.3dm. The command rejects an existing destination, prints the report and writes only when at least one requested object is supported. Units meters, millimeters and feet are accepted; Z is up. Native exact points, lines, polylines, circular arcs, circles, single-span quadratic/cubic Bézier, bounded planes and authored meshes are supported. Parametric surfaces are independently sampled to mesh with configurable export quality (default 64 U subdivisions, 16 V subdivisions per station interval); polygonal generated objects export as explicit faceted mesh, other curves as sampled polylines with a configured tolerance and segment cap. These are not exact NURBS/B-reps. Reference-only and unsupported data are explicitly rejected, not silently omitted.
## Small architectural bay
Levels are named elevations, not an app database. A wall type holds shared thickness. A straight wall host takes an exact oriented horizontal line, base/top levels and type; stations are metres along the line from its start, with Z up. A separate wall body is a closed extrusion. Opening types hold shared dimensions and door/window/void classification; opening requests have explicit unique marks, host references, center station and sill. Resolve wall openings partitions a simple rectangular wall around rectangular non-overlapping requests with actual void and reveal faces. Output addresses include bay.wall, bay.openings["W-02"] and bay.fills["W-02"]; no general Boolean, joins or arbitrary curved wall support is claimed. Changes outside valid bounds are rejected rather than moving marks or deleting cuts.
Both window requests use the same opening type. W-01 has a fixed station; W-02's station is bayHost.length-1 (one metre from far end). The Inspector exposes W-02's sill as a local literal and the computed station as a read-only expression in Script. The resolved bay gives one schedule of marks (including its gross, removed and net wall volumes), one saved view with presentation-only colors and a page. Table row selection uses the explicit source addresses provided by the ordinary schedule recipe; click a row to inspect its exact output, then follow inputs in the owning resolve call. These are generic table links, not a BIM database. Partial expression dependencies remain visibly untraced.

## Publish source data
Select model outputs or nested occurrences in the Explorer, then Publish. Choose named schedules and JSON/CSV, name the set and select a destination folder (the app writes into its exports subfolder and refuses existing artifacts). JSON records exact occurrence addresses, shared primitive identities without conflating coincident independent results, authored expressions, known source dependencies and explicitly partial dependencies, evaluated properties and geometry, source SHA-256 digests and units. CSV contains the actual project-owned rows and stable row IDs, with RFC-style quoting; blanks for absent/null cells, typed values retained in the JSON. No separate data model or write during evaluation.
Node: npm install --no-save typescript@6.0.3 (optional for publication only), then node publish.ts request.json destination. Request example: {"name":"study","occurrences":[{"binding":"panels","path":["left/middle"]}],"tables":["baySchedule"],"formats":["json","csv"]}. Use a destination outside source or within its exports folder. Existing output files are refused.

## SVG and PNG drawings
Publish named Views and Pages through the same physical millimetre drawing list used for saved-view projections. A4 landscape is the default sheet, views default to 160 × 100 mm; change size in the source page/view constructor. The example façade sheets use A3. Source-defined cameras, visibility, colors, analysis legend, normalized placements and actual schedule rows are used; model editing/selection overlays are excluded. Table numeric display rounds to three decimals; CSV retains full values; unresolved and overflowing placements fail with a named diagnostic. SVG embeds the bundled Noto Sans font (SIL OFL; upstream https://github.com/notofonts/noto-fonts, SHA-256 B85C38ECEA8A7CFB39C24E395A4007474FA5A4FC864F6EE33309EB4948D232D5). PNG uses the same drawing list, resvg WASM 2.6.2, font and explicit DPI (36–600, maximum 8192px / 32M pixels) with PNG physical-resolution metadata. Ordinary runner still requires no installation; Node publish SVG/PNG uses npm install --no-save typescript@6.0.3 @resvg/resvg-wasm@2.6.2. Request example: {"name":"facade","occurrences":[],"tables":[],"views":["facadeAnalysis"],"pages":["facadeSheet"],"formats":["svg","png"],"dpi":150}. Sampled/depth-sorted geometry is not exact hidden-line output.

## Publish a complete output set (v0.14.0)
The Publish dialog can write JSON geometry/provenance, named schedule CSVs, chosen SVG/PNG views/sheets, a single multipage vector PDF, selected Rhino 3DM and a report in one operation. The PDF honors each source-owned physical sheet size, uses vector paths and embedded Noto Sans text (no raster images for supported drawing marks), and fails explicitly on unsupported font glyphs. The report contains the source revision, request, per-drawing dimensions/diagnostics, PDF text/vector/raster counts and Rhino fidelity/native GUID mappings. Use 3DM native-only or explicitly allow faceted/polyline fallback; original project and reference files are not output destinations. Rhino native GUIDs are assigned by the codec; logical occurrence IDs remain stable.

For all formats, in the exported ordinary project folder:
```sh
npm install --no-save typescript@6.0.3 @resvg/resvg-wasm@2.6.2 pdf-lib@1.17.1 @pdf-lib/fontkit@1.1.1 rhino3dm@8.35.0
node publish.ts request.json exports
```
Only TypeScript is needed for JSON/CSV/SVG, add resvg for PNG, pdf-lib + fontkit for PDF, rhino3dm for 3DM or Rhino-reference source. Example request.json:
```json
{
  "name": "architecture",
  "occurrences": [{"binding":"bay","path":["wall"]},{"binding":"returnWall","path":[]},{"binding":"lower","path":[]}],
  "tables": ["baySchedule","assessment"],
  "views": [],
  "pages": ["buildingSheet","facadeSheet"],
  "formats": ["json","csv","svg","png","pdf","3dm"],
  "dpi": 150,
  "rhinoFidelity": "native-or-tessellated"
}
```
Choose a new output name or destination for each publication; collisions are refused before writing. The source SHA-256 digest covers TypeScript and binary assets, not generated outputs. Model numeric data is full precision and may differ in the last floating-point digits between JS engines; acceptance compares it at 1e-10 relative tolerance. Saved drawing coordinates and displayed values are deterministic; SVG, PNG and vector PDF bytes matched browser/Node in the representative tested workflow. Native Rhino GUIDs vary, but the report and User Text preserve logical identity. Project-defined commands, actual typed results and named views/pages are the source of truth; publishing is not a second document model.
