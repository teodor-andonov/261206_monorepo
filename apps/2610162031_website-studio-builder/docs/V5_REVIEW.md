# V5 — editor refinement

Implemented locally on `feature/v5`, starting from V4's Content Box commit `c195952`. Local main remains at accepted V3; no V4 merge, push or publication was performed. This sprint refines the current editor. Layout presets, automatic arrangement, new libraries and cross-page clipboard tools are deferred.

## What to try

- Hover objects on the canvas: a subtle blue editor outline identifies the object a click will select. Its visible Layers row highlights too. Hover a Layers row to locate its object. Hover never changes website outlines, selection or JSON; selected objects retain their stronger selection frame.
- Select a nested object and open Selection actions → **Select parent**. Menus support arrow keys, Home/End, Tab, Enter and Escape. Protected objects have disabled destructive actions. Canvas selection reveals its Layers row without scrolling on hover.
- Open an ordinary Component in Design and Preview: it appears without unrelated site header/footer. Navbar/Footer Components remain isolated too; Page and Template Preview retain their intended website context.
- Change text in Properties: the field remains mounted, preserving focus and caret. Other necessary view refreshes retain same-document camera, scroll and inspector disclosure state. Changing documents or selected objects does not carry stale control focus across them.
- Select an Image with Cover fit. Drag the marker in the sidebar's **Image position** preview or use Horizontal/Vertical percentages. The marker supports arrows (1%) and Shift-arrows (10%). A completed pointer gesture is one undo step; Escape/pointer cancellation restores its starting point. Switching documents or an external file change cancels the preview. Reset returns to centre.
- Switch to Contain: positioning controls disable while retaining the saved position. Switch back to Cover to reuse it. Replacing an asset preserves instance framing and bindings; no source file is cropped or changed.
- Inspect Undo/Redo tooltips for action names. Save feedback distinguishes editing, saving locally, saved, invalid, external changes and recovery. A pending save finishing does not hide a newer invalid field. Short menu/tooltip fades respect reduced motion; manipulation remains immediate.

Screenshot inspection also found and fixed an existing initial Layers bug: an undefined multiselection state toggled the selection class onto every row. No rows are marked selected before the first selection now.

## Storage and compatibility

Image Items may have `focalPoint: {x, y}`. Both coordinates are finite percentages in 0–100; unknown keys, malformed pairs and use on other node types are rejected. Omission means centre. This is instance-owned framing, not asset metadata or a style definition. The shared renderer emits validated `object-position` for Cover and leaves Contain centred. Old documents need no migration and their public HTML remains unchanged when no position is authored.

History descriptions, hover, focus, panel disclosures and camera state are editor state and never enter site JSON. The local server allowlist includes the three small shared/editor modules; no framework or public dependency was added.

## Review screenshots

- `release/review/v5-studio/canvas-hover.png` — one target and one corresponding Layers row.
- `release/review/v5-studio/image-position.png` — sidebar image position with canvas selection.
- `release/review/v5-studio/component-preview.png` — isolated ordinary Component.

Run `node scripts/v5-studio-check.mjs --capture` to recreate these using disposable data. Normal browser acceptance captures screenshots only on failure. Human visual review remains separate from automated acceptance. See the [development log](logs/2026-10-17-v5-editor-refinement.md) for final verification evidence.

## Local acceptance

192 Node tests, the existing browser suites plus eight V5 Chromium scenarios, and all 11 release steps passed. Report: `release/reports/261017-2250_m17-release-audit.json`. All 10 canonical public routes match V4 HTML exactly. Three Studio and five public desktop captures were agent-inspected; human signoff is pending. Public capture manifest: `release/review/261017-2251_m17-visual/review-manifest.json`.
