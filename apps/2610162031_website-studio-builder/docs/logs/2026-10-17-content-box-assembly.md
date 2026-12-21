# Content Box assembly and wrapper reduction

Implemented locally on `feature/v4`, following the user's explicit approval of one Box with ownership split between template and page. No merge, push or publication.

## Outcome

- Content Box replaces its template placeholder. Nested placement inherits the placeholder's exact area, including multi-cell spans; a root placeholder adds no area. The page/record owns grid, padding, appearance and children. Assembly never mutates either source tree.
- General, Project and Post composition templates now consist of a single root Content Box, removing their redundant single-child parent. Their compositions and meaningful authored sections stay intact.
- The semantic main landmark remains accessible, but contributes no Card outline, rounding or padding. Compared with the old assembled simple templates, this removes two template Box layers plus the visual Main layer. The resulting wider content is intentional; copy, type scale and authored composition geometry are unchanged.
- Studio uses **Content Box** in Layers and Properties. Template placeholders expose placement, with internals/appearance edited on the owning page. New templates start flat. Adding a shared section creates a neutral layout parent only when there are siblings to arrange; the placeholder stays empty.
- Removed old editor hover/chosen outline rules and their blanket cancellation rules. Authored outlines survive hover and selection; selection uses the separate canvas overlay. Fit zoom still scales website strokes; no public stroke rule changed.

The [authoring reference](../AUTHORING_REFERENCE.md#content-box--approved-2026-10-17) is the current contract, superseding earlier visual Main-Card and nested-slot descriptions. Historical editor-cleanup claims concern that earlier pass, before this separately approved public rendering refinement.

## Verification

- Full release audit: all 11 steps passed, including 187 Node tests, real Chromium public DOM/wheel and Studio journeys, the new Content Box browser regression, snapshot/independent restore, both indexing modes, root/Pages builds, links and ZIP verification. Report: `release/reports/261017-2210_m17-release-audit.json`.
- One additional multi-cell span/immutability regression was then added: final complete Node run **188/188 passed** (`release/content-box-tests-final.txt`).
- Dedicated Chromium regression verifies one rendered composition Box, neutral main, stable authored outlines across real pointer hover, ownership-specific controls and shared-section insertion without filling the placeholder. `node scripts/content-box-check.mjs`; use `--capture` for screenshots. Normal browser acceptance captures no screenshots.
- Five public desktop screenshots and three actual Studio screenshots captured and agent-inspected. No new clipping or broken structure observed in the captured views. Human visual approval is pending.

## Review artifacts

- Studio Design: `release/review/content-box/home-design.png`
- Studio Preview: `release/review/content-box/home-preview.png`
- Project Preview: `release/review/content-box/project-preview.png`
- Five public desktop captures: `release/review/261017-2211_m17-visual/` with manifest.

Remaining outlines correspond to authored Boxes, including the Content Box and its sections. This change removes duplicated template/technical frames; it does not silently flatten authored design. Zoom remains available.
