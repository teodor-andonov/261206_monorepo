# Graphic Pad 05 — project brief

Created: 2 October 2026, 23:42 BST.
Status: first working browser prototype implemented. See PLAN.md and VERIFICATION.md for scope and checks.
Current status and release planning: [logs/status.md](logs/status.md), [logs/roadmap.md](logs/roadmap.md). This brief retains the original product intent; later decisions are consolidated in [logs/decisions.md](logs/decisions.md).
Working name: Graphic Pad 05 (GP5).

## Intent

Build a general SVG editor for designers and architects: a fluid graphical board for diagrams, sketches, illustrations, and layouts. It should feel immediate, calm, and unusually easy to use, while offering precise vector editing when needed.

The document is an ordinary `.svg` file. Its visible artwork is the editable source. People and agents work on the same SVG elements. There is no separate scene JSON, hidden duplicate artwork, proprietary document extension, or mandatory GP-specific schema.

Success means the editor is enjoyable for everyday visual work and its files remain useful outside the editor.

## Native SVG requirement — confirmed

Keep geometry and actual SVG rendering/functionality native and vanilla as much as possible. The user explicitly permits disposable settings metadata (3 October 2026): grid, palette, font defaults, and interaction preferences can be saved inside standard SVG metadata. Losing this metadata in another editor must only reset preferences; it must never change or damage geometry. Settings default to the file, with individual controls to promote values to local app defaults. Discuss deviations that affect meaningful geometry/rendering semantics before adoption. The user selected standard named views as independent export regions; other editors may not recognize them as artboards.

See [LESSONS.md](LESSONS.md) for the GP1–GP4 review, specific code reuse candidates, and compatibility decisions. Prioritize GP2's direct-DOM architecture, GP3's preservation/conflict lessons, and GP4's board/UI concepts.
## Audience and everyday work

- Designers composing graphics, presentations, diagrams, and page layouts.
- Architects arranging concept sketches, reference images, annotations, and presentation sheets.
- People collaborating with agents that generate or edit SVG directly.

Typical session: open or create a board, draw and arrange objects, add text and images, define a few frames, then save the SVG or export selected regions as pages.

Precision should be available through dimensions, transforms, alignment, guides, and snapping. The first release is a graphics editor; CAD drawing exchange, constraint solving, and architectural model semantics require separate decisions.

## Experience and interface

The canvas fills the application window. All controls float above it. Panels do not turn the workspace into a conventional docked desktop layout.

| Location | Purpose | Behavior |
| --- | --- | --- |
| Bottom | Compact drawing and selection tools | Clear active tool, generous targets, additional tools revealed on demand |
| Right | Selection properties | Responds to object type and multi-selection; shows only relevant controls |
| Left | Frames/artboards and navigation | Compact text rows; thumbnails in the separate page overview; ordering and export selection |
| Top | Document and general controls | Open, save, export, undo/redo, grid, snapping, view controls |

Visual direction: hyper-minimal, modern, restrained, predominantly neutral chrome. Typography, spacing, subtle surfaces, and selection feedback provide hierarchy. Artwork supplies the color.

Minimal should mean fewer interruptions and clearer decisions. Essential controls must remain discoverable. Keyboard shortcuts, tooltips, context menus, and progressive disclosure support the interface.

Interaction priorities:

- Smooth pan and zoom with stable cursor focus and legible selection handles.
- Immediate selection, dragging, resizing, rotation, and direct text editing.
- Predictable click, double-click, marquee, group navigation, and Escape behavior.
- One undo step per completed gesture; reliable redo.
- Useful snapping feedback without unexpected jumps.
- Comfortable mouse and trackpad use; touch and pen requirements to be decided.
- Panels adapt to window size and can be hidden for uninterrupted canvas work.

## References

- **tldraw:** reference for interaction ease and floating canvas controls. This is a product reference, not a request to adopt its document format or implementation.
- **Canva:** reference for approachable layout tools and revealing power without overwhelming the user.
- **Janvas:** reference supplied by the user for general SVG authoring, page work, and designer/architect workflows. Its feature breadth is useful to study; GP5's initial scope is smaller.
- **Figma:** reference for compact contextual properties, clear Fill/Stroke rows, and progressive disclosure. Keep the floating board; do not adopt private geometry semantics.

