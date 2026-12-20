# Penbook — Stage 06 integration and evaluation

**Checkpoint:** Prototype 01, app 0.0.7, schema 1.  
**Measured implementation:** `4ede744390d0855c5c52c2525fe9d4c81b608d37` · [successful CI run](https://github.com/teodor-andonov/261114_testlab/actions/runs/46150233568) · [raw measurements](PENBOOK_STAGE_06_MEASUREMENTS.json).  
The scope is the supplied Prototype 01 brief, not a later-product roadmap.

## Deliverables

Five actual portable editable HTML files, plus three equivalent JSON files, in [demos](../demos/README.md). They depict one fictional courtyard study with original synthetic raster and vector media. They are generated with production Engine, registered content modules, and existing HTML/JSON adapters; there is no per-demo application code or screenshot substitute. Browser-generated files are committed as the canonical examples. The app's **Demo documents…** dialog opens copies using the ordinary File importer, or downloads HTML/JSON. Shipped immutable demos are included in the scoped static app cache; user documents and their handles are never cached. Older engine samples remain as smaller development fixtures. No new runtime dependencies, document store, backend, or shared deployment infrastructure.

| HTML demo | Blocks incl. root | Unique assets | Original bytes | Edited bytes | JSON equivalent | Edit/save/reopen |
|---|---:|---:|---:|---:|---|---|
| [01-text-note](../demos/01-text-note.html) | 5 | 1 | 22,549 | 22,221 | Yes | Pass |
| [02-moodboard](../demos/02-moodboard.html) | 8 | 2 | 35,011 | 35,027 | — | Pass |
| [03-architectural-sheet](../demos/03-architectural-sheet.html) | 8 | 1 | 28,117 | 27,957 | — | Pass |
| [04-paged-notebook](../demos/04-paged-notebook.html) | 9 | 0 | 27,321 | 33,367 | Yes | Pass |
| [05-mixed-composition](../demos/05-mixed-composition.html) | 13 | 2 | 45,343 | 46,973 | Yes | Pass |

CI uses actual file bytes fetched from the committed library and the public editor's session and FileWorkspace. It decodes them, checks JSON equivalence and original resource bytes, edits with normal content/composition operations, saves through native Chromium writable handles in a temporary isolated test-only origin-private directory, reopens and compares the exact authored snapshot and resource bytes, and edits/saves back to the same file a second time. Every HTML demo was also opened directly with file://, server stopped and DNS disabled. A shipped demo was reopened in the editor with Chromium's network disabled. This is not a test of the OS file chooser or a user-selected real directory.

## Acceptance F01–F20

Status is evidence-based for this prototype, not production certification. **19 criteria have automated acceptance evidence; F17 is partial because interactive native OS permission dialogs are unverified.** No physical touch/pen or manual visual acceptance is implied. Re-run the linked workflow to reproduce the full evidence. Each row refers to the suite or actual demo operation that exercises the requirement.

| Criterion | Status | Evidence/reproduction | Remaining qualification |
|---|---|---|---|
| F01 — Model | Pass | Node core tree, ID, validation, unsupported type and atomicity regressions; spatial browser safe unknown placeholder; five reopened sources validated. | Prototype schema 1; unknown content cannot be edited as a known module. |
| F02 — Module independence | Pass | Registration-only smoke types in core, spatial, authoring and format harnesses: generic insertion, property inspector, native editor commit, shared rendering and static export. | Trusted registered modules only; no arbitrary user scripts. |
| F03 — Native layout | Pass | Spatial browser checks for native horizontal/vertical flow, grid, freeform, fixed/fit/fill, nested available extents; mixed file with all three layouts. | Available/auto and nested overflow retain documented Stage 02 limits. |
| F04 — Overlap | Pass | Architectural sheet full-grid SVG spans; select covered plan, send annotation backward and forward without changing structural sequence; moodboard overlap. | No advanced hit-testing through covered geometry; hierarchy provides access. |
| F05 — Conversion | Pass | Model/spatial checks and moodboard freeform → grid → flow → freeform, native payloads and IDs preserved, remembered coordinates restored; explicit unbounded extent restored. | New positions approximate; unbounded-to-flow/grid extent conversion is explicit and reversible with history. |
| F06 — Identity | Pass | Mixed file reparent, duplicate shared image, reject ancestor cycle atomically; undo/redo; generic deletion tests. | Reparent uses default destination placement, not automatic world-coordinate preservation. |
| F07 — Views | Pass | Scroll/canvas/paged view tests, inverse camera coordinates and board/mixed view switching with identical authored snapshot. | Static export shows all pages; no interactive standalone camera. |
| F08 — Modes | Pass | Native Markdown and SVG drafts, image File operations, mode persistence and generic inspector; demo content-mode edits and composition changes. | Module tools panel rather than inline WYSIWYG; no pen/sketch module. |
| F09 — History | Pass | Moodboard text edit → move/resize → SVG edit; chronological undo and redo of exact snapshots; core invalid transaction and image-byte undo checks. | Text draft typing is not individual authored undo until commit; history is session-only. |
| F10 — Targeted updates | Pass | Spatial and authoring keyed DOM identity checks; moodboard unaffected image node remains identical through SVG edit. | Logical tree traversal/JSON snapshots still scale with document size; no full performance guarantee. |
| F11 — Presets | Pass | Built-ins, independent saved app settings/document snapshots, template clones and explicit persistence; notebook file reopens in paged/content mode and adds independent page. | App templates must be asset-free; advanced settings use JSON. |
| F12 — JSON round-trip | Pass | Native Node plain/asset-bearing JSON tests; three shipped equivalents match HTML sources and original resource bytes; actual Chromium handle read/write. | Payloads remain separate from source inspection; no linked assets. |
| F13 — HTML round-trip | Pass | Shared embedded bytes once per resource ID, verified format tests; all five shipped HTML docs edited, saved and reopened with matching source and original bytes. | Generated projection is static; no interactive editor in exported file. |
| F14 — Source-only edit | Pass | Format harness edits parsed source JSON leaving old projection untouched; ordinary file:// regenerated heading check. | Old ordinary-browser projection may remain stale until regenerated. |
| F15 — Missing projection | Pass | Format harness removes/corrupts presentation and reconstructs from source, rejects missing/duplicate markers. | No DOM scraping fallback. |
| F16 — Offline and dependency scope | Pass (automated) | Six generated HTML outputs and five shipped files opened via file:// after server stopped and DNS disabled; image decode markers, no executable script in text-only; CDP network-offline editor and shipped demo open. | Manual installed-app/device workflow and physical OS picker while offline not exercised. |
| F17 — File workflow | Partial — OS prompts unverified | Native Chromium FileSystemFileHandle in temporary test-only OPFS: open/create/write/close/read/save-back for HTML/JSON; all five demo round-trips; simulated cancellation/denial, write failure and dirty state. | Interactive OS open/save/save-as/directory chooser permissions and actual user-controlled folder on desktop require manual acceptance. No atomic replace or conflict-detection promise. |
| F18 — Safety | Pass (prototype) | Node malformed/duplicate/missing resource checks; browser inert HTML import, unsafe text/SVG, script-closing escaping, native source validation and failed-open retention. | Not a production security audit; constrained static SVG and trusted module registry. |
| F19 — Demos | Pass | Five committed HTML files generated via production adapters, three JSON equivalents; actual app import, edit, native handle save, reopen and second save-back for each; standalone offline files. | Visual/design quality remains manual acceptance. Synthetic original media. |
| F20 — Performance observations | Pass | Measured read/parse/render/serialize/write on six cases including 100/500 lightweight blocks and 120-block raster case; measured move/resize, grid span and conversion plus undo/camera. | Single headless Linux CI runner, small samples, no statistical performance or responsiveness guarantees. |

## Measured performance

Environment: GitHub Actions Ubuntu Linux x86-64 runner, AMD EPYC 7763 64-Core Processor, 4 logical CPUs exposed, 15.6 GiB RAM; Chrome/158.0.8127.36, headless Chromium, 1440 × 900 CSS-pixel viewport, DPR 1. Node 22 driver via DevTools Protocol. No external runtime dependency. Real-time measurements use performance.now; one warm-up then three measured repetitions per file. Each cell is the median in milliseconds; raw JSON contains min/max and sample count. No invented latency, frame rate or percentile guarantee.

| File | Blocks incl. root | HTML kB | Read ms | Parse ms | Render ms | Serialize ms | Write ms |
|---|---:|---:|---:|---:|---:|---:|---:|
| 01-text-note | 5 | 22.5 | 0.8 | 1 | 3.2 | 4.4 | 1.9 |
| 02-moodboard | 8 | 35.0 | 0.8 | 1.4 | 4.8 | 6.2 | 2.6 |
| 03-architectural-sheet | 8 | 28.1 | 0.8 | 1 | 3.8 | 4.7 | 1.9 |
| stress-100 | 101 | 125.3 | 1.1 | 3.2 | 10.6 | 8.6 | 5.5 |
| stress-500 | 501 | 616.1 | 2.9 | 13.9 | 42.8 | 40.4 | 12 |
| stress-120-assets | 121 | 5332.6 | 13.8 | 186 | 48.8 | 197.9 | 38.8 |

- **Read:** native handle getFile + text. **Parse:** HTML source extraction, embedded binary decoding and validation.
- **Render:** construct Engine, render in a temporary 1000×800 offscreen DOM host, wait for raster decode and force layout. This is not app cold-start or visible-paint latency.
- **Serialize:** capture snapshot and generate standalone HTML through the production adapter, including shared presentation rendering, image decode and asset encoding. **Write:** native writable stream write/close. These are separate median stages, not a measured median total.
- Stress fixtures: 100 and 500 content blocks in a fixed grid, one extra root; 120 content blocks including 40 image instances referencing six distinct 512×384 deterministic noise PNGs, 3,884,895 original binary bytes. These are synthetic stressors rather than production media or an upper bound.

| Interaction | Operation ms | Undo ms | Camera ms | Maximum observed undo ms |
|---|---:|---:|---:|---:|
| move-resize | 2.2 | 1.7 | 0.2 | 2.1 |
| grid-span | 2.9 | 2.4 | 0.2 | 2.5 |
| layout-conversion | 3.5 | 2.9 | 0.3 | 34.1 |

One warm-up and five measured repetitions. Operation includes a session transaction, keyed render/inspector reconciliation and forced layout, not the duration of a human pointer gesture. Undo restores the same pre-operation snapshot; camera pan/zoom leaves source untouched. The maximum conversion undo sample is reported rather than omitted. Neither browser process memory nor garbage collection was instrumented.

## Evaluation and trade-offs

The central architecture has held through the five compositions and full file round-trip: one authoritative tree, resource IDs and immutable bytes, separate native content payloads, layout/view registries, keyed shared rendering, chronological transactions and independent preset snapshots. The registration-only smoke module continues to pass generic rendering, authoring and export without a content-type switch in those systems. The same source can regenerate after source-only editing or a missing visual projection.

The files are small for normal synthetic content. Scaling from 100 to 500 lightweight content blocks is consistent with the cost of full logical snapshot/validation/traversal, with no evidence here that the approach needs replacement at this size. Raster-heavy parsing and serialization dominate the larger fixture. Base64 size and repeated full-string copies are deliberate costs of this single-file prototype; the data do not establish a need for a different format. If real user documents expose a bottleneck, profile resource decoding/encoding, memory and snapshot cost separately before changing architecture. The shared resource model avoids per-block binary duplication.

The editor is deliberately a simple foundation, not a polished composition environment. Key limitations include the small Markdown subset, static SVG subset, side-panel native editors, numeric controls for rotated freeform gestures, approximate layout conversion, limited nested overflow measurement, fixed reference viewport during static export, no autosave/conflict detection, no persistent handles, and app-level asset-free templates. Native OS picker permissions, manual visual fidelity, physical touch/pen, real large documents, long-session memory and cache-update behavior on physical devices need user testing. Browser security limits and 256 MiB file/128 MiB decoded resource limits remain documented in Stage 05. No production-security or broad performance guarantee.

Questions for the user's evaluation: whether the direct composition/content mode split feels natural, whether the file-first save/open and offline preview are useful in actual work, and which constraints are most noticeable with real documents. These are open observations, not a pre-scoped next prototype.

## Reproduction

From the prototype directory, Node 22+, Python 3 and Chromium:

```sh
npm test
npm run serve:tests
```

In a second development terminal:

```sh
node tests/authoring-run.mjs "$(command -v google-chrome)" http://127.0.0.1:8080/
node tests/evaluate.mjs "$(command -v google-chrome)" http://127.0.0.1:8080/ /tmp/penbook-evaluation.json
```

Open tests/browser.html?test and tests/formats.html for the prior spatial/format harnesses; the dedicated GitHub Actions workflow runs every check, offline file:// and offline editor assertions. The earlier virtual-time iframe regression could finish before async authoring checks returned; the authoring runner now waits for real Chromium completion. This changes the test driver, not the application semantics. Stage 07 remains final release/handoff and deployment verification; no additional product scope is introduced.
