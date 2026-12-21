# TA Content Studio — living implementation plan

> Updated 2026-10-17 · Source of truth for milestone status. Previous V1 technical history is preserved in [dated development logs](logs/README.md) and Git history. The [V2 architecture](POST_V1_ARCHITECTURE.md) contains the detailed specification.

## Current state

- **V5 refinement implemented on local `feature/v5`**, branched from V4 `c195952`, without merging main. Scope: subtle hover and Layers feedback, parent selection, isolated Components, editing continuity, sidebar image positioning and quiet feedback/motion. Layouts/Arrange, libraries and clipboard expansion are deferred. See [V5 review](V5_REVIEW.md); final acceptance is recorded in its development log. V4 is feature-complete but unmerged; older V4 handoff notes below are historical. Nothing has been pushed. **Acceptance:** 192/192 Node tests, existing and eight new Chromium scenarios, and all 11 release steps passed (`261017-2250_m17-release-audit.json`). All 10 canonical public routes match V4 HTML exactly. Actual Studio and five public desktop screenshots were agent-inspected; user visual review is pending.

- **Content Box refinement implemented:** template placement and page-owned internals now produce one rendered Box. The three simple templates and semantic Main no longer add redundant visible wrappers. Hover preserves authored outlines. See [implementation and review](logs/2026-10-17-content-box-assembly.md). Local feature/v4 only; human visual review remains pending.

