# V4 local review

Implemented on `feature/v4`. Local `main` and GitHub remain untouched. V4 awaits the user's hands-on/visual review and separate merge decision.

> The subsequent [minimal editor cleanup](V4_UI_REVIEW.md) supersedes the shell/toolbar arrangement described here. Fit/100%/zoom are now in the bottom zoom menu, Layers shares the left panel, and mode/tab/action buttons use icons. Canvas behaviour remains the same.

## What changed

The Design canvas now supports pan/zoom, direct grid movement, eight resize handles, sibling multiselection, marquee, reparenting and stacking. Moves preview immediately without easing or document writes. Resize/reparent/drop footprints show the proposed destination, actual grid and overlaps. Completed gestures validate once at the history boundary; cancellation never saves.

The left panel has Workspace and Images tabs. Image library navigation and Choose image open the same searchable browser; metadata/usages stay in Properties. Existing images drag onto the canvas, and filesystem drops import/place supported raster files. One file on an Image changes that instance or its bound Page/Record property while retaining fit and binding. Multiple files become individual contain-fit Items and may stack. Rejected files produce inline notes, accepted files remain usable, and one Undo restores the document while retaining uploaded binaries.

The UI uses neutral panels and one blue highlight. View controls stay compact; duplicate/delete/stacking actions live in the Selection/context menu and keyboard shortcuts. Properties stay in the sidebar. Focus mode, panel resizing and tree navigation remain available. Short hover/focus transitions respect reduced motion.

## Try it

Run `npm run dev`, open <http://127.0.0.1:5173/>, and choose a Page → Design. The initial camera fits the existing 1600px logical page to the available width. The public layout is never rewritten to fit the editor.

| Action | Interaction |
|---|---|
| Select / move | Click an authored object; drag the selected object |
| Resize | Drag one of the eight handles; one cell minimum |
| Pan | Wheel/trackpad, Space-drag, or middle-button drag |
| Zoom | Ctrl/Cmd-wheel or trackpad pinch; toolbar Fit width / 100% / − / + |
| Select siblings | Shift-click or Shift-drag marquee in the active parent |
| Select behind | Alt-click repeatedly, or right-click → Select underneath |
| Move into another Box | Ctrl/Cmd-drag one selected object |
| Nudge / duplicate / delete | Canvas focused: arrows / Ctrl/Cmd-D / Delete or Backspace |
| Stacking | Selection menu or right-click → Bring forward / Send back |
| Edit text | Double-click to focus its sidebar field |
| Cancel | Escape, pointer cancellation, scope change or incompatible revision |
| Place images | Drag from Images, or drop files into an editable Box |

Canvas gestures never grow rows/columns or rearrange neighbours. Stacking also changes DOM/reading order. Roots stay fixed; required slots/logos cannot delete, duplicate or reparent. Generated source/reference contents are read-only; their authored Box remains movable/resizable. No group resizing, multiple reparenting, cropping or direct text editing was added.

## Validation

- **186/186 Node tests passed**, including seven new camera/grid/transaction regressions.
- Existing public DOM/wheel, M8 structure/large-tree/history/security and all six V3 authoring journeys passed.
- **17 named disposable Chromium V4 journeys passed** using real mouse, keyboard and drag/file events: anchoring/pan/memory, nested/cycled selection, move/clamp/overlap/undo, resize/Escape, sibling operations, reparent, uneven rows/marquee, image browser/binding, insertion/generated rejection, multi-file partial success/one Undo, filesystem bound replacement, reduced motion/root protection, context/reading order, scope/slot/logo protection, a 320-item pointer drag, and external revision/upload conflict.
- **All 11 full release audit steps passed** in `release/reports/261017-0231_m17-release-audit.json`: validation, source immutability, snapshots/restores, Node/Chromium, both indexing modes, root/Pages/custom-domain output, private-file exclusion and independent ZIP integrity. The utility retains its historical M17/V2 report label.
- Canonical JSON, public renderer, public CSS and build implementation have no diff from accepted V3. Five desktop public captures match V3's content pixels. Home/Work/Journal match the complete PNG hashes; Project/Post have differences confined to Chromium's rightmost two capture pixels. Comparison manifests are in `release/review/v4-public/`.

## Screenshots

Generated review artifacts remain ignored, local files. Agent inspection and automated checks do not substitute for human signoff.

- `release/review/v4-studio/home-focus.png` — actual Home with sidebar properties and minimal focused canvas.
- `release/review/v4-studio/home-images.png` — actual Home with the unified Images browser.
- `release/review/v4-studio/selection-menu.png` — compact contextual actions.
- `release/review/v4-studio/project-canvas.png` — actual Balkan House composition.
- `release/review/v4-public/` — five desktop public captures and comparison manifests.

The existing clipping diagnostics remain visible; V4 does not silently change authored copy, typography or geometry. Image placeholders are the project's existing registered media. Mouse/keyboard and emulated reduced motion are tested; physical trackpad/device and broader assistive-technology QA remain hands-on review work.
