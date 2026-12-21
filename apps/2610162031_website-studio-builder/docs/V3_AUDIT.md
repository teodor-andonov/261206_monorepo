# V3 audit — a smaller, clearer, more useful Content Studio

**Date:** 2026-10-16  
**Baseline:** `feature/v3` at `c37102c`; application code is the accepted V2 release `e875bd8`.  
**Status:** findings and proposals for discussion, **not an approved V3 roadmap**.  
**Scope:** architecture, code, data, design system, public website, Studio UI/UX, agent workflows, safety, tests and local operation. No application code or canonical site content was changed for this audit.

## 1. My assessment

**Keep the engine. Make its contracts and everyday experience much clearer.**

This project has chosen a strong foundation: a portable folder, ordinary JSON and image files, a small Node server, plain browser modules, one preview/public renderer, and static output that can be hosted independently. There is no convincing case for a framework rewrite, database, hosted CMS, plugin platform or agent orchestration service.

The weakness is the gap between having features and making them dependable and pleasant to use together. A user still needs to understand the implementation to do ordinary work. An agent can edit the files, but cannot rely on a complete, discoverable content contract. Several controls mutate live browser state before validation, and the distinction between saved, previewed and published is not adequately represented in the product.

**My preferred V3 direction:** a trustworthy local authoring tool with a short, coherent path from idea to published page. Improve the boundaries before adding more capabilities. Then remove friction from the few tasks we perform repeatedly.

The user's effort/value principle applies throughout: aim for most of the benefit with materially less work. Do not interpret a long audit as a request to implement every finding. The best sprint may resolve only a small set of root causes.

### The highest-value candidates

1. Make ordinary edits transactional and recoverable, including routes and fields.
2. Complete Page creation/publication and make saved/previewed/published states understandable.
3. Give humans and agents the same useful validator and content operations.
4. Export an explicit public media inventory rather than the whole source asset directory.
5. Make writing and media selection easy without forcing layout engineering.
6. Give the canvas room and provide clear context when changing shared objects.
7. Resolve a few design-system questions together, then express the answers consistently.
8. Consolidate current documentation and remove obsolete product scaffolding.

## 2. Method, evidence and limits

### What was inspected

- All 14 modules in `src/`, with particular attention to validation, rendering, state boundaries, references, media and filesystem writes.
- The Studio entry point, CSS, seed/normalization code, view/inspector builders, action handlers, field handlers, saving, history, dialogs and keyboard controls.
- Build, preview, media audit, snapshot/restore, package/independent verifier, release audit and browser-check scripts.
- The 30 test files as a coverage map, selected implementation tests in detail, and the real V2 release evidence from this session.
- Current canonical JSON, design/style definitions, references, nesting and template/record ownership.
- `AGENTS.md`, README, current roadmap, architecture documents, M6/M7/M8 specifications, V2 design specification and dated design/development history. The preceding design audit also traced relevant commits.
- Actual Studio journeys in an isolated copy: Overview; Home Design and text selection; Posts table; record Preview and Fields; image library; Styles; new Page creation; duplicate-route failure.
- Public Home accessibility tree and computed geometry at a 1280×720 desktop viewport; the five V2 desktop captures and generated public markup; local route responses.
- Targeted in-memory probes of the shared validator/renderer and a disposable static build/ZIP.

### Evidence labels

- **Confirmed:** observed in the UI or reproduced by a targeted probe.
- **Source finding:** directly supported by code, but the complete interactive failure was not reproduced.
- **Judgment:** a usability/design/maintainability assessment, not a failing invariant.
- **Decision:** a potential change to the current product or design system; requires discussion before implementation.

### What this audit does not claim

- This is not an exhaustive penetration test, accessibility certification, production-media performance benchmark or multi-browser signoff.
- The prior V2 run passed **169/169 Node tests and 11 integrated release-audit steps**. Those are baseline results, not a claim that every newly discovered edge case is covered.
- This audit did not rerun the full suite unnecessarily; application code is unchanged. New findings were investigated with scoped probes and disposable data.
- The browser automation became blocked on the recovery confirmation dialog after the invalid-route test. Other Studio views had already been inspected. That automation limitation is **not evidence that the application itself hangs for a human**. No successful manual recovery or later preview-link click is claimed.
- No mobile redesign or narrow-screen acceptance test was performed. Small-screen concerns below are reasoned from current scaling rules, not an invented mobile test result.
- The synthetic unregistered-media probe contained harmless audit text, not real private information. It was written only under ignored `release/` scratch data.
- UI experiments used `release/audit-v3-sandbox/`, served on port 5176. The actual `content/site.json` and source media were left intact. Generated probe builds/ZIPs are ignored local artifacts.

### Size and complexity snapshot

| Area | Observed size | Interpretation |
|---|---:|---|
| `src/` | 14 modules; ~100 KB; 1,672 lines | A small engine worth preserving |
| `studio/index.html` | ~176 KB; 1,570 lines | Most editing behavior and presentation live in one file; many very long lines |
| `scripts/` | 15 files; ~128 KB; 1,982 lines | Verification/packaging infrastructure is already substantial |
| `test/` | 30 files; ~144 KB; 2,634 lines | Good investment; breadth still exceeds some real workflow coverage |
| `content/site.json` | ~130 KB; 4,380 lines | Manageable as one file today; verbose trees make agent diffs harder |
| Canonical data | 4 Pages, 8 records, 7 templates, 6 components, 4 assets | Small enough to improve directly without general infrastructure |
| Authored nodes | 118 Cards, 99 text Items, 12 images, 12 rich Items, 4 buttons | Manual composition is already expressive |
| Single-child Cards | 65 of 118; maximum authored depth 4 | Investigate ownership/padding, not automatic flattening |

The node counts include retained legacy templates and reusable definitions, not just simultaneously rendered public nodes. A one-child Card can have a legitimate semantic or spacing role; the count alone does not justify removal.

## 3. First principles: what are we actually building?

### The user's job

Create and maintain a distinctive architecture/design website, using a tool that makes content, layouts and reusable rules understandable. Sometimes a human edits visually; sometimes an agent makes precise structured changes. Both should work on the same project with confidence.

### The visitor's job

Understand the practice, find relevant work, read comfortably, inspect images, navigate predictably and reach a real contact destination. Visitors do not benefit from knowing that the site is made from Cards or that its underlying schema is sophisticated.

### The engine's job

Turn explicit content and composition into predictable HTML, preserve the author's work, detect mistakes early and export only intended public material. It should make correctness cheaper than accidental inconsistency.

### The agent's job

Understand the current rules, locate the correct scope, propose or apply a small change, validate it, explain the resulting diff and avoid overwriting a concurrent human edit. Agent friendliness means explicit contracts and reliable operations; it does not require embedding an AI service in Studio.