Confirmed UI direction, 3 October: compact utilitarian spacing, small radii, rounded Lucide icons, directly exposed top controls, one Document settings menu, grouped tool variants opened by clicking the active tool again (superseding double-click), immediate remembered tool properties, and icon actions. Geometry inputs display whole SVG units and step by grid spacing; stroke/marker extents do not define object size. Frame regions supply page sizes; root viewport/physical size controls are not exposed in the main UI.

[Janvas home](https://www.janvas.com/en/home), [drawing tools](https://www.janvas.com/draw-edit-svg/en/tools.html), [file operations](https://www.janvas.com/draw-edit-svg/en/file-menu.html).

## SVG document principles

1. Save standard SVG XML. Visible SVG elements and their styles are authoritative.
2. Edit existing nodes and references directly. An internal selection/history model is allowed, but saving must not reconstruct the entire document through a reduced proprietary scene format.
3. Preserve unrelated elements, IDs, namespaces, definitions, styles, references, and useful existing metadata. Avoid destructive normalization or flattening on open/save.
4. Support meaningful direct edits to common shapes, paths, text, images, groups, and transforms. A general SVG editor needs real path/node editing, not just a fixed set of primitive boxes.
5. Preserve richer imported artwork while editing support grows. Report specific limitations honestly; do not silently discard content or permanently treat every unfamiliar object as uneditable.
6. Do not execute imported scripts or event handlers in the editing surface. Define handling of external resources explicitly and disclose any required document changes.
7. Keep editor handles, guides, grid, frame boundaries, and selection decoration out of exported artwork.
8. Keep files readable for agent edits where practical. Stable IDs, localized changes, and ordinary SVG structures matter more than byte-for-byte formatting preservation.

SVG is broadly exchangeable, but identical appearance and editability across every application are acceptance questions, not guaranteed properties of the extension. Fonts, filters, masks, CSS, and external resources need representative exchange tests. Photoshop, Illustrator, and CAD applications are target workflows to verify individually; CAD may require a future conversion format.

## Board, frames, and pages

The workspace feels infinite. A saved SVG has a finite root viewport/viewBox; the editor's camera is independent of that viewport. Define how document bounds are set or expanded without moving existing artwork.

Frames are named rectangular regions over the board. In the interface, frame/artboard and exported page refer to the same region. A frame is primarily a navigation and export boundary, not automatically an object container.

Expected behavior:

- Create, rename, resize, duplicate, and arrange frames spatially.
- Move or resize an export boundary without moving its artwork by default.
- Define page order separately from object stacking order.
- Export a frame as a standalone cropped SVG, PNG, or PDF page.
- Export several frames as a multipage PDF.
- Allow artwork outside frames and artwork that crosses a frame boundary.

### Standards constraint and initial proposal

SVG has no universal artboard/page element or interoperable multipage document model. A `<g>` groups objects; a nested `<svg>` establishes a viewport. Neither universally means an application artboard.

The **confirmed model** uses standard `<view>` elements with IDs, viewBoxes, and `<title>` names for export regions. Their document order defines GP5's page order without changing artwork stacking. The editor draws frame overlays; normal artwork remains on the shared board.

`<view>` is a standard named-view mechanism, not a promise that another editor will recognize GP5 frames as artboards. Test naming, ordering, rendering, and preservation before adopting this convention. Any GP5 interpretation must be documented openly. Do not introduce private metadata or a sidecar to solve gaps without discussing the tradeoff.

An alternative is nested `<svg>` containers for artboards. This naturally represents local coordinates and viewport clipping, but makes artboards containers and complicates overlapping/shared artwork and moving a frame independently. Compare these alternatives with a small real SVG example before implementing the page model.

Sources: [SVG document structure](https://www.w3.org/TR/SVG2/struct.html), [SVG views and linking](https://www.w3.org/TR/SVG2/linking.html).

## Concepts that need explicit compatibility decisions

| Concept | Standard SVG representation | Remaining decision |
| --- | --- | --- |
| Arrow appearance | Paths/lines and markers | SVG does not encode automatic endpoint attachment to other objects. Start with ordinary arrows; persistent smart binding needs a separate proposal. |
| Text | Text, tspans, and text paths | Automatic wrapping and rich layout need editor behavior. Choose a portable SVG output and distinguish it from richer layout semantics. |
| Image fitting | Image viewport, preserveAspectRatio, clipping | Decide embed/link policy and portable crop behavior; preserve linked images on import where possible. |
| Groups and reuse | g, defs, symbol, use | Preserve structure and offer understandable editing of instances versus definitions. |
| Frames/page order | Confirmed named views; document order is page order | No universal artboard interchange; cross-application acceptance remains open. |
| Grid, snapping, camera, selection | Editor state and authorized disposable settings | Per-file settings may use removable metadata; browser panel visibility stays separate from artwork. |
| Physical dimensions | SVG units and viewBox | Establish unit conversion, page size, and PDF dimensions; architectural scale is an additional workflow. |
| Multipage output | Separate SVGs or PDF | Multipage PDF is generated output; a single ordinary SVG remains the board document. |

## Initial scope and sequence

### First: validate the foundation

Create a small SVG interoperability corpus with shapes, editable paths, nested groups/transforms, text, images, gradients, clipping, masks, and reusable symbols. Open, make a localized edit, save, and compare rendering. Prototype the frame alternatives. Confirm that the file remains ordinary SVG and that unrelated content survives.

### Then: build the core editing experience

Selection, multi-selection, transformations, group navigation, stacking, duplicate/copy/paste, undo/redo; shapes, line/arrow, pen/freehand, basic node editing, text, and images. Add the floating UI, selection-aware properties, grid, guides, snapping, alignment, and numeric controls. Saving and reopening must be dependable from the beginning.

### Then: complete the board-to-page workflow

Frame management, navigation, crop correctness, physical page dimensions, standalone SVG/PNG export, and multipage PDF. Prefer vector PDF output where feasible and document any raster fallback.

### Then: deepen vector authoring

Boolean operations, more capable node editing, gradients, clipping/masks, symbols/instances, and richer typography, prioritized through real projects. General SVG compatibility must grow alongside these tools.

Agent rendering/export commands can follow once editor and exporter behavior agree. Agents should already be able to edit ordinary SVG without learning a GP-specific scene format.

## Acceptance examples

- An agent changes visible SVG text, geometry, or styles; reopening shows that change.
- An imported SVG survives open/save and a localized edit without losing unrelated artwork or definitions.
- A diagram can be created and rearranged without fighting selection or snapping.
- A layout with text and images can be edited on the board and exported through three frames.
- Moving an export region does not unexpectedly move content.
- Saved SVG renders outside GP5; selected exported files are checked in actual target applications.
- Exported page bounds, order, and physical dimensions match the editor.
- Repeated gestures, undo/redo, save/reopen, and external file edits remain reliable.
- The interface stays usable at different window sizes and feels smooth on representative working documents.

## Next design decisions

The direction is agreed; these details remain proposals:

1. Confirmed: named views for independent frames, with names and page order.
2. Confirmed: local-first browser app and portable HTML. The first build uses TypeScript, Vite, and direct SVG DOM editing.
3. Define the first-release SVG editing coverage and preservation policy with actual sample documents.
4. Set text, image resource, physical-unit, and PDF export expectations.
5. Make a small interface prototype and exercise the pan/select/draw/properties flow before committing to the full build.

## Relationship to GP04

GP5 is a new project and a deliberate return to SVG as the editable source, with broader vector editing and stronger experience priorities. GP04 remains available as a reference for interactions, export lessons, and earlier experiments. Reuse code only when it supports SVG fidelity; do not carry over the `.gpad` source model as the persistence foundation.

