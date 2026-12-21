# V3 — local review

The approved V3 core is implemented and user-accepted for a local merge into `main` on 2026-10-17. `feature/v3` is retained; new local development uses `feature/v4`. Nothing has been pushed or deployed. V2 remains the public website.

## Try it

Studio: http://127.0.0.1:5173/
Published-only local preview: http://127.0.0.1:5173/preview/

Start with `npm run dev` if the server is stopped. Overview → Rebuild local preview refreshes the separate static preview; its status indicates current/stale output.

1. Select a Project → Design → select its bound title. Edit the current page's value in the sidebar, then Undo.
2. Select an image → Choose image. Pick visually or upload a supported local raster; existing bindings stay connected.
3. Use Focus to hide Workspace/Tree while retaining Properties. The panel buttons and resize handles adjust the editor only.
4. Create a Page. Try an existing route, correct the inline error, then set Published. Add it to navigation from Overview. Rebuild the local preview; no deployment occurs.
5. Open a shared template/component/style. Check linked usages and Return to your originating Page/Record.
6. If an agent changes the files, refocus Studio. It notifies you and waits for an explicit reload. Pending edits retain conflict protection.

These steps change your real local JSON; use Undo or a disposable copy if you are only experimenting. The automated journeys used disposable data, not your actual site.

## Studio screenshots

All four captures are 1440×900. The Project title image uses existing content. The error and image-picker captures include a disposable **V3 QA** page; the focus capture demonstrates exceptional zero-padding/outline-off settings in the disposable fixture. Those QA objects/overrides are not in canonical content.

- [Sidebar editing of a bound title](../release/review/v3-studio/project-sidebar.png)
- [Canvas focus with Properties retained](../release/review/v3-studio/canvas-focus.png)
- [Inline duplicate-route correction](../release/review/v3-studio/inline-validation.png)
- [Local image picker](../release/review/v3-studio/image-picker.png)

![Sidebar editing](../release/review/v3-studio/project-sidebar.png)

![Image picker](../release/review/v3-studio/image-picker.png)

## Public website screenshots

The existing fixed compositions, copy, grid areas, typography and media references are preserved. Canonical content changed only by adding explicit publication intent to four Pages and eight records.

- [Home](../release/review/v3-public/261017-0128_m17-home-desktop.png)
- [Work](../release/review/v3-public/261017-0128_m17-work-desktop.png)
- [Journal](../release/review/v3-public/261017-0128_m17-journal-desktop.png)
- [Project](../release/review/v3-public/261017-0128_m17-project-desktop.png)
- [Post](../release/review/v3-public/261017-0128_m17-post-desktop.png)

The capture utility retains its historical M17 filenames. These are V3-build captures, independently viewed by the agent. The user approved the local merge; no separate manual screenshot-review result was recorded. Existing authored clipping is reported in Studio; no automatic fitting or silent composition corrections were applied.

## Verification and local artifacts

- **179/179 Node tests passed.**
- Existing Chrome DOM, wheel and Studio suite passed, plus six named V3 authoring journeys.
- **All 11 full release audit steps passed**, including snapshots/checksums/isolated restore, source immutability, root and Pages output/link scans, both indexing modes, custom-origin canonical/sitemap and independently verified ZIPs.
- [Final full release report](../release/reports/261017-0133_m17-release-audit.json).
- [Public capture manifest](../release/review/v3-public/review-manifest.json).
- [Public ZIP](../release/website.zip): 17 files, 25,107 compressed bytes, noindex; independently verified.
- [JSON/all-media backup](../backups/261017-0129_site-backup).

The public package now omits four unused demo images. Draft-only, arbitrary and unused files are excluded by the resolved public media inventory; backups still retain all nine source JSON/media files.

Screenshots, reports, ZIPs and backups are ignored local artifacts. Regenerate with `node scripts/v3-studio-check.mjs --screenshots`, `npm run release:visual`, `npm run release:check`, `npm run package:site`, and `npm run backup:create`. The default public screenshot command creates a new timestamped directory.

## Remaining scope boundaries

Per-Page social/description controls, favicon controls, a shared-renderer 404, broader typography/navigation redesign and image variants remain outside this sprint, as agreed. No new framework, database, cloud editing, agent write API, exposed Groups or on-canvas property controls were added.

The local V3 merge is approved and complete. Remote pushing/publication is deferred until requested. Daily development remains local Git.