### Principles worth keeping

- **One folder, one site, ordinary files.** This gives us portability and simple ownership.
- **One rendering implementation.** Preview and public output should continue to share behavior.
- **Cards and Items only.** The visual vocabulary is small and powerful.
- **Content separate from reusable appearance.** Named styles must not become hidden layout templates.
- **Static public output, local-only editing.** There is little operational machinery to maintain.
- **Local Git and explicit releases.** GitHub is not a requirement for daily progress.

### Assumptions worth questioning

1. Does every record need a fully copied visual narrative, or should ordinary notes primarily use Fields and a shared layout?
2. Is a user expected to understand grid lines before making a simple website change?
3. Is hiding overflow an appropriate authoring default without a warning that content is being lost visually?
4. Do mandatory padded wrapper Cards always create deliberate space, or sometimes incidental space?
5. Is the public print-style experience sufficient for the intended readers, especially long articles and touch navigation?
6. Does a shared template really own what its name suggests, or mainly wrap a slot containing duplicated record layout?
7. Are publication controls, backups and preview tools visible where a user needs them?
8. Is zero dependency count itself the goal, or low total complexity and maintenance?

These questions are proposals for reasoning together. They do not revoke the current rules or authorise silent redesign.

## 4. Architecture review

```mermaid
flowchart LR
    H[Human in Studio] --> UI[Browser state and UI actions]
    A[Agent editing local files] --> J[content/site.json]
    UI --> API[Loopback API with revision checks]
    API --> J
    J --> V[Shared model validation]
    M[Media files] --> B[Static build]
    V --> R[Shared renderer and template assembly]
    R --> P[Studio preview]
    R --> B
    B --> D[dist: public HTML CSS media]
    D --> Z[Local preview or ZIP]
    D --> G[Approved main release: Pages]
```

The desirable simplification is **shared validation and operations before data is committed**, not another renderer or another database.

### 4.1 Module boundaries

| Module / area | What works | Improvement with good return |
|---|---|---|
| `model.mjs` | Shared checks for IDs, routes, grids, slot contracts, styles and cycles | Finish field/reference/publication validation; give diagnostics paths and categories |
| `render.mjs` | DOM-independent browser/Node renderer, escaped text, stable composition behavior | Separate route/context resolution from rendering; fix semantic levels and preview navigation contract |
| `page-assembly.mjs` | Small, pure, explicit one-slot assembly; clones rather than mutates | Keep it small; clarify which layout ownership belongs in templates |
| `style-system.mjs` | Clear allowlists and defaults → style → override resolution | Keep as the authority; avoid duplicating field options in views |
| `tree-editor.mjs` | Pure, atomic tree moves, vacant-cell logic and overlap diagnostics | Reuse shared node-location helpers for more operations; do not turn into a generic graph framework |
| `editor-history.mjs` | Bounded scope history; independent snapshots | Expand the user-visible undo contract carefully beyond tree edits |
| `asset-query.mjs` | Deterministic bounded filters; missing context fails closed | Clarify the narrow supported capability; add only demonstrated filters/presentation needs |
| `asset-usage.mjs` | Valuable deletion/dependency groundwork | Consolidate a small usage traversal across assets, components, styles and routes |
| `server.mjs` | Loopback binding, Origin checks, ETags, serial mutations, atomic file replacement | Validate Host; factor explicit module allowlist; separate invalid input from conflict/transport failure |
| `build.mjs` / output transaction | Static generation and recoverable directory replacement | Define public media inventory; validate links before publishing output |
| `studio/index.html` | No build framework required; native browser controls | Extract a few useful modules; centralise mutation/validation; preserve focused fields instead of full rerenders |
| release/snapshot/ZIP scripts | Strong recovery and integrity foundations | Expose the few useful commands clearly; avoid expanding release infrastructure as a substitute for usability |

### 4.2 Keep one JSON file for now

A ~130 KB site is not a database problem. Splitting every record into its own file would multiply loading, ordering, import, snapshot and save rules without solving current friction.

The current whole-file approach does have costs: large diffs, broad save conflicts and repeated full validation. Address them first with scoped inspection/operations and clearer diagnostics. Reconsider a few broad files only when actual content volume or concurrent work makes the current boundary painful. Do not pursue one-file-per-node or one-file-per-record by default.

### 4.3 Separate domain operations from DOM handlers

The current distinction is not clean enough:

- Some actions clone data, validate, then assign it.
- Other actions mutate `db` directly and discover problems when saving.
- Structure history covers Card trees; metadata, schema, navigation and styles use different mutation paths.
- Browser views also create default records, normalize legacy structures, regenerate IDs and decide publication behavior.

A small shared operations layer would be more valuable than adopting a new UI framework. Start with the operations that are already error-prone: update Page/record fields, create/duplicate records, rename a route and remove a referenced object. Each returns a candidate document plus useful diagnostics; the caller decides whether to commit it. Reuse the same functions from Studio and a small agent-facing command.

Avoid a universal command bus, event-sourced architecture, custom patch language or plugin system. We need a few explicit functions, not a platform.

### 4.4 Modularisation should be purposeful

The Studio is larger than the entire engine and interleaves HTML, multiple CSS layers, embedded seed media, view templates, state, persistence, dialogs and editing logic. Long generated lines make review and debugging expensive even when file size is modest.

A plausible first split is `studio.css`, an application/state entry point, view/inspector rendering and reusable editing operations. The exact filenames are not a decision yet. Extract around a real change; preserve browser ESM and avoid introducing a bundler solely to move code between files. Do not replace one large file with dozens of tiny files.

There is duplicated prototype material in the active editor (`SVG_ART`, `STORAGE`, embedded seed content). The server-loaded canonical JSON is the working source. Review what is still reachable and remove truly unused material from the active app, while preserving `prototype-v2/` as history.

## 5. Findings with direct evidence

Effort is relative: **S** = contained change, **M** = coordinated change across a few boundaries, **L** = substantial feature or migration. These are not schedule estimates.

