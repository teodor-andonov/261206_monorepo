# Unified properties and five editable slots

Created: 29 October 2026 23:13, Europe/London.

## User direction and implementation

The user requested a clean, ordered, unified UI: collapsible contextual properties, important/core properties first, tool-specific controls after and generic controls last; applicable controls only; immediate updates when selecting a tool; sticky appearance/tool settings; and general five-slot presets with encoded/browser/file tiers. Browser use remains restricted to explicit requests. Work is local on `dev/unified-properties`, based on `main-local` after the published Pen and Flow cycle.

Extracted contextual rendering into `inspector.ts`, settings into `settings.ts`, and generic preset definitions/validation/precedence into `slots.ts`. The single inspector groups position/size, appearance, text, relevant secondary tool controls, arrangement and object/general options. Raw tag names and labels such as Δ°, Dash and Tracking are replaced with consistent English names. Pen/Freehand mode, smoothing and pressure now live in the Drawing category; the active drawing-tool button opens/collapses that category rather than a separate settings popover. Tool selection shows properties immediately, including typography and stroke options before drawing. Pan/eraser/match/frame/image contexts omit unrelated paints, text or stroke controls. Unsupported path editing remains hidden/preserved.

Five slots are implemented for colour, stroke width, opacity, font size, corner radius and smoothing. Existing exact-value controls remain. Each compact five-button row has one edit button opening a five-value form. Colour slots replace the generated hue/saturation/lightness palette controls and fixed quick-stroke strip. HSL remains the preferred format for representable opaque colours; named, translucent and specialised paints are not misrepresented as opaque HSL. Slot sets share definitions across applicable controls rather than duplicating separate colour palettes.

Precedence: encoded Built-in defaults → App defaults in browser localStorage → Document settings in existing disposable SVG settings metadata. Slot inheritance stays sparse: unedited app slots are not silently written as file overrides. Inspector edits are undoable file overrides; App-default edits do not modify current SVG/artwork. Per-property reset reveals the lower tier. A single settings entry exposes Document settings/App defaults scopes, and tool styles can be explicitly promoted without copying file-local URL paints into browser defaults. Legacy palette metadata remains readable/preserved but its obsolete controls are removed.

Appearance changes carry forward across compatible tools. Selected-object changes also update remembered styles; stroke cap/join/dash, rectangle radius and text line spacing now feed native creation. Multi-selection updates remember compatible styles, and the line tool keeps fill disabled. Identity, position and transforms do not carry forward. Collapsible group state belongs to browser UI state, outside document history and artwork.

## Validation and limits

`npm run check` passes: **98 tests across 18 files**, TypeScript/build and generated-build checks. Added tests cover five-slot precedence/copy safety/validation, sparse SVG metadata and preservation, app defaults without artwork changes, undoable document overrides, immediate tool controls/applicability/category order, disclosure state outside history, sticky selected-object paints/caps/radius, absence of a separate pen settings panel, replacement of palette generation, and truthful named/translucent paint display. Updated the prior path-inspector fixture to include an actual stroke before expecting stroke-only controls. `git diff --check` passes.

No browser, screenshot or real interaction review was performed, as requested. DOM tests establish structure/state behaviour, not visual acceptance. No merge to main-local, runtime release preparation or push is part of this UI cycle. Public `main` remains `6c8a5c7`. New disposable test output belongs under ignored test-artifacts; no generated screenshot was substituted for running UI evidence.

Next: user review of the chosen terminology and layout direction; actual browser review only if explicitly requested. Keep remaining previously documented native-file/PWA/hardware acceptance separate from these automated results.

## Publication requested at 23:15

The user explicitly said “publish”. Merged development checkpoint `4c498b5` into local main-local as `abb03af`. `npm run prepare:release` repeated all 98 passing tests, TypeScript and build. Inspected exactly six runtime paths: `.nojekyll`, `index.html`, `manifest.webmanifest`, `sw.js` and both icons. Portable `dist/graphic-pad.html` remains local. Pushed only `git push origin main`, successfully advancing runtime history from `6c8a5c7` to `5b472b958f8d209e6af9ac9a84ac218fe8ee4894`. No source branch/history was uploaded. [Pages deployment](https://github.com/teodor-andonov/261028_gaphic-pad/actions/runs/40971871978). Browser opt-in remains in force; deployment checks use HTTP/API only.

Pages completed successfully for the exact release head. Cache-busted HTTP downloads of the HTML, worker, manifest and both icons match the local build SHA-256 hashes. Disposable checks are in ignored `test-artifacts/261029-2315_unified-release/`. No browser or fresh visual acceptance is claimed. Source remains local on main-local; [live app](https://teodor-andonov.github.io/261028_gaphic-pad/).
