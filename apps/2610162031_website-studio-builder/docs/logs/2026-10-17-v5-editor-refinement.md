# V5 — editor refinement

Implemented on local `feature/v5`, branched from V4 `c195952`. The user approved a refinement sprint after setting aside the earlier Layouts proposal. Local main remains accepted V3. No merge, GitHub push, publication, automation or branch deletion occurred.

## Outcome

- A separate fixed-screen hover outline follows the same authored hit target as clicking and highlights the corresponding visible Layers row. Layers hover locates objects without scrolling or changing selection. Authored website outlines remain intact.
- Canvas selection reveals its Layers row. Selection menus include Select parent, keyboard navigation/focus restoration and disabled actions for protected objects. Selected movable objects get an appropriate cursor.
- Ordinary Component Design and Preview are isolated from unrelated website chrome. Semantic Navbar/Footer Components remain isolated; Page/Template Preview keeps its assembled context.
- Common node-property edits retain the inspector DOM, keeping focus/caret stable. Necessary refreshes preserve same-scope pane scroll, disclosure state and focused control; the existing camera memory remains in use.
- Image Items optionally store validated instance-owned `focalPoint:{x,y}` percentages. A sidebar preview, numeric controls, keyboard increments and centre reset adjust Cover framing; Contain retains the point while disabling controls. Shared rendering applies the same position in Design, Preview and public output. Source files, bindings and shared assets remain intact.
- Pointer framing previews never mutate canonical data. Pointerup accepts one history entry; Escape, pointer cancellation, scope changes and external revisions cancel. External revisions cancel immediately. Undo/Redo descriptions explain completed edits.
- Quiet save feedback distinguishes editing/saving/saved/correction/external/recovery states. A pending save completing cannot hide a newer invalid field. Existing ETag protection and recovery remain.
- Short fades, focus indicators, menu behaviour and disabled controls use existing neutral Studio tokens and respect reduced motion. No animation delays direct manipulation.

The pass also fixed two pre-existing consistency bugs: an undefined multiselection flag made all initial Layers rows appear selected; and rejected navigation could destroy the canvas before returning focus to an invalid field.

Implementation uses the existing renderer, document/history/save boundaries and three small shared/editor modules. No framework, second layout engine, preset library, automatic arrangement, clipboard expansion or public design-system change was introduced. Canonical content and assets are unchanged.

## Verification

- **192/192 Node tests passed**, including focal-point type/bounds/ownership/rendering tests and history-label undo/redo/branching/eviction coverage.
- Existing Chromium public DOM/wheel, M8/V3/V4, minimal-shell and Content Box checks passed.
- **Eight new Chromium scenarios passed:** Component isolation; hover/selection/Layers; text focus/caret/camera/history; image gesture commit/undo/cancel/scope change; controls/fit/invalid correction/view continuity; reduced motion and status; pending save versus correction feedback; external-revision cancellation. These are included in normal `npm run test:browser` acceptance.
- **All 11 full release steps passed** in `release/reports/261017-2250_m17-release-audit.json`, including snapshots/independent restore, both indexing modes, root/Pages/custom-host builds, private-file exclusion, links and independent ZIP verification.
- Compared current `collectPages()` with the renderer at V4 `c195952`: all **10 canonical routes have identical HTML**. New framing has no effect until an Image instance opts in.
- Three actual Studio captures and five public desktop captures were generated and agent-inspected. Public capture manifest: `release/review/261017-2251_m17-visual/review-manifest.json`. Studio captures: `release/review/v5-studio/`. Human visual acceptance remains pending.

Earlier audit attempts are retained locally: an existing upload test timed out once and left a stalled test process; its isolated rerun and fresh full Node runs passed. Another audit exposed a new browser-test fixture targeting a detached control after a rerender; the fixture was corrected to reacquire the live field. The final complete audit passed without skipped checks.

## Handoff

The local Studio is available at <http://127.0.0.1:5173/> with a rebuilt `/preview/`. Refresh any open Studio tab to load V5. See [V5 review](../V5_REVIEW.md) for interactions and screenshot paths. The next step is user hands-on review and requested refinements; merge/push/publication remain separate decisions.