| ID | Finding | Evidence | Value / effort | Suggested treatment |
|---|---|---|---|---|
| F01 | Source media directory is copied wholesale into public output | Confirmed build and ZIP probe | Very high / M | Address before real/private media accumulates |
| F02 | Invalid routine edits poison browser state and block saving | Confirmed duplicate-route UI journey | Very high / M | One shared validated mutation boundary |
| F03 | Typed collection contract is incomplete | Confirmed in-memory probes | Very high / M | Finish core validation before expanding collections |
| F04 | New Pages lack a normal publication-status control | Confirmed UI + saved data | Very high / S | Complete the basic Page lifecycle |
| F05 | Studio preview/generated-link navigation contract has drifted | Source + HTTP route probe | High / S–M | Restore explicit preview routing |
| F06 | Some dependency-changing deletes are not safe transactions | Source | High / M | Shared usages and validation before assignment |
| F07 | Publication is inferred inconsistently from business status | Confirmed missing-status probe + source | High / M | Agree explicit visibility semantics |
| F08 | Missing content references can silently render empty output | Confirmed unknown-asset probe | High / S–M | Diagnostic pass for assets, bindings and links |
| F09 | Valid navigation can exceed its layout capacity | Confirmed render probe | High / S for guard | Enforce/document capacity; discuss larger menus separately |
| F10 | Shared template versus record ownership is unclear | Source + UI | High / M | Decide simple default versus bespoke narrative |
| F11 | Save, editor undo and external-agent edit boundaries are uneven | Source; baseline conflict tests | High / M | Make state and recovery contracts explicit |
| F12 | Small but real semantic/context mismatches exist | Confirmed probes | Medium / S | Fix levels and scoped identity resolution |
| F13 | Media controls promise more than the local pipeline supports | Source + UI | High / M | Make the supported path obvious and coherent |
| F14 | Public metadata lacks a useful per-Page authoring path | Source | Medium-high / S–M | Add a small metadata set, not an SEO suite |
| F15 | Current documentation contains contradictory live instructions | Confirmed documentation review | High / S | One concise current entry point; label history clearly |

### F01. Public media needs an explicit boundary

**Evidence:** `src/build.mjs:25` recursively copies all of `assets/`; `scripts/media-budget.mjs:13` audits only metadata-listed assets. Asset deletion intentionally retains files; replacement also leaves old files behind.

In disposable data I added `assets/audit-unlisted-private-note.txt` without adding asset metadata. The build succeeded, copied it, and the generated ZIP passed independent verification with 22 files. Integrity verification proves the archive matches its manifest; it does not prove its inventory should be public.

**Consequence:** orphaned/replaced files and files intended only for drafts can be included. This is a publication boundary problem, not evidence that the current harmless placeholders leaked sensitive material. Even exporting only all registered assets would still include draft-only media unless publication intent is defined.

**Smallest sound direction:** produce a public media inventory from published route dependencies, including component references and resolved query results. Copy that inventory only, with an explicit way to include a genuinely public download. Reuse a shared dependency walker. Keep the complete asset folder in editable-source backups.

An interim allowlist of registered assets is cheaper and prevents arbitrary unregistered-file export, but does **not** solve draft-only publication. Be explicit about that tradeoff if chosen.

**Acceptance:** a draft-only asset, replaced orphan, arbitrary text file and unrelated image are absent from the public output; media reachable from published Cards/queries remains present; backup still contains all source files.

### F02. Invalid input should stay in the field, not become a recovery incident

**Evidence:** `studio/index.html:1477` directly writes generic scope fields into live `db`, then calls `persist()`. Table/record fields also have direct-mutation paths (`1398–1409`). Save errors all enter the same blocked-save path (`234–281`).

I created a disposable Page, then changed its route to the existing `/work/`. The UI displayed **UNSAVED CHANGES · EXPORT JSON** and instructed export/reload. Disk retained the valid `/audit-page` version. The disk safety works; the UX boundary is wrong for an ordinary validation mistake. Merely correcting the field does not reset `saveBlocked` under current logic.

**Proposal:** validate a candidate before replacing committed browser state. Keep the invalid draft visible with an inline message and the last valid document intact. Reserve export/reload recovery for revision conflicts or genuinely uncertain transport outcomes.

Reuse the existing good clone/validate/assign pattern rather than inventing a new state system. A small transaction helper can remove a class of problems across routes, schema, records, assets and site settings.

**Acceptance:** duplicate/invalid routes, invalid slugs, bad references and schema mistakes never disable otherwise valid editing or overwrite disk; the field explains the problem and can be corrected normally.

### F03. “Typed collections” need a shared typed contract

**Evidence:** `src/model.mjs:74–90` validates collection shape, record IDs and slugs but not the full field definitions or field values. Targeted probes accepted:

- `year: "not-a-number"` for a number field;
- `featured: "false"` for a boolean field;
- `tags: 42` for a tags field;
- another field named `title` with unsupported type `unknown-widget`.

The UI's conversion functions are useful but are not a contract for file imports, agents or API writers. A truthy string `"false"` is particularly misleading where the renderer filters featured records.

**Proposal:** one allowlisted field definition vocabulary; unique keys; required structural fields protected; compatible value checks with explicit empty/optional semantics; safe asset-reference checks. Do not make every custom field mandatory. Keep unknown extension data only where deliberately supported.

Use JSDoc types and a small machine-readable contract if useful; a TypeScript migration or schema framework is not prerequisite. Prefer deriving UI options and agent documentation from one definition rather than maintaining competing copies.

**Acceptance:** Studio, imports, API and agent checks accept/reject the same document; diagnostics identify collection, record and field, not just “invalid data.”

### F04. Finish the Page lifecycle

**Evidence:** Page creation sets `status: "Draft"` (`studio/index.html:1002`). The Page inspector (`renderInspector()`, around `646`) exposes title, route, template, placeholder, editorial approval, master spacing and outlines, but no Draft/Published status selector. The newly created audit Page remained Draft on disk. `collectPages()` publishes only Pages explicitly marked Published.

A user can create and design a Page but needs JSON knowledge to make it part of the website. “Content approved” is a different flag and does not do this.

**Proposal:** a clear Page visibility control and visible Draft badge. Distinguish inclusion in the next build from publication to the live host. Provide the same distinction for records. Add Page deletion only with dependencies and an undo/recovery path, not as an isolated destructive shortcut.

**Acceptance:** create → edit → preview → include in build → add to navigation is possible without JSON editing, and does not deploy until an approved release.

### F05. Studio preview links should preserve the authoring workflow

**Evidence:** the Studio click handler (`1292`) expects `data-open-generated` attributes for generated records. The current shared renderer emits public Card links without that hook. Ordinary authoring-server responses for `/work/balkan-house/` are 404. Navbar links have a separate editor hook, but ordinary authored buttons and record Cards are not uniformly mapped.

This is a source/HTTP finding; the complete click was not reproduced after the browser dialog issue.

**Proposal:** one explicit preview navigation resolver using route identity. In Studio, internal links open the appropriate Page/record preview, or deliberately open the separate public preview. External links keep normal behavior. Do not create a second route store or a second rendering implementation.

Also distinguish “Preview inside Studio” from “Open generated website.” The current Overview's “Open website” opens Home authoring, which is surprising wording.

**Acceptance:** Home → project → Journal → post works inside Studio without falling into a server 404 or unexpectedly discarding the editor context.

### F06. Deletion and schema edits need dependency-aware transactions

