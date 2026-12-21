# Penbook — Stage 05 portable formats and local file workflow

**Scope:** Prototype 01 Stage 05; app version 0.0.6, document schema 1. Primary editable HTML and independent JSON. No backend, external regeneration helper, runtime dependencies or persistent browser document database.

## 1. Authoritative file contract

The existing Engine document remains the authoritative JSON composition. The resource metadata map records MIME and original byte length by resource ID. The separate ResourceStore holds immutable bytes. Preset snapshots and templates travel with the same document; dependencies referenced only by templates remain included.

Both adapters are registered in the format registry; the generic file workflow selects a format from the extension. `encodeDocument(engine, registry, format)` captures a known immutable document snapshot and forks the immutable resource map. Its result includes encoded text, MIME, extension and the exact snapshot to mark saved after a successful write. `decodeDocument(text, registry, format)` reconstructs and validates source/resources before any session replacement. Neither adapter interprets the old visual projection as source.

### JSON

An asset-free .json file is the plain authored document object (format penbook, schemaVersion 1). An image-bearing .json has this envelope:

```json
{
  "format": "penbook-json",
  "version": 1,
  "document": {"format": "penbook", "schemaVersion": 1},
  "resourcePayloads": {"resource-id": "BASE64"}
}
```

The abbreviated document above illustrates the envelope only, not a valid complete document. Payload keys exactly match resource metadata IDs; the MIME and byte length are stored in document.resources. Base64 is canonical, validated against byte length, with no per-block binary duplication. Every metadata entry is preserved, including unreferenced authored resources and dependencies from saved templates. Missing, orphaned or malformed payloads fail explicitly.

### HTML (primary)

```html
<!doctype html>
<!-- Penbook editable HTML · format 1 ... -->
<html>
<head>
  <!-- metadata, CSP and escaped document title -->
  <script type="application/json" id="document-source">
    { ... complete authoritative JSON composition ... }
  </script>
  <script type="application/json" id="document-resources">
    { "resource-id": "BASE64" }
  </script>
  <style>/* only shared visual rules needed for this output */</style>
</head>
<body>
  <main id="document-presentation">
    <!-- generated static visual projection -->
  </main>
  <!-- minimal fixed asset resolver only if visible raster elements require it -->
</body>
</html>
```

The resource script is omitted for asset-free documents. Source JSON escapes less-than, greater-than, ampersand and Unicode line separators; parse with JSON.parse, not eval. The primary source marker is early in the file. The generated image elements have data-pb-resource IDs, not repeated base64 or blob URL strings. A fixed trusted resolver assigns shared data URLs in the ordinary browser. It is authorized by an exact SHA-256 CSP hash, not arbitrary authored script. Text-only output has no executable JavaScript and no image/SVG module CSS. No editor runtime, CDN, external fonts or application URL dependencies.

Standalone content is generated through the same registered presentation renderer, with read-only context and a local asset URL observer. A detached clone replaces temporary raster blob URLs with resource IDs; export mounts temporarily offscreen, decodes images for intrinsic dimensions, measures layout, then disposes all temporary nodes and leases. Freeform auto/unbounded bounds are measured against a reference 1000×800 CSS-pixel host; fixed sizes and ordinary responsive CSS are preserved. Standalone presentation is static, scrollable and includes all pages. It does not expose authoring/navigation controls or recompute every complex measured freeform bound at arbitrary viewport sizes. The initial Markdown and static SVG limitations still apply.

## 2. Editing the file with an agent

Parse the script#document-source text as JSON and edit the authored source. Preserve stable IDs, resource metadata and script#document-resources bytes. Use safe script JSON escaping when replacing the source text; never inject raw script-closing strings. The generated main#document-presentation can be left untouched. Reopening in Penbook regenerates the live document from source; saving regenerates standalone markup. A normal browser can show stale projection until this regeneration. Changing only generated markup does not change the authored document.

The importer parses HTML into an inert template and reads only the identified JSON script sections. It never attaches imported HTML, executes imported scripts or uses its DOM as the editable model. Missing/duplicate/invalid source markers fail; missing or corrupted projection does not matter. Existing text/SVG rendering restrictions and CSP add layers of safety. This is not a production security certification. Prototype limits: 256 MiB input/encoded file, 128 MiB total embedded decoded resource bytes; base64 and full-document JSON parsing can use substantially more RAM.

