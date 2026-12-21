# V4 — fluent canvas and unified images

**Branch:** local `feature/v4`. **Outcome:** approved V4 scope implemented and full local acceptance passed; human review pending. No push, main merge, publication, branch deletion or automation change.

The user approved direct manipulation and welcomed overlaps instead of modal collision errors. They reaffirmed sidebar-only properties, an evolving but consistent design system, lightweight modular code, and minimal UI with one highlight colour. They later clarified that pan/zoom could be dropped if expensive; it worked within the existing renderer and passed the pointer checks, so it remains. Selection actions were consolidated into a menu to keep the canvas quiet.

See [approved scope](../V4_PLAN.md) and [review/interaction guide](../V4_REVIEW.md). New focused modules own camera arithmetic, grid transactions, measured browser gestures and the unified image browser. `studio/index.html` supplies the existing scope, validator, history and serialized ETag saves. The server explicitly allows these editor modules/CSS. Public code/content are unchanged.

Gestures preview locally and commit atomically; grids never grow during manipulation. Duplicate preserves areas and regenerates descendant IDs. One upload/drop accepts one document history entry, including metadata and placement, with nonmodal per-file notes. Undo retains binaries. Conflict blocks further writes without retrying stale revisions. Imports temporarily suspend competing edits/history/navigation.

Validation: 186 Node tests; public DOM/wheel, legacy M8 and six V3 journeys; 17 V4 Chromium journeys including real pointer/filesystem drops, 320-item movement, protection/cancellation, partial import and stale revision conflict. All 11 release steps passed: `release/reports/261017-0231_m17-release-audit.json`. Screenshot/content pixel comparisons and current UI captures live under `release/review/v4-{studio,public}`. Full public PNG hashes match on three routes; remaining differences are restricted to the rightmost two Chromium capture pixels, with identical content pixels on all five routes.

Next: user hands-on and visual review, then corrections or an explicit local merge decision. GitHub/publishing remain deferred. Keep the accepted public design system and existing local release rules.