**Evidence:** asset deletion already has useful usage protection. Template deletion checks several relationships. However `delete-scope` only guards frame references before removing a Component; ordinary `Card.reference` and query-template uses are not comprehensively protected there. `remove-field` deletes the field and all values directly, including structural fields such as `slug`. Removing `slug` then fails shared validation; this was confirmed in memory, not by destructively editing the real site.

**Proposal:** a small common usage report: “used by these objects.” Use it for delete/reassign and rename warnings. Protect required keys. For optional bound fields, explain affected Items before removal; do not silently make their content disappear. Run candidate validation before assigning deletions.

Do not build a relational management system or generic dependency database. A traversal over the small document is enough.

### F07. Separate publication intent from project progress

**Evidence:** Pages require `status === "Published"`. Records publish unless `status === "Draft"`; deleting a record status was accepted and its detail route remained generated. The `published` collection filter selects only Published, Complete or In progress (`render.mjs:77`), whereas other paths include any non-Draft state. Projects use business states such as Research and Concept; generic collections can define different status options.

There are currently several concepts: business progress, build visibility, detail-page generation, editorial approval, placeholder status and site indexing. They are not synonyms.

**Proposal for discussion:** make website inclusion explicit and consistent without proliferating switches. A clear publication field independent of project progress is one option. Another is an explicitly defined per-collection visibility mapping. Choose the simplest model for the actual TA workflow and migrate once; do not create many configurable status engines.

**Immediate safe fix:** require valid publication-relevant state or fail closed on missing state. Do not publish malformed imported records by accident.

### F08. Silent fallbacks hide authoring mistakes

**Evidence:** `bind()` replaces missing fields with empty strings. A nonexistent direct image asset passes `validate()` and renders a choose-asset placeholder. `safeHref()` replaces unsupported links with `#`. These prevent unsafe output but do not tell the author that their intent was not fulfilled.

**Proposal:** a read-only diagnostic pass that reports missing direct assets, unresolved bindings, dead internal routes and unconfigured destinations. Separate errors from warnings: empty optional values and fail-closed contextual queries can be intentional. Keep rendering safe; make the mismatch visible before release.

**Acceptance:** an agent can get precise JSON diagnostics; a human can click a finding to the relevant Page/Item. Do not demand a graph visualisation to achieve this.

### F09. Navbar validation and layout disagree

**Evidence:** the model allows up to 12 navigation links. The renderer reserves six columns for links, advances at least one column per link, then caps the start at 12. An eight-visible-link probe produced areas `7/8, 8/9, 9/10, 10/11, 11/12, 12/13, 12/13, 12/13`. Valid input therefore creates overlapping links.

**Smallest fix:** enforce and explain the current layout's real visible-link capacity. We currently have three published links, so a menu redesign is not needed to fix the mismatch.

**Design decision if larger navigation is needed:** revise the shared Navbar layout/interaction once. Do not squeeze labels or add per-page exceptions.

### F10. Clarify what a shared template owns

The V2 architecture successfully separates unique roots from reusable slot templates. But the default Project/Post slot templates mainly wrap an empty main slot. Record creation copies the legacy detail tree into each unique root. This makes existing records independent, but also duplicates title/image/metadata/CTA structure users may expect to remain shared.

**Consequence:** “Edit shared template” can suggest broader visual propagation than actually occurs. Changing an old seed template changes future records, not necessarily existing record compositions. Seven retained templates include legacy seeds alongside three slot layouts, increasing conceptual load.

**Decision:** should the shared record layout own the stable title/metadata/cover/CTA, with the unique composition owning the narrative? Or is full bespoke record layout the central promise? A useful compromise is a clear standard authoring path plus an explicit custom narrative, both using the same Card/Item model.

Start by explaining/filtering template categories and using existing component references for genuinely shared sections. Avoid removing compatibility or redesigning all records just to make the data model aesthetically pure.

### F11. Make saving and undo one understandable promise

Good foundations already exist: ETags, serial writes, strong revisions, atomic disk replacement, bounded history and conservative conflict handling.

Remaining gaps:

- `persist()` queues whole-document writes without coalescing; several queued jobs may serialize the same latest state.
- A successful earlier save can briefly show Saved while later work remains queued.
- `beforeunload` protects blocked saves, not every pending save.
- Structure undo is limited to Card trees; fields, route changes, tokens, styles, schema and navigation do not share the same user-visible undo guarantee.
- `choose()` clears folding, selection and filters; context is lost when moving between scopes.
- Agents editing disk while Studio is open correctly cause a conflict, but the workflow for coordinating those edits is manual.

**Proposal:** an explicit clean/dirty/saving/conflict/error state with pending-work awareness; coalesce queued snapshots; preserve the current conservative conflict policy. Add a bounded site-edit undo boundary only where it prevents real mistakes. Do not promise collaborative live merging or durable history if we are not implementing it.

For human/agent coordination, a status command plus revision-aware apply is likely enough. Keep Git as durable history and snapshots as recovery; neither replaces immediate editing undo.

### F12. Semantic levels and scoped identity need small corrections

- `headingLevel: 3` passes model validation, but a body-style text Item renders as `<div>`, not `<h3>` (`render.mjs:194–203`). Other type roles can similarly override the intended semantic level. The UI does not expose a clear independent heading-level choice.
- Record IDs are unique within a collection, while `resolvePreviewRoute()` searches collections by matching ID. A Post with the same ID as a Project was accepted; inferred preview routing returned the Project URL. Explicit route arguments avoid the issue in current generated output. Fix the inference boundary rather than falsely requiring globally unique IDs everywhere.
- The site logo's accessible name is hardcoded “TA — Home” even when its visible text is edited. Navigation active-section inference also hardcodes `/work/` and `/posts/`.
- Fields view and inspector can render the same `fld_featured` ID twice; this was visible in the actual record UI tree.

**Proposal:** explicit scope identity, semantic level independent of visual role, names derived from editable content, unique control IDs. These are small correctness changes, not a reason to build a generic router.

### F13. Make media support coherent before making it sophisticated

The UI offers “Reference” and an editable “Image file / URL”. `assetSrc()` can render HTTP(S) images, but build-time media validation requires local `/assets/...` files. Empty reference metadata is also accepted by the model but can later fail a build. The Studio server serves only narrow uploaded/generated paths, while the build accepts broader local asset directories. Under `TA_DATA_ROOT`, demo/placeholder reads still come from the engine root rather than the selected data root.

**Proposal:** make local imported files the obvious default. A thumbnail/name picker should set stable IDs for Image Items; retain a clearly marked advanced binding input. Align UI, validation, server and build support. If remote references are intentionally unsupported for export, say so before users invest in them.