## 3. Local file workflow

- Open uses the native file picker where available, otherwise a local file input. Decode and validate a candidate before replacing the current session. A dirty document requires explicit confirmation before discard.
- Save uses the bound local writable handle. Save As HTML/JSON invokes the native save picker with suggested name and format filter. New documents default to HTML. Import-only files have no writable handle, so Save invokes Save As.
- Open folder requests read/write permission for a user-selected directory. The explorer lists top-level supported HTML/JSON files only. Open a listed file, save back to its authorized handle, or use Save new file in folder to create a new name. Existing names are rejected rather than silently overwritten. Refresh and Close folder are explicit commands. Handles are in-memory only and are not remembered across reload.
- Encoding/validation finishes before createWritable and writing. Success requires write and close; failed write/close attempts abort and retains the existing dirty/save state. If newer edits occur after snapshot capture, those remain dirty. Native file replacement is not claimed to be atomic or conflict-safe. A picker or create-new handle may leave a new empty file if a subsequent write fails; concurrent external modifications are not detected in this prototype.
- Download HTML/JSON is the fallback when a native save picker is unavailable, also explicitly available through commands. Download is a browser request, not proof that the user saved the file; it never falsely marks the snapshot saved. A beforeunload prompt protects unsaved changes when the browser permits it. No autosave or browser-owned document storage.

The folder is not scanned recursively. Linked files, ZIP, adjacent assets, persistent handle permissions and external file conflict/recovery are deferred. Desktop Chromium on a secure origin is the full native workflow target. Actual OS picker selection and permission dialogs require manual testing; no headless CI claim of those interactions.

## 4. Offline application

The prototype-scoped service worker caches only the explicit versioned static app asset list and best-effort shared Testlab shell assets. The gallery worker is not modified. Cached index and modules use the same release; cache misses for required app assets fail closed rather than combining versions. No document data, resource bytes or user file handles are cached. No forced skipWaiting/reload; new worker activation follows closing old clients. The cache version matches package.json and the manifest dependency coverage is tested. Use Testlab's existing install shell; no separate conflicting manifest. A scoped editor reload and HTML export with Chromium network offline were exercised in CI. Native OS file access while offline remains a manual acceptance test.

## 5. Verification

CI run [46148908024](https://github.com/teodor-andonov/261114_testlab/actions/runs/46148908024) at eb1534f45a0ab44f004072a48428a02dd8a21a94 passed:
- 61/61 Node tests, including JSON asset round-trip, canonical base64, safe source escape, resource dependencies, exact saved snapshot, denied/failed writes, folder protection and cache coverage.
- 10 spatial Chrome checks, 18 authoring/preset/file-workflow checks, 7 format Chrome checks, native Chromium filesystem and offline application checks.
- Actual native FileSystemFileHandle write/close, folder list/create, reopen HTML and JSON, save-back and cleanup in temporary isolated test-only origin-private storage. This is not production storage or a claim that OS chooser permissions were exercised.
- Six actual generated HTML files opened via file:// with the test server stopped, DNS disabled and background networking disabled. Both references to the shared raster decoded. Source-only edits regenerated to the new heading; text/SVG and all pages were retained. Text-only output contained no executable script or unrelated visual CSS.

Observed generated fixture byte sizes (same run, synthetic content, not representative production images): text 4,004; embedded note 10,553; regenerated note 10,256; pages 20,213; board 7,889; sheet 9,948. These are file sizes only, not performance measurements. Full evaluation, real demo file library and broader visual review belong to Stage 06.

F02 registration-only content exported without adapter changes; F11 saved preset/page template HTML round-trip; F12–F16 source/resources, source-only edits, missing projection, offline scope; F17 file workflow with native handle and simulated cancellation/permission failure tests; F18 unsafe import/source handling. F17 real interactive OS picker acceptance remains outstanding. Stage 06 must create the five actual demonstration documents and complete the acceptance/performance matrix.
