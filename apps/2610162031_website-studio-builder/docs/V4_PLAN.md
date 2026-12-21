# V4 — fluent canvas

Approved and implemented on local `feature/v4`, 2026-10-17. Full local acceptance passed; human review and a separate merge decision are pending. See [V4_REVIEW.md](V4_REVIEW.md). Preserve the public print grid, shared renderer, file-backed document and sidebar properties. Studio has its own neutral white/grays/black UI with the existing blue highlight. This supersedes M8/V3's earlier restriction on direct layout manipulation.

## Approved scope

- Stable 1600px logical page with Fit width, 100%, zoom percentage, plus/minus, 10–400% cursor-anchored zoom, wheel pan, Ctrl/Cmd-wheel/pinch zoom, Space drag and middle-button pan. Remember camera per authoring scope.
- Most-specific authored selection; select then drag. Fixed-size outlines and eight resize handles. Shift-click siblings, Shift-drag marquee inside the active parent, Alt-click cycling and Select underneath context menu. Tree and breadcrumbs follow selection. Double-click text focuses its sidebar property.
- Move/resize against the renderer's resolved grid tracks, including padding, gaps and content-height rows. Temporary destination/grid/overlap cues. Immediate previews; one validated history entry on release; Escape, pointer cancellation, scope/revision changes restore without saving.
- Clamp within existing grids, at least one cell; never add tracks or rearrange neighbours. Overlap is valid. Duplicate at the same areas, regenerate all IDs and place copies on top. Delete, duplicate, arrow nudging and sibling stacking controls. Sibling order also controls reading order.
- Ctrl/Cmd-drag reparents one eligible object. Preserve span unless it must shrink to fit the destination grid. Sibling multiselection supports relative movement, duplicate and delete; no group resize or multireparent. Root objects cannot move/resize; required slots/logos cannot delete/duplicate/reparent. Source/reference Boxes move as objects; generated children stay read-only.
- One searchable thumbnail browser in the existing left panel's Images tab. Workspace library navigation and property Choose image enter it. Click chooses an active image/asset field or inspects metadata/usages; drag places an existing image. Retire the modal picker.
- Filesystem drops: single image replaces an authored Image instance or its bound current Page/Record property, preserving fit/binding. Other drops insert individual Image Items with contain fit in the hovered Box/cell. Multiple files can stack in the same cell; no automatic gallery or new tracks. Preview target, footprint/count and overlaps; reject generated destinations before uploading.
- Keep existing raster limits, safe uploads, ETags and serialized saves. One document history entry per accepted drop, including imported metadata and placement. Partial success reports per-file notes without modal interruptions. Conflict never retries stale state. Undo retains uploaded binaries.
- Minimal grouped controls, consistent cursors/status, preserved collapsible/resizable/focus panels, short 120–180ms hover/focus transitions and reduced-motion support. No animation delay while manipulating, animated typography or public motion.
- Focused camera, geometry, gesture and image-browser modules. No framework, schema migration or second layout engine. Editor state never enters canonical JSON or public output.

## Acceptance

Meaningful pure operation tests and disposable Chromium pointer journeys: camera anchoring/memory, nested/cycled/multiple selection, real measured tracks at zoom, clamps/overlap/reparent/protected objects, cancellation/history/keyboard, library and filesystem drops, bound replacements, partial failure/conflicts, reduced motion/focus and large compositions. Run the complete local release checks and inspect Studio/public desktop screenshots. No push or main merge is authorised by this implementation request.

Out of scope: free positioning, group scaling, crop tools, rich text on canvas, broad Overview/table/settings redesign and new frameworks.

## Approved editor cleanup — implemented

The follow-up screenshot/quiz established the editor-only two-bar layout, one icon-tabbed left panel, uninterrupted canvas and bottom zoom/status bar. Icons replace action/tab/mode text, while content names and property labels remain readable. JSON utilities move into the project menu; annotations move to contextual help/Advanced or are removed. Public design is unchanged. See [V4_UI_REVIEW.md](V4_UI_REVIEW.md) for implemented behaviour and full acceptance.