Project-code changes currently validate uniqueness but do not warn that matching asset queries can become empty; an in-memory code-change probe left the asset's old code untouched. Show affected matches before committing such a change; offer a simple explicit update of matching metadata only if needed.

Do not start with arbitrary SVG upload, a relational asset manager or a custom image-processing stack. Keep approved static SVGs and safe raster upload. Add actual dimensions/byte information and a useful picker first.

### F14. Website metadata should be editable without becoming an SEO product

The renderer already has titles, descriptions, robots, optional canonical URLs, Open Graph/Twitter metadata and a custom-domain sitemap. This is a good baseline.

However bespoke Page descriptions all use the site description; no small per-Page description/social-image workflow is present. Site description/name are not prominent editable Website settings. Language is hardcoded `en`; article metadata is tied to the `posts` ID. The custom 404 uses separate legacy markup and the local preview serves plain-text 404 responses rather than exercising that page.

**Small useful set:** Page/site description, a deliberate social image, document language if actually needed, favicon, functioning contact action and a 404 rendered through the same system. Keep canonical origin and indexing clear and independent from editorial approval. Redirects matter when changing real published slugs; do not add a redirect platform before we have those migrations.

Structured data, full-text search, analytics integrations and automated SEO scoring can wait until real content demonstrates their value.

### F15. Documentation drift is an agent reliability problem

`docs/ARCHITECTURE.md` still describes M8 as in progress and a V1 branch lifecycle. README sections still describe Home/Studio and published records as legacy in places after the M16 migration. Older media/render documents describe responsive output. The M10 historical document contains a literal `\n` header and a supersession claim about default indexing that no longer matches the later explicit site switch. Active guidance still contains some “V2 tests deferred” text after accepted release.

**Proposal:** a short current architecture page, one live roadmap, one current design reference/index and dated history. Preserve historical logs but make them visibly historical. Fix commands that reference removed npm scripts. Put compact examples and supported operations close to the code.

Do not “solve” drift by writing another giant overlapping instruction document. The audit itself is a discussion artifact, not another source of runtime truth.

## 6. Studio UX: make the frequent path obvious

### 6.1 Current journey review

| Job | Current experience | Smallest meaningful improvement |
|---|---|---|
| Start editing | Overview is orderly, but uses “Prototype 02”, “FILE ASSETS · M3” and technical copy | Current product name, clear local save state, useful recent/open actions |
| Change a headline | Navigate Page → find tree/canvas Item → inspector text → blur | Clear selection, comfortable text field, preserved focus, optional direct edit affordance |
| Write a Post | Table has many columns; opening lands in Preview; Fields duplicates inspector controls | A writing-focused Fields view, predictable open behavior and one primary edit surface |
| Add a Page | Simple creation works; publication state is not normally editable | Complete lifecycle and clear Draft state |
| Add an image | Upload in library; Image Item expects ID/binding text | One reusable thumbnail picker with upload-and-select |
| Build a gallery | Powerful AND query editor, but raw fields/bindings and unexplained empty state | Match count, sample context, thumbnails and a helpful no-results explanation |
| Change shared design | Styles work; scope is technical and feedback is mostly textual | Usage links, small preview sample and clear inheritance/override indicator |
| Reorder a section | Tree reorder changes reading order, not explicit grid position | Say “Reading order”; show/review placement separately |
| Make layout changes | Four panels and many controls compete for space | Focus mode and progressive disclosure; keep advanced geometry available |
| Preview the real site | Separate terminal command, no stale-build signal | Explicit preview entry and last-build state; rebuild deliberately |
| Recover a mistake | Tree undo works; metadata/schema edits are uneven | Consistent small transaction/undo boundary and inline errors |
| Release | Good scripts, but much process knowledge lives in docs/terminal | One concise local release checklist/report; retain user merge approval |

### 6.2 Workspace hierarchy and space

At the observed 1280-wide viewport, Workspace, Structure and Properties leave a relatively narrow canvas. Public typography scales with that canvas, so even large headings become small while surrounding inspector labels stay fixed-size. The preview can be technically faithful but uncomfortable to judge or edit.

**High-return options:** a focus button; remembered panel widths/folding per scope; Fit width versus actual-size/zoom controls; an easy way to return from a shared object to the originating Page. These are Studio changes and need not alter public website geometry.

Do not remove the tree or inspector. Make them cooperate rather than require all four regions to be equally prominent all the time. The M8 spec mentions a resizable Structure panel; the current UI mainly supplies fixed CSS widths and a hide control.

### 6.3 Writing should feel like writing

The record Fields view is a good foundation. It should not show the same metadata inputs again in the right inspector. Give the body text comfortable width, a useful label, supported formatting examples and a simple Preview transition. The present rich-text syntax is a deliberate small Markdown-like subset, not full Markdown; say exactly what works.

Inline editing on the canvas is an idea, not an automatic requirement. Start with a better inspector/writing form. Rich contenteditable behavior can create complexity around selection, bindings, undo and clipboard handling. Add it only if the simpler path remains frustrating.

For bound Items, make the difference between **editing field value** and **editing binding expression** clear. A user changing a project title should not accidentally replace `{{title}}` with a hardcoded string in a shared object.

### 6.4 Shared objects should communicate their reach

“This affects 4 Project pages” is more useful than a generic “reusable” label. Show a short list of usages with navigation. When editing a template/component/style, keep a return link to where the user came from. Give sample selection to contexts that need it; a reusable gallery cannot be judged meaningfully with no record context.

These improvements also make the application easier for agents to inspect and explain.

### 6.5 Progressive disclosure beats more controls

For a text Item, lead with content, role/style and inherited appearance. Put grid coordinates and advanced binding/overflow settings behind a clear expandable section. For a Card, lead with its purpose and children; expose geometry when requested. Keep precise operations accessible rather than deleting them.

Use human labels such as “Outline”, “1× spacing” and “Text role”; avoid raw `border`, `false`, `x1` where they leak implementation unnecessarily. The Styles screen currently displays these raw values. Keep the underlying JSON precise.

Remove duplicated entry points where they create doubt. There are Add object, Add section/object, Add section and Add child controls with overlapping behavior. One contextual Add plus a clear tree action may suffice; verify discoverability before removing shortcuts.

### 6.6 Joy is fluency and confidence

For this tool, joy should come from seeing the right content at the right scale, making a small edit, seeing a clear result, and knowing how to undo it. It does not require animations, mascots, extra modes or a large command palette.

Low-cost polish includes sensible labels, remembering context, useful empty states, no browser alerts for routine validation, good keyboard focus, a visible saved state and fewer competing controls. Fix “Newss”, stale milestone badges and misleading action labels. These are small signals that the tool understands its own current state.

## 7. Design-system review and discussion points

### 7.1 Preserve the current grammar

