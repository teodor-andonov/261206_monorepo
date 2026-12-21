# User comment audit - 3 October 2026

This audits the UI/UX comments across the recent rounds against the current implementation. Later choices replace earlier ones: the three-dot menu was removed; repeat-click replaces double-click tool menus; Frames is text-only with a separate page overview. Browser evidence from earlier revisions remains applicable unless the behavior changed. See VERIFICATION.md for evidence and coverage limits.

| Comment / current requirement | Current behavior and evidence |
| --- | --- |
| General SVG editor, browser app, portable HTML | SVG DOM is authoritative; production single HTML builds. Foundation/lessons/brief are documented. |
| Native geometry; disposable settings metadata allowed | Geometry, paths, clipping, fitting, opacity and named views remain standard SVG. Metadata is optional and documented in AGENTS/README/BRIEF. Metadata-removal tests preserve crop geometry. |
| Named independent export frames | Standard view/title regions; moving a frame does not move artwork. Frame/PDF checks recorded. External artboard recognition is not guaranteed. |
| No GP5/Studio title chrome or SVG-view explanatory notes | Removed from editor chrome. Sample artwork still has its own text; it is document content. |
| No permanent bottom-left tips | Removed. Temporary save/error notifications remain for actionable feedback. |
| Expose top actions; no duplicate overflow/menu/export button | Compact icon bar; no three-dot menu or oversized Export. Frames, Properties, grid, separate snaps, source, output and settings are exposed. Narrow layout inspected. |
| Gray UI, one configurable highlight | Neutral CSS and per-file accent setting. Existing local defaults can intentionally supply a colored accent. |
| Lucide rounded icons, tighter spacing and small radii | Actual Lucide paths with round caps/joins; compact 32px toolbar buttons. Frame/action icons also use Lucide. Browser screenshots reviewed. |
| General HSL palette instead of fixed artistic palette | Palette hue step/saturation/lightness are file settings; HSL editing is default, with RGB/Hex choice. Neutral swatches remain available. |
| Settings stored in file with per-row app promotion | Grid, palette, font, format and interaction rows have individual app-default buttons. File metadata round-trip tests pass. Browser UI visibility is deliberately local, outside artwork undo. |
| Single settings menu, no root page/physical bounds or duplicated source actions | One Document settings dialog. Frames define export page regions; root SVG attributes stay preserved in source. |
| Visible adjustable grid, independent grid/object snapping | Grid toggle and grid size, separate snapping toggles; grid previously visually verified. Integer point rounding also applies when snaps are off. |
| Persistent tools unless Return to Select enabled | File setting defaults off. Drawing-tool properties appear immediately; per-tool style metadata remembers settings. |
| Smooth pen/freehand, no drawing selection frame | Freehand smoothing emits standard cubic paths; pressure emits filled SVG outlines. No resize box during drawing. Pen is currently straight-segment path authoring, separate from Freehand. |
| Pressure sensitivity with mouse simulation | Freehand option uses stylus samples or mouse speed. Mouse and native-path validity verified; physical stylus remains manual. |
| Whole units; no stroke-dependent dimensions; grid increments | Visible X/Y/W/H are integer geometry bounds excluding stroke/markers. Arrows/wheel/nudges use grid spacing. 175 -> 195 with grid 20 and stroke 20 was verified. Native curves/transforms and proportional crops can contain fractional SVG values. |
| All numeric inputs use wheel/arrows consistently | Shared number handlers; other number fields step by one, with limits. Geometry uses the document grid step. |
| Logical Fill/Stroke controls and opacity | Separate compact rows, enable/remove, shared color popover; native fill-opacity/stroke-opacity plus overall opacity. Browser verifies .3/.8 while overall is 1. None/Mixed/Gradient/Pattern are explicit. |
| Remove visual path-node tool | Removed from toolbar/inspector/shortcut activation. Source remains available. |
| Grouped shapes/line/drawing tools; last variant stays | Rectangle/Ellipse, Line/Arrow, Pen/Freehand share buttons and file settings. Current repeat-click popovers work. Audit fixed stale double-click text after switching variants. |
| Match properties is a tool | Toolbar placement before Frame. Selected targets retained; source click applies compatible appearance and returns to Select. Geometry remains unchanged. Audit fixed fitting match for native image crop frames. |
| Current toolbar order and no extra divider | Select, Hand, Pen, Eraser, Text, Shape, Image, Line, Match, Frame. No toolbar divisions. |
| Eraser after drawing tools | E erases whole objects/groups/image frames within editing scope. One gesture/undo; Escape cancellation verified. Frames and definitions are excluded. |
| Image fitting and placeholder replacement | Native image/viewport; Contain/Cover/Stretch work. File-picker replacement preserves frame/placement. Audit fixed SVG drops being routed to document open over an image. SVG-drop routing unit test passes; native OS drag gesture still manual. |
| Merge Image frame and Insert image | One Image group; repeat-click opens both choices. Insertion returns to Select; cancel creates nothing. |
| Double-click image to reposition/scale inside frame | Native nested SVG clip, fixed outer frame, proportional inner handles. Commit/cancel/undo and replacement verified. Unsupported effects/animations are preserved and conversion is refused. |
| Text contained in a frame without stretching; single-click creation | T creates text on one click; native text/tspan. Optional nested SVG text frame clips text and resizing keeps font size. Explicit newlines; automatic wrapping was not requested/implemented. |
| Modifier-drag duplicates objects | Alt-drag copy verified in prior UI pass, with separate IDs and undo. |
| Properties can be hidden | Top toggle; remains hidden when tool/selection changes. Browser verified. |
| Canvas-only UI toggle | Top button and Tab; Tab/Escape restore previous panel visibility. Editor decorations are hidden and canvas editing remains available. Verified. |
| Frames compact, no redundant Show Everything | Text-only names with hover/focus/selection actions. Removed duplicated Fit-all action; bottom-right Fit stays. |
| Separate PowerPoint-like page grid, adjustable preview size | Grid button beside Frames opens Pages modal with size slider. Cached/lazy previews; click navigates. Supersedes the earlier preview/text panel switch. Browser verified. |
| Figma, tldraw, Janvas visual references saved | Three reference screenshots plus sources/applied lessons in references/ui. Compact paint rows, floating tools and contextual detail follow the agreed direction. |

