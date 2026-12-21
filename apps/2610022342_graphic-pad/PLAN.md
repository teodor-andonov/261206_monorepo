# GP5 implementation plan

Status: first working build implemented and verified. Broader SVG editing coverage remains incremental work.
This is the historical first-prototype plan, not an agreed V01 release roadmap. Current scope/status and superseded decisions are tracked in [logs/roadmap.md](logs/roadmap.md) and [logs/decisions.md](logs/decisions.md).

## Document contract

One ordinary SVG XML document is authoritative. Edit SVG nodes directly and preserve definitions, nesting, namespace attributes, CSS, IDs, and unrelated markup. No Scene/Item conversion or private geometry attributes. Keep selection and decoration outside saved artwork. The user permits disposable per-file application settings inside standard SVG metadata, with individual promotion to local app defaults. XML serialization may normalize quoting and attribute formatting; semantic preservation is the first-build requirement, not byte-identical formatting.

Mount artwork in a script-disabled iframe. Keep document viewport attributes intact; pan/zoom a surrounding editor stage. Prevent links from navigating during editing. Preserve active content in source without allowing execution in the editor.

## Build sequence

1. **SVG foundation:** XML validation, DOM mutation, source snapshots for undo, safe mounting, example interoperability corpus. Validate malformed XML and references preserved through edits.
2. **Canvas experience:** floating neutral controls; pan/zoom; selection and group navigation; move/resize/rotate; shape, line/arrow, pen/freehand, text, image tools; native path-node editing; selection-aware inspector; snapping/alignment/grouping/stacking/clipboard.
3. **Files:** SVG open/save/save-as, direct file handles where supported, download fallback, external change checks, visible save/conflict state, source editor for agents/humans, original image data preserved.
4. **Frames and output:** implement the user's chosen standards-based frame model; rename/order/navigate/export; root bounds controls; SVG and PNG crops; vector PDF through svg2pdf.js/jsPDF with explicit unsupported-feature handling.
5. **Acceptance:** meaningful preservation/history/file tests; production build; browser gestures, native file reload, node/text editing, frames, crop and PDF inspection; portable build check; document the actual limitations and remaining roadmap.

## Decisions and boundaries

- Confirmed: local-first browser app with a single portable HTML build.
- Confirmed: standard named `<view>` elements define independent export regions. Names use `<title>`; document order defines page order. Other applications may not recognize views as artboards.
- Confirmed 3 October: disposable file settings metadata is allowed; geometry and rendering must stay native SVG. Text frames use nested SVG viewports; image placeholders/fitting use native image viewports and preserveAspectRatio.
- Plain arrows use native markers. Automatic connector bindings are excluded unless separately discussed.
- Text uses native text/tspan with explicit line breaks. Automatic reflow/threaded text requires a later decision.
- Image embedding via standard data URLs is available for portability. Existing linked references are preserved; unresolved relative resources must be reported.
- New shapes and path edits use native SVG geometry. Imported styles/filters/masks remain preserved; specialized editors can be added incrementally.
- Boolean operations, advanced typography, CAD exchange, architectural dimension constraints, and full animation authoring are later work, not implied complete in this first build.

## Verification criteria

- Open a SVG with gradients, clip paths, masks, symbols/use, transforms, text, images, comments, custom namespaces, and scripts; edit an unrelated shape; save preserves source semantics and scripts never run in editor.
- Each gesture has one undo entry, and cancel restores its starting state.
- Transform selections under nested groups without corrupting coordinates; source edits reopen as visible artwork.
- Frames do not become visible document decoration; outputs preserve vector geometry when conversion supports it.
- Save compares disk content with the last read/written version before overwrite and exposes conflict recovery.
- Test no-frame and multipage outputs, exact bounds, unit conversion, and unsupported conversion cases.

Implementation proceeds as a coherent first build. General SVG compatibility is ongoing work and must not be represented as complete support for every SVG feature.

## Delivered and next work

The 3 October UI revision uses compact Lucide controls and Figma, tldraw and Janvas as references. Path-node editing is intentionally hidden for now. Root bounds controls have been removed from the interface; named frames supply page regions. Tool variants, remembered properties, HSL appearance, native pressure outlines and grid-stepped integer geometry are implemented. See VERIFICATION.md for the browser coverage and remaining limitations.

The five build stages have prototype implementations with incomplete acceptance coverage. See VERIFICATION.md for historical checks and explicit gaps. Node editing was exercised in the early build but subsequently hidden at the user's request; it is not a currently exposed tool. Native file-picker/polling and direct file-origin portable operation still need manual acceptance. These stage summaries do not establish V01 completion.

Next: user review of the floating interface and editing feel; exercise real SVGs and the native save flow; verify PNG and external application round trips; improve stroke/effect bounds. Then expand pen curves, gradient controls, rich typography, custom PDF fonts, and other visual editors in response to actual use. Discuss persistent connectors, CAD constraints, or private semantics before implementation.


3 October focused revision: active-tool repeat-click popovers, whole-object eraser, toolbar property matching, independent paint opacity, browser UI visibility and Tab focus mode, native image crop editing, and a separate lazy/cached page overview replace the planned preview/text panel toggle. Reference images and applied lessons live in references/ui/.