The current public system is intentionally grayscale, mono-led, print-like and page-width-proportional. Cards have explicit integer grid areas, positive 1×/2×/4× master spacing, shared rounding and optional outlines. Constrained Cards use equal tracks and width-derived height; unconstrained rows use content heights. Items clip by default and can opt into inner scrolling that chains to the page. Studio uses its own selection accent.

None of the proposals below silently replaces those decisions. A code bug that violates an existing rule can be fixed directly. A new rule, exception or tradeoff must be discussed first and then applied consistently.

### 7.2 D01 — fixed composition versus comfortable reading

**Question:** is the public site primarily an architectural presentation, a reading experience, or both?

The current small-screen behavior is a deliberate design choice, not a forgotten responsive implementation. But a typical 1.04u body role becomes about 4 CSS pixels when the page content width approaches 390px; a 0.78u nav role becomes about 3px. Real content widths are slightly smaller after padding. This is an implication of the rule, not a measured mobile screenshot.

Browser zoom alone should not be assumed to solve every reading problem: page-relative type can change as the layout viewport changes. Test actual zoom/text-resize behavior before claiming a result. Long articles and touch navigation deserve explicit consideration even if the portfolio composition remains fixed.

Options to discuss, in increasing complexity:

1. Keep the print site and explicitly accept its audience/interaction tradeoff; improve zoom/navigation affordances only if needed.
2. Preserve portfolio geometry but introduce an intentionally designed reading treatment for long-form content and accessible navigation.
3. Adopt a restrained adaptive layout rule across the public system.

I would explore option 2 before a full responsive rewrite, but not implement it without agreement. Avoid maintaining two unrelated rendering systems.

W3C's reflow guidance has exceptions for content genuinely requiring two-dimensional layout; it does not automatically exempt all surrounding text/navigation. Resize-text and target-size guidance provide useful review questions. This audit does not certify or declare overall conformance. Sources: [Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html), [Resize Text](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html), [Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

### 7.3 D02 — deliberate nesting versus accidental visual scaffolding

One-main-slot assembly introduces a template root, slot Card and composition root before narrative Cards. Positive padding and outlines at each level accumulate. The review captures visibly show several nested rounded outlines around content.

Some of this is honest expression of the design model; some may be too prominent for visitors. Ask whether structural Cards, spacing Cards and visual panels should all look the same. Do not flatten them behind the author's back: nesting currently affects padding and coordinate systems.

Cheapest experiment for discussion: compare the existing public outline toggle, with Studio selection aids preserved. A deeper change could distinguish a structural frame from a visible panel through an approved style rule. Relaxing mandatory padding on any Card is a system change and needs explicit agreement.

### 7.4 D03 — type roles, semantic levels and fit

Five basic roles are sensible. Their values are partly global and partly overridden by semantic CSS variants (`public.css` includes hero, record, approach and closing treatments). Named Item styles mainly choose role/tone/weight; they do not currently control a full type scale.

Prefer an explicit, small typography contract over ad hoc title-fitting CSS. Determine whether existing variants are intentional components of the system or historical exceptions. If a type scale becomes configurable, centralise only the roles we actually use; avoid dozens of typography tokens.

At 1280×720, a DOM probe found the Home methods heading had 73px of scroll content within a 52px Item, while a small hero title discrepancy was 203px versus 200px. The first is a useful clipping finding; the latter should be visually checked before treating rounding/glyph metrics as a defect.

**Important:** report overflow to the author; do not automatically shrink type, rewrite text or rearrange cells. Decide whether to change content, authored area or a shared design rule.

### 7.5 D04 — content-height rows and placement expectations

“Equal grid divisions” remains prominent in the inspector while height-off rows are content-sized. That is now consistent with the documented M7 height-off behavior, but the UI language can still suggest equal rows in all cases.

Make the two behaviors explicit. Also clarify that tree reordering changes reading order, while grid rectangles determine visual position. A user expecting “move up” to move a section visually may otherwise interpret correct behavior as broken.

### 7.6 D05 — shared layout versus unique composition

Resolve F10 as a product decision, not merely a refactor. A normal Post should probably be easy to write without copying and maintaining a complete page tree. A bespoke Project should still support a unique narrative. We can preserve both with one renderer and the same Card/Item grammar.

The design question is which stable parts belong to shared templates/components and which belong to the unique composition. Naming and UI should match that ownership.

### 7.7 Public-site quality beyond layout

The current grayscale identity is coherent. Potential improvements are mostly editorial hierarchy and real content, not more decoration:

- Make the practice and selected work understandable quickly.
- Ensure real covers have intentional crop/aspect rules and useful alt text.
- Choose a primary contact action that can actually work; storing an email does not itself make the current booking CTA useful.
- Review long-form reading width, paragraphs, lists, headings and image captions with realistic content.
- Check card links for clear affordance, keyboard focus and meaningful reading order.
- Reconsider whether placeholder/meta scaffolding should dominate the first viewport once genuine work is added.

The current 780-byte placeholder media inventory is not evidence of production image performance. Do not optimize imaginary production bottlenecks, but leave a clear path for appropriately sized real media.

## 8. Agent friendliness without an AI platform

### What already helps

Plain files, stable IDs, pure exported model/render/tree functions, deterministic queries, no framework compilation requirement, actual tests and explicit design rules make this unusually approachable for agents.

### What currently costs agent effort

- Discovering supported JSON shapes from a mixture of examples, historical documents and conditional validator code.
- Editing a large full-site file for a small scoped change.
- Knowing which fields are truly validated versus merely expected by UI code.
- Locating a node when its ID is only unique within a scope.
- Recognising which template definition is a legacy seed and which is active layout.
- Understanding silent missing bindings or a zero-result gallery.
- Coordinating a direct filesystem edit with an open Studio revision.
- Running expensive release checks when only fast structural feedback is needed.

### A minimal agent contract

Start with two things, not a custom MCP server:

1. **A current data/authoring reference** with short valid examples: Page, record, Card/Item, component reference, style override and contextual gallery. Identify stable IDs, required fields, supported binding contexts and operations that need approval.
2. **One read-only check/inspect command** with machine-readable diagnostics: severity, code, scope and path; route inventory; missing references; unsupported values. The same validation functions serve Studio.

If direct editing remains error-prone, add a narrow revision-aware apply/dry-run command using the shared operations layer. Prefer meaningful operations over arbitrary evaluation or a broad patch DSL. A patch summary should state what scopes change and whether routes, shared usages or publication intent are affected.

Example desired feedback, not a committed interface:

```json
{
  "valid": false,
  "diagnostics": [
    {
      "severity": "error",
      "code": "route-conflict",
      "scope": "page:about",
      "path": "pages/about/slug",
      "message": "This route is already owned by page:work."
    }
  ]
}
```

