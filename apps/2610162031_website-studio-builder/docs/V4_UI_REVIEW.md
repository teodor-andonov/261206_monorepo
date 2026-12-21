# V4 editor cleanup

Implemented on local `feature/v4`, following the user's annotated screenshot and approved plan. **Editor only:** no website typography, copy, geometry, authored Box outlines or public rendering changes.

Subsequent approved refinement: [Content Box assembly](logs/2026-10-17-content-box-assembly.md) removes redundant template/public Main wrappers. The editor-only statement above describes this earlier cleanup pass.

## Editor structure

- **Global bar, 48px:** Studio/project menu, undo/redo, left/right panel toggles, Focus and a quiet save indicator. JSON import/export, project JSON, settings and build-preview utilities live in the project menu. Conflicts/errors retain visible messages and recovery actions.
- **Document bar, 44px:** current document, relevant scope/sample selectors, add action, icon-only modes and document actions. Scope JSON and shared-template navigation live here.
- **One left panel:** icon tabs for Workspace, Layers and Images. Content names remain text. The panel is resizable; Layers is available in Design and the preferred Design tab returns after leaving Preview/Fields/JSON.
- **Central canvas:** directly below the document bar, with no editor heading, inset toolbar, rounded frame or outer editor padding. Website Boxes inside the artwork remain authored design.
- **Bottom bar, 28px:** quiet contextual feedback/diagnostics and a zoom menu containing Fit width, 100% and zoom steps.
- **Properties:** Content, Layout and Appearance groups; IDs, raw source/bindings and ancestry under Advanced. Image values use one thumbnail/name browser control plus a clear action; clearing a bound image preserves its binding. The grid picker is available on demand beside the grid-area values.

Defaults are 256px left / 288px right; existing widths are retained within 220–420px. Focus and panel visibility remain editor-local. Shared helpers provide SVG icons, hover/focus tooltips and keyboard menus. The editor uses neutral surfaces, one blue highlight and sans-serif labels; the website keeps its existing print system.

## Verification

- **186/186 Node tests passed.**
- Public DOM/wheel, legacy M8, six V3 authoring journeys and 17 V4 canvas journeys passed. M8 checks now exercise the tabbed three-column shell and relocated controls; editing/history/protection checks remain intact.
- Six additional Chromium UI journeys passed: exact shell/canvas bounds at 1280×800, 1440×900 and 1600×1000; tab keyboard navigation and Design-tab restoration; icon names/focus tooltips; project/document menus and JSON relocation; Properties/Advanced/grid picker; zoom, panel recovery, resizing and canonical-data immutability.
- Bound image clear/Undo additionally verifies that the owner's field changes while the template binding survives.
- **All 11 full release steps passed:** `release/reports/261017-1009_m17-release-audit.json`. This utility retains historical M17 naming. Includes snapshot/restore, real Node/Chromium, root/Pages/custom-domain builds, both indexing modes, private-file exclusion, source immutability and independent ZIP checks.
- `content/site.json`, `src/render.mjs`, `src/public.css` and `src/build.mjs` have no changes from the accepted V4 canvas checkpoint. Public desktop comparisons are captured separately.
- Refreshed public captures were inspected: Home/Work/Journal match the prior content pixels exactly; Post differs only at the capture edge. Project has 245 changed text pixels out of 1,294,200 content pixels, with unchanged geometry and source. Full comparison bounds are recorded in `release/review/v4-public/editor-cleanup-public-comparison.json`; screenshots are not treated as byte-deterministic browser output.

## Review artifacts

Generated screenshots remain ignored, local files. Automated/agent inspection does not imply user signoff.

- `release/review/v4-ui/images-properties.png`
- `release/review/v4-ui/layers-properties.png`
- `release/review/v4-ui/focus-canvas.png`
- `release/review/v4-ui/project-menu.png`
- `release/review/v4-public/` — five public desktop captures.

Run `node scripts/v4-ui-check.mjs --screenshots` for the editor captures. Run `node scripts/v4-review-capture.mjs` for actual project canvas/public review captures. Default browser acceptance runs without screenshots.

The next step is hands-on review and any requested refinements. No main merge, GitHub push, publication, branch deletion or automation change was performed.
