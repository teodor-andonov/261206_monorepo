# V3 — authoring reliability and local review

**Branch:** local `feature/v3`; no PR, push, merge or deployment.
**Scope:** approved roadmap following the user's product/design quiz; implementation explicitly requested.

## Delivered

- Shared typed field contract, structured scope/path diagnostics and a read-only `npm run check` / JSON interface.
- Validated accepted-state boundary, inline invalid-field drafts, accurate pending save status, bounded document undo, pre-save revision checks and explicit external-change reload.
- Dependency-aware deletion/property warnings and linked usages for templates/components/styles/media.
- Explicit independent Draft/Published publication intent, draft-safe creation/duplication, shared-template context and working generated-route navigation in preview.
- Resolved public media inventory instead of copying the assets folder. Contextual galleries and metadata participate; backups retain all source media.
- Studio local readiness, explicit static preview rebuild and current/stale status; loopback Host/Origin checks and registered local image serving.
- Author-facing Box terminology, approved zero padding/no-outline, sidebar-only content controls, bound value editing, local image picker/upload-and-select, small formatting toolbar, remembered scope context, resizable/collapsible panels, focus with Properties retained, clipping warnings and dialog focus management.
- Current README/architecture/agent reference and approved design refinements documented. Old V2 specifications remain historical.

## Verification

179 Node tests pass, including ten new V3 contract/regression tests. Existing local Chromium DOM/wheel/Studio tests pass. Six named disposable V3 journeys cover bound-value editing/undo, Page creation and invalid-route correction, publication/navigation/local preview, neutral Boxes/focus/shared return, image picking/formatting, and external revision notification/reload. They also verify that edits mark built preview stale.

Final full audit: `release/reports/261017-0133_m17-release-audit.json`, all 11 steps passed, visual signoff pending. This reuses the established M17 audit utility, retaining its historical filename/kind labels. Includes both indexing modes, custom origin, Pages subpath, source immutability, independent ZIP verification and verified backup/isolated restore.

Public package: 17 files, 25,107 compressed bytes, noindex. The old file-count assertion was replaced because four unused demo images now stay out of public output; a new filesystem regression proves draft-only/unregistered/orphan exclusion and gallery inclusion. Other updated old browser assertions reflect explicit publication state and inline validation instead of alerts.

Canonical comparison against the pre-implementation commit confirms no copy, geometry, media or progress changes: only `publicationStatus` was added to four Pages and eight records. A durable local JSON/all-media snapshot is under `backups/261017-0129_site-backup`.

Five public desktop captures and four Studio captures were generated and agent-inspected. Studio captures use disposable test data; QA objects/settings were not copied into the actual website. Details and links: [V3 review](../V3_REVIEW.md).

## Handoff

The approved V3 core is ready for user review. Local Studio and its published-only preview are served at port 5173. Human visual approval and explicit V3 merge approval remain pending; V2 is still live. Deferred additions remain outside the committed core roadmap. No background automation was enabled.