An agent should be able to validate a typo fix without launching Chrome, and should still run relevant browser checks for interaction/layout changes. Do not make every edit pay the full release cost.

**Avoid for V3 unless a real need appears:** embedded model calls, autonomous CMS publishing, cloud agents, multi-agent coordination UI, vector databases, plugin registries, a hosted API or a generic natural-language action engine. Agent-friendly data and diagnostics deliver most of the value first.

## 9. Safety, resilience and website fundamentals

### Keep the existing safety investment

Do not weaken ETags, atomic file replacement, upload bounds, origin checks, escaping, component-cycle validation, snapshots or static-output exclusion to simplify a UI flow. They already protect real work and are not speculative infrastructure.

### Small hardening, not enterprise security

- The local server checks Origin but not Host. A read-only probe with a different Host returned 200; a foreign Origin returned 403. Restrict accepted Host names as well. This is a source/probe finding, not a demonstrated exploit or a demand for accounts/authentication.
- Keep the editor loopback-only. A multi-user or remotely writable Studio is a different product.
- Media validation checks signatures, not full image decoding. Do not claim uploaded data is comprehensively sanitized. Trusted checked-in SVG and arbitrary user-uploaded SVG have different handling needs.
- Clarify whether external file edits are supported during active Studio use and when a reload is required. Never silently overwrite either side.
- Protect pending saves on close/reload, not only already-failed saves.

### Website basics inventory

| Capability | Current state | V3 recommendation |
|---|---|---|
| Pages and project/post routes | Implemented and portable | Complete lifecycle and route diagnostics |
| Shared layouts/components | Implemented | Clarify ownership and usage feedback |
| Content collections | Flexible UI, incomplete typed contract | Finish core validation before adding more field types |
| Media library and replacement | Real local files, stable IDs | Picker, dimensions/size information and explicit public export inventory |
| Typography/spacing/palette | Coherent existing system | Discuss a small rule set for readability, nesting and clipping |
| Long-form content | Small formatting subset and textareas | Improve writing surface and document supported formatting |
| SEO basics | Titles, site/record description, robots, canonical/sitemap and social metadata | Add useful per-Page metadata and a favicon; avoid SEO scoring features |
| Accessibility basics | Semantic landmarks, headings, alt attributes, focus/skip link and keyboard tree | Correct semantics/labels, dialogs and text/target behavior; test actual content |
| Contact | Optional settings, inert booking CTA | Choose useful verified destinations and a deliberate fallback policy |
| Local preview | Builds on start, then serves static output | Show stale/current state and an explicit refresh/rebuild action |
| Error page | Hand-authored 404 separate from shared composition | Exercise and align it with the system |
| Backups | Verified JSON+all-media snapshots, new-folder restore | Make commands discoverable; source-code/local-only Git backup is separate |
| Public package | Independent manifest/CRC/SHA verification | Keep; correct inventory boundary rather than adding packaging features |
| Publishing | Approved main merge → Pages | Keep existing simple release rule |
| Analytics/search/forms | Not a general feature set | Add only for an actual website requirement |

## 10. Tests and quality: improve signal, not test count

The current suite is valuable: real file saves and uploads, optimistic concurrency, invalid JSON recovery, render parity, tree operations, deep/large trees, snapshots and independent release artifacts. Preserve those protections.

The release pass also revealed that many tests still targeted old `blocks` shapes after canonical composition migration. Some assertions validate exact current sample geometry, markup strings or counts rather than a general invariant. The large browser script mixes many milestones in one sequential journey, so an early failure can hide later behavior and diagnosis can be slow.

### High-return test changes

- Add focused regressions for F01–F09, especially ordinary invalid edits, publication status, schema types, missing references and public media inventory.
- Keep engine contract fixtures small and independent of the current TA homepage where possible. Keep a separate canonical-site integration check for intentional real-page structure.
- Split the browser journey into named scenarios with shared setup, isolated disposable data and useful failure output. Keep the current no-dependency harness if it remains reliable; do not add a testing stack just for fashion.
- Test the basic complete journeys, not only that controls exist: create a Page, publish it to build output, navigate preview, write a Post, choose an image, edit a shared component and recover invalid input.
- Include a few rendered overflow/heading/route checks with realistic long titles and body text. Distinguish intended layering/clip from accidental content loss.
- Separate fast model/render checks, focused browser checks and full release acceptance. Full acceptance remains necessary at release, not at every harmless edit.

Do not pursue arbitrary coverage percentages, snapshot every control, or duplicate independent ZIP verifier logic merely to make it “DRY.” Independence there is useful because it can catch packager mistakes.

## 11. Prioritisation under “less is more”

### Prefer root-cause work

| Candidate | User value | Effort | Leverage | Design decision? |
|---|---|---|---|---|
| Shared candidate-validation transaction + inline errors | Very high | M | Fixes routes, schema, deletion and several recovery problems | No new public visual system |
| Page status + truthful preview/publish labels | Very high | S–M | Completes the basic website lifecycle | Visibility semantics need agreement where broader than Pages |
| Public media inventory | Very high before real assets | M | Corrects export, budget and cleanup boundaries together | Publication policy decision, not an aesthetic change |
| Typed schema/reference diagnostics + JSON check output | Very high | M | Improves human safety and agent reliability together | Contract decisions for optional/required values |
| Image picker with upload-and-select | High | S–M | Removes a frequent need to know IDs | Fits current system |
| Writing-focused Fields view; remove duplicate controls | High | S–M | Better content work with less UI | Studio interaction review |
| Focus mode + remembered context | High | S–M | Improves every design task without public-layout changes | Studio layout review |
| Clear usage links and return-to-origin | High | S–M | Makes shared editing safer | Fits existing ownership model |
| Current documentation cleanup + small authoring examples | High | S | Reduces future agent mistakes quickly | No |
| A few useful module extractions | Medium-high | M | Makes subsequent work easier if paired with real fixes | No |
| Per-Page description/social image + shared 404 | Medium-high | S–M | Website basics without a platform | Metadata/404 visual review |
| Broad responsive redesign | Potentially high | L | Audience-dependent; touches system deeply | **Yes** |
| Full rich-text/contenteditable editor | Uncertain | L | Can introduce extensive editing complexity | **Yes** |
| Image variant/compression pipeline | High with real large media | M–L | Premature to tune against 4 tiny placeholders | Pipeline decision |
| Generic relationship/query engine | Low current evidence | L | Expands the product far beyond actual need | **Yes; defer** |
| Framework/database/plugin architecture | Low current evidence | L | Large migration cost with little immediate user benefit | **Defer** |

### A sensible scope ceiling

Do not call all of the above “V3.” A focused sprint could select a few closely connected outcomes: trustworthy editing, complete Page lifecycle, safer media publication and one noticeably better writing/design workflow. Add agent diagnostics and documentation alongside those changes where they reuse the same work.