## Gaps found and corrected in this audit

- Switched tool variants still advertised double-click. They now advertise repeat-click.
- SVG image drops always opened a document. Drops over an image now replace it; elsewhere SVG remains document-open. Routing is tested, including missing MIME types. Native viewport geometry also identifies empty crop areas for image replacement and selection.
- Appearance matching skipped standard fitting on cropped image frames. It now resolves the target image dimensions and applies native fitting without copying frame geometry. Custom crop geometry is intentionally not copied by a properties tool.
- Empty crop areas were not consistently hit targets. Native viewport bounds now keep a blank crop selectable/editable and usable as an image replacement target; re-entering a fully blank frame was verified in the browser.
- README retained the old toolbar order and gesture description. It now agrees with the current UI.

## Remaining verification and native-SVG limits

These are coverage limits, not hidden missing UI controls: physical stylus pressure; native OS image drag-and-drop; native file saving/polling; direct file-origin portable operation; and exchanges through Photoshop, Illustrator and CAD. Rich effects and animated or CSS-controlled image crops remain source-editing cases. SVG views may not be recognized as artboards elsewhere. PDF exact custom fonts and unsupported effects remain documented conversion limits.

The pen tool currently authors straight-segment paths; Freehand has smoothing and pressure. Text frames clip rather than auto-wrap. The integer requirement applies to displayed frame/object bounds and input steps; native curves, rotations and aspect-preserving image crops retain necessary SVG precision.