- **V4 is feature-complete and retained on local `feature/v4`.** Fluent canvas, minimal editor cleanup and the Content Box refinement passed local acceptance. Its main merge remains deferred; V5 starts from that unmerged head. See [V4 review](V4_REVIEW.md) and [Content Box refinement](logs/2026-10-17-content-box-assembly.md).
- **V2 / M12–M17 complete and accepted.** The user reviewed the desktop captures and explicitly approved merging and creating the V3 branch on 2026-10-16. [PR #24](https://github.com/teodor-andonov/ta-website-builder-261012/pull/24) was squash-merged once, using reviewed head `625fbc43e8a00098b5df3b343eb86d39cb28dc8e`. V1 and V2 branches remain preserved.
- **Published:** the [Pages build/deploy](https://github.com/teodor-andonov/ta-website-builder-261012/actions/runs/38959963244) succeeded for the merged V2 commit. The [live Home page](https://teodor-andonov.github.io/ta-website-builder-261012/) returned HTTP 200 with V2 content-height composition tracks and `noindex, nofollow`. `main` now publishes V2, not V1.
- **Acceptance evidence:** 169/169 Node tests and all 11 integrated local release steps passed, including real Chrome Studio/DOM/wheel checks, JSON/media snapshot and restore, root/Pages noindex builds, custom-domain indexing/canonical/sitemap, both ZIP modes, links and source immutability. Five 1440×900 desktop captures were generated, agent-inspected and subsequently approved by the user. The extracted public ZIP served all 10 routes and all local CSS/media; Studio was excluded. [Full local evidence](logs/2026-10-16-m17-local-acceptance.md).
- **Architecture:** all 4 Pages and 8 Project/Post records have independent root compositions under shared one-slot templates; semantic Navbar/Footer components, M13 named styles and inherited overrides, M15 contextual asset galleries and M16 safe authoring are implemented. Canonical source remains JSON + media; Studio preview and static builds share one renderer.
- **Design system:** evolving with the product. Fix issues within current rules directly; discuss gaps or unsuitable rules with the user before changing them, then apply the agreed solution consistently. [Design audit and clarification](logs/2026-10-16-design-system-audit.md).
- **Workflow (confirmed 2026-10-16):** everyday edits, commits, tests and previews stay in local Git. Push major development branches at the approved release/merge checkpoint, or on explicit request for an earlier push. Merging into remote `main` publishes the website; pushing a dev branch does not. No routine GitHub PR/check workflow is needed during local development. Keep separate local backups for work not pushed. No V3 PR or background automation has been created.
- **Branch cleanup:** retained `main`, V1 `feature/m8-advanced-editor`, V2 `feature/v2-unified-studio`, plus retained `feature/v3` and active local `feature/v4`; three older experiment branches were deleted at the user’s request. [Workflow/cleanup record](logs/2026-10-16-local-workflow-branch-cleanup.md).
- **Deferred:** real portfolio material, booking/contact destination, external hosting/domain transfer and broader manual assistive-technology/device QA. Indexing remains off. V2 approval does not authorise future V3 merges or production-host changes.
- **V3 audit:** [Full architecture, code, design and UX audit](V3_AUDIT.md) completed as a proposal-only discussion artifact. Includes confirmed edge-case findings, first-principles product/design questions, agent workflow improvements and effort/value comparisons. The subsequent quiz and roadmap approval establish the V3 scope below.
- **V3 core implemented and locally verified:** 179 Node tests, existing and new Chromium journeys, and all 11 full release audit steps passed. [Review screenshots and handoff](V3_REVIEW.md). The user approved the local V3 merge; GitHub pushes and remote publication remain deferred. [V4 handoff](logs/2026-10-17-local-v3-merge-v4-handoff.md). [V2 merge/V3 handoff log](logs/2026-10-16-v2-merge-v3-handoff.md).


## Approved V3 roadmap

The user approved this roadmap after a design/product quiz and requested implementation. The essential core is implemented and accepted for local main; see [V3 review](V3_REVIEW.md) and the [dated implementation log](logs/2026-10-17-v3-authoring-and-local-review.md). Keep the file-first engine, shared renderer and fixed public compositions. Prioritise Pages and Project stories, equally accessible to humans and agents.

| Stage | Essential outcome | Status |
|---|---|---|
| V3.1 | Candidate validation, inline correction, typed fields, accurate save state, bounded document undo, external-change notification, dependency guards, read-only agent diagnostics | Implemented; locally verified |
| V3.2 | Independent publication visibility, complete Page lifecycle, connected templates, preview navigation, local check/build preview, explicit public media inventory | Implemented; locally verified |
| V3.3 | Box terminology, exceptional zero padding/no-outline, sidebar-only editing, roomier collapsible/resizable panels, remembered context, formatting, image picker, clipping warnings and accessibility fixes | Implemented; locally verified |
| V3 acceptance | Focused regressions, full Node/Chrome/build/restore/ZIP/indexing checks, desktop public/Studio screenshots, user review | Automated checks passed; user approved local merge; remote publication deferred |

### Contracts and boundaries
- `publicationStatus: "Draft" | "Published"` is explicit on Pages/records; preserve legacy import eligibility and project progress. New objects/copies are Draft. Published means eligible for a release, never deployed by saving.
- Card → Box is author-facing terminology; retain stored `type: "card"`. `padding: "x0"` is an exceptional supported value; gap defaults/rules stay unchanged. Internal wrappers never become a Group tool.
- Preserve template references and free compositions; show shared usages and return to origin. Selecting bound text edits this page's value in the sidebar; shared bindings are changed in template editing.
- `npm run check -- --json` is read-only and emits severity/code/scope/path/message diagnostics and public route/reference inventories. Errors exit nonzero; warnings do not. No agent write API.
- Invalid input is a field draft, not a save-conflict incident. Preserve ETags, atomic writes, upload bounds and source backups. Undo covers accepted document edits, not deleting uploaded binaries. External revisions require explicit reload.
- Public assets are registered files reachable in resolved published output, including contextual galleries and metadata; exclude draft-only, orphan and arbitrary files. Backups retain all media.
- No adaptive public layout, automatic fitting, on-canvas properties, contenteditable, canvas drag/resize, remote images, SVG expansion, framework/database rewrite or embedded AI.

### Verification and release
Use disposable data for create/delete/import/concurrency journeys. Verify Page creation/publication, independent Concept visibility, template propagation, bound values, image selection, formatting, undo, invalid correction, external revision notification and preview navigation. Add media inventory inclusion/exclusion regression coverage and maintain canonical-site integration checks. Run existing full release acceptance and capture desktop screenshots for review. Everyday work stays local; V3 local merge is approved and completed, while remote push/publication is deferred until requested.

### Outside the committed sprint
Per-Page description/social image and favicon controls, a shared-renderer 404, broader typography/navigation changes and an image variant pipeline are later additions requiring a separate scope decision. Do not fabricate real portfolio/contact material.

## Milestone plan

| Stage | Work | Status |
|---|---|---|
| V1 / M0–M11 | File-first Studio, public TA site, editor, content models, local media and static builds | **Merged to main** |
| V2 / M12 | Work + Journal unique compositions and one-slot General template; isolated authoring/full preview; reusable semantic Navbar/Footer, editable navigation and template-specific frame overrides | **Accepted and merged with V2** |
| M13 | Named Card/Item styles, site design tokens, Studio Style library, inherited and local overrides | **Accepted and merged with V2** |
| M14 | Isolated Record Card compositions, collection slot defaults, legacy/slot overrides, optional generated detail pages | **Accepted and merged with V2** |
| M15 | Typed contextual asset queries, code equality + tag contains predicates, AND filtering, Studio gallery editor and Balkan House demo | **Accepted and merged with V2** |
| M16 | Whole-demo composition migration, contextual quick-add, draft-safe duplication, accurate published route count, media-usage protection and parity fixes | **Accepted and merged with V2** |
| M17 | Local release audit automation, snapshot/restore, two indexed ZIP modes, root/Pages build checks and visual screenshots | **Automated acceptance and user visual approval complete; merged** |

Detailed decisions and acceptance for M12–M17: [POST_V1_ARCHITECTURE.md](POST_V1_ARCHITECTURE.md). Avoid extra relationship systems, alternate site stores, a second demo website or app frameworks.

## Normal commands

```sh
npm run check         # fast read-only model/route/reference diagnostics
npm run dev           # edit JSON/media using the local Studio
npm run build         # generate static website into dist/
npm run preview       # rebuild and serve dist on localhost:4173
npm run package:site  # optional ZIP into release/website.zip
npm test              # local Node tests
npm run test:browser  # local Chromium/Chrome interaction checks, no screenshots
```

Backups: `npm run backup:create` and `npm run backup:restore -- <snapshot> <new-directory>`. Extra historic/diagnostic scripts remain runnable directly with Node, **not as scheduled GitHub jobs**.

## Working policy

- **Design-system evolution clarification (2026-10-16):** the system is developed alongside the product, not frozen. Fix problems within existing rules directly. If a problem exposes a gap or flawed rule, explain it and discuss a reusable system-level adjustment with the user; after agreement, implement and document it consistently across affected usages. Consistency and preventing repeat problems are the goal.

- **Design-system review (user instruction, 2026-10-16):** all future changes must stay within the documented M7/V2 design system. Ask the user before implementing any departure or resolving a material design-rule ambiguity. Bug-fix/release/demo-migration permission does not authorise redesign. The release fix changed unconstrained row sizing according to M7's content-height rule; it did not change title text, type sizes, site tokens or authored grid areas. See [design-system audit](logs/2026-10-16-design-system-audit.md) and the binding rule in `AGENTS.md`. V2 merge approval was granted and executed; future design-system changes and V3 merge approval remain separate.

- Preserve JSON as the single authoring source, the shared rendering contract and the nonadaptive print-style public Card/Item grid. Studio remains desktop-focused. Leave `prototype-v2/` historical and untouched. Site defaults and template-specific semantic Navbar/Footer references are canonical JSON: `site.chrome`, `template.chrome`, and Component `frameRole`. `site.navigation` alone supplies dynamic links; do not hardcode secondary navigation copies.
- Prefer one meaningful, reviewed step per user-triggered cycle (larger coherent steps are welcome). Targeted static/in-memory checks are useful interim evidence, but full Node/browser/build/ZIP/visual tests and both indexing states are reserved for final V2 acceptance by user decision. No new background automation and no automatic screenshots.
- After substantial changes, update this plan and add a dated [log](logs/README.md). Be clear about unrun local tests when the environment cannot execute the repository.
- Keep `main` as the current public GitHub Pages site (approved V2). V3 remains local development until its approved release checkpoint. Do not merge, delete retained branches or change hosting without the appropriate user instruction.

## V4 handoff

Local `main` contains accepted V3. `feature/v4` contains the implemented fluent canvas and unified Images browser, with no remote tracking branch. [V4 review and shortcuts](V4_REVIEW.md), [approved plan](V4_PLAN.md), and [development log](logs/2026-10-17-v4-fluent-canvas.md).

- Camera: stable logical page, fit/100%/zoom, cursor anchoring, wheel/Space/middle pan and scope memory.
- Selection/manipulation: measured track snapping, live movement, resize footprints, overlap, sibling multiple selection/marquee, underneath selection, single reparent, stacking and keyboard operations. One history entry per commit; safe cancellation and protected/generated boundaries.
- Images: one left-panel browser; existing image and filesystem drops, bound replacements, multiple stacking, per-file feedback, atomic history and ETag conflict protection.
- UI: approved editor-only cleanup complete: full-width global bar, central document bar, one icon-tabbed Workspace/Layers/Images panel, edge-to-edge canvas, bottom zoom/status bar and grouped Properties. JSON utilities and technical annotations are contextual. [UI review and acceptance](V4_UI_REVIEW.md).
- Acceptance: 186/186 Node tests; public/M8/V3 and 17 named V4 Chromium journeys plus six UI journeys at three desktop sizes; all 11 full release checks, latest report `261017-1009_m17-release-audit.json`. Actual Studio/public desktop captures inspected; human signoff remains pending. Public content/render/CSS/build code unchanged; five public route content pixel comparisons match V3.

Next is hands-on review and any requested refinement, followed by a separately approved local merge. No GitHub push, main merge, deployment, automation or branch deletion was performed. Push later only when explicitly requested; pushing local main publishes through the existing Pages workflow.

## V5 refinement

The user redirected V5 toward coherence and small usability fixes, explicitly setting aside the earlier Layouts proposal. The implemented scope and acceptance are in [V5 review](V5_REVIEW.md) and [the dated log](logs/2026-10-17-v5-editor-refinement.md). The next step is hands-on user review. Local main remains V3; V4/V5 merge and publication require their own instruction.