If we choose a major public design-system evolution as well, deliberately reduce other scope. Avoid building a new editor, new website layout, new image pipeline and new agent API in the same sprint.

### Things I would actively avoid

- Rewriting the working renderer or moving to a frontend framework before exhausting small improvements.
- Moving content into a database or mandatory per-record files.
- Making the public site depend on a remote editor/API.
- Adding a general relationship manager for one project-code match.
- Automatically fitting text by shrinking type or changing copy.
- Enforcing elaborate CI/PR ceremony during our local sprint.
- A new plugin/extension system or embedded AI product.
- Cleaning up every historical utility before improving a real user journey.
- Treating the absence of authentic portfolio assets as a reason to stop safe authoring-tool improvements.
- Optimizing placeholder-site performance as though it represented genuine production media.

## 12. Questions for our planning conversation

These are discussion prompts for the next plan session, not blockers to this audit and not requests to approve implementation now.

1. **The everyday task:** what should feel effortless first—writing Posts, arranging bespoke Pages, or creating Project narratives?
2. **The public experience:** should the fixed print composition remain universal, or should reading/navigation gain a deliberately different rule?
3. **Shared ownership:** which parts of every Project/Post should update together through templates, and which should always remain unique?
4. **Editing model:** is a clearer inspector/writing surface enough, or do we genuinely need direct canvas text editing?
5. **Nesting:** are all visible outlines and accumulated padding part of the intended public identity, or partly useful authoring scaffolding?
6. **Publication:** what is the simplest understandable way to separate project progress, Draft/Published and live deployment?
7. **Agent role:** mostly content/metadata changes, layout authoring, or both? Start tooling with those real operations.
8. **Media:** do we need local image upload only for V3, or are approved SVG imports/remote references genuinely part of the next use case?
9. **Sprint ambition:** prefer a concentrated usability/reliability sprint or one major design-system evolution plus a smaller set of fixes?

## 13. What “better V3” would look like

Before turning this into a roadmap, I would judge proposed work against a few observable outcomes:

- A new Page can be created, edited, included in output and linked in navigation without JSON surgery.
- A wrong route or field value is corrected in place, without an export/reload incident.
- A Post can be written and previewed comfortably without understanding the layout engine.
- An image can be chosen by looking at it, not by memorising an asset ID.
- A shared change clearly identifies what it affects and allows a quick return to the original task.
- An agent can inspect/check a scoped edit and receive precise diagnostics without reverse-engineering historical instructions.
- Private/unregistered/draft-only media is handled according to an explicit public-export policy.
- Design changes are explainable through agreed shared rules; no silent one-off title fixes.
- The project remains understandable as a small folder of files, runs locally without package installation for ordinary use, and exports a portable static site.

**Proposed next step:** discuss the small set of product/design choices above, select the highest-leverage outcomes, and only then update the single living V3 roadmap. This audit deliberately leaves implementation and scope approval open.

## Appendix A. Reproduction notes

All probes below used structured clones or ignored disposable data, not production content.

| Probe | Result |
|---|---|
| Set Project number/boolean/tags fields to incompatible types | Shared `validate()` accepted the document |
| Add duplicate `title` field with unsupported field type | Shared `validate()` accepted the schema |
| Delete a Project record's `status` | Validation accepted it and `collectPages()` still generated its route |
| Set a direct Image Item's source to an unknown asset ID | Validation accepted it; render produced a choose-asset placeholder |
| Set a body text Item `headingLevel:3` | Validation accepted it; `renderBlocks()` returned a `div`, not `h3` |
| Add enough published Pages/nav entries for 8 visible nav links | Validation accepted; final 3 links occupied the same `12/13` column area |
| Reuse a Project ID for a Post and infer its preview route | Validation accepted per-collection identity; route inference returned the Project route |
| Change a Project code while an asset retains its old code | Validation accepted; no migration/warning contract was triggered |
| Add an unregistered harmless `.txt` file under sandbox `assets/`, then build/package/verify | File copied; ZIP independently verified as valid |
| Create a Page through UI | Saved as Draft; normal inspector lacked a publish-status control |
| Change that Page's route to `/work/` | Disk remained valid; browser entered export/reload blocked-save state |
| Request authoring API with unexpected Host and no Origin | HTTP 200; foreign-Origin request returned 403 |
| Request a generated project route on authoring server | HTTP 404; renderer lacks the old generated-record navigation hook |

The record-ID probe does **not** demonstrate wrong routes in current static output, which passes explicit routes. The Host probe does **not** demonstrate an exploit. The clipping probe is a diagnostic, not blanket evidence that every clipped Item is a bug.

## Appendix B. Main source map

Paths/line numbers refer to the audited baseline and may move during V3.

- `src/model.mjs:31` navigation contract; `74` collection/record checks; `146` node validation; `158` semantic level acceptance; `241` template compatibility; `298` Page composition contract.
- `src/render.mjs:22` grid sizing; `33` bindings; `77` collection filters; `138` generated galleries; `194` text semantics; `245` route inference; `255` navigation placement; `320` assembly/preview; `345` document metadata; `365` publication.
- `src/server.mjs:59` atomic write; `67` Origin boundary; `74` module/media serving; `113` upload; `156` JSON save.
- `src/build.mjs:16` media preflight; `25` directory copy; `45` separate 404.
- `src/style-system.mjs` style/token allowlists, resolution and validation; `src/page-assembly.mjs` one-slot assembly; `src/tree-editor.mjs` pure structural operations; `src/editor-history.mjs` scoped snapshot history.
- `studio/index.html:184` normalization; `234` failed-save state; `262` queue; `283` close protection; `286` scope changes; `344` full rerenders; `357` Styles; `393` table; `395` record views; `592` inspector; `738` dialogs; `749` object defaults; `802` node edits; `838` validated design edits; `897` actions; `1002` creation; `1056` field removal; `1083` deletion; `1292` preview click routing; `1398` table edits; `1477` generic direct edits.
- `scripts/media-budget.mjs` referenced-media budget; `scripts/site-snapshot.mjs` complete source-data backup; `scripts/package-site.mjs` archive inventory; `scripts/verify-site-package.mjs` independent integrity; `scripts/preview.mjs` build-on-start static preview.
- Design sources: `docs/M6_SOFT_PRECISION.md` (historical foundations), `docs/M7_PRINT_GRID.md`, `docs/M7_CARD_ITEM_DOM.md`, `docs/M8_EDITOR_PLAN.md`, design section of `docs/POST_V1_ARCHITECTURE.md`, `docs/logs/2026-10-16-m13-design-styles.md` and `docs/logs/2026-10-16-design-system-audit.md`.
