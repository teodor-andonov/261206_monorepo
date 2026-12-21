# Penbook — Prototype 02: Creative authoring

**Target:** `teodor-andonov/261129_penbook` (standalone Penbook; current default branch `master`).  
**Baseline:** Prototype 01 v0.1.0, including the completed 29 November UI/UX cycle.  
**Status:** Implementation brief · 29 November 2026. Documents remain experimental.

## 0. Agent prompt and context budget

> Continue the standalone Penbook repository. Implement this brief in coherent, tested stages. The objective is a useful, direct creative authoring application, not another foundation or a new prototype repository. Preserve working features and architecture; simplify the interface and improve actual authoring workflows. Treat this brief as the active scope authority. Do not inspect, reuse or modify Testlab, the A/B experiments, or unrelated repositories. Record meaningful deviations and blockers. Do not invent additional scope.

**Required reading:** root `AGENTS.md`, this brief, `README.md`, and `package.json`. Check the working tree and existing instructions; commit pre-existing local changes according to repository guidance. Inspect the relevant source and tests when beginning each stage. The architectural summary and baseline below are sufficient to start.

**Do not read by default:** `docs/PENBOOK_VISION.md`, the full `docs/PENBOOK_ARCHITECTURE.md`, Prototype 01 brief, old plans/reviews/audits/UI cycle notes, prior chats, other repositories, generated demo HTML/JSON or large embedded assets. If a material question cannot be answered from code and this brief, read only the relevant Architecture section or historical report excerpt. Architecture §14 is the concise decision register, not a backlog. Avoid loading generated presentation and Base64 into agent context; use structured extraction and targeted file reads.

At the outset place this brief in `docs/PENBOOK_PROTOTYPE_02.md`, update root `AGENTS.md` to identify it as the active brief and preserve the limited reading policy, and retain the founding documents as reference. Keep implementation in the existing standalone repository. Preserve the existing GitHub Pages and PWA workflow; no Testlab conventions, shared shell, gallery or infrastructure. Work in meaningful increments; commit tested changes. Publish the completed milestone on the existing Pages deployment and verify the actual hosted build. Report version, commit, URL, tests and unverified items. Do not claim that a successful build or push is deployment verification.

## 1. Baseline and objective

The standalone code already has a Vite build, Markdown-it and ProseMirror with in-place styled editing, a registered Markdown/image/SVG module system, nested grid/flow/freeform composition, three spatial views, keyed rendering, shared document history, HTML/JSON adapters, native file/folder operations, a command registry and palette, independently collapsible Blocks and Properties, light/dark themes and visual preset settings. The 29 November redesign already addressed several focus and navigation issues. Do not replace functioning mechanisms simply because earlier briefs describe them as future work.

The next gaps are direct graphical authoring, contextual interaction, compact chrome, richer content editing and reliable everyday file workflows. Source inspection shows three text-heavy toolbar rows, a purple accent, an SVG module focused on import/source, limited Markdown schema, single-corner freeform resize, inspector-led grid spans/reparenting, session-only folder access and manual saving. The current command registry defaults availability to visibility of the bound button, which must change if operational controls are hidden. The previous reports record seven model tests, a production build and six successful browser scripts; native Windows dialogs, installed offline launch and physical pen/touch remain unverified. Treat this evidence as historical until rerun.

**Success:** create a note, moodboard or sheet from blank, write directly, paste/import images, arrange and annotate them, and save/reopen without routine source or inspector editing. Make the document dominant. Target approximately 80% authoring experience, 20% supporting engineering (priority, not a quota). Maintain correctness and portability. A note, board, sheet, journal or page sequence is a configuration of the same engine, not a separate app or fixed file type.

## 2. Architectural contract

Preserve these established decisions from the standalone Vision and Architecture:

- Browser-only, local-first, file-first offline PWA; desktop Chromium first. No runtime server, account, remote storage, mandatory CLI or browser document database. Browser storage may hold preferences, presets and remembered handles, never authoritative documents.
- One thin authoritative JSON document with stable IDs, one root container, metadata/preset and resources. Only containers own compositional children. Atomic content blocks can own rich internal structures. Pages/slides are ordinary fixed-size containers. Native payloads remain native where appropriate.
- Independent layout, extent per axis, child sizing, placement, structural order, draw order and view. Freeform, vertical/horizontal flow and grid are shared layouts. Views navigate/frame without rewriting geometry. Explicit undoable conversion; preserve content/IDs and remembered placement where meaningful. No separate page or board engine.
- Small registered content/layout/view/format contracts. Core owns generic composition, validation, history and services; content modules own their data, internal editing, presentation and contextual commands; layouts own immediate-child arrangement; views own navigation; format adapters own encoding. No type-switch proliferation, general plugin platform, dependency graph or speculative abstraction.
- Edit/Source/Preview are complementary access surfaces. Edit is the live visual composition; Source edits validated authored JSON or native payloads; Preview removes authoring chrome. Share rendering with exported presentation where practical; never use generated HTML or DOM as a second authored document.
- Persistent Composition and Content modes inside Edit. Composition manipulates outer blocks; Content routes input to the active module and persists between blocks. Contextual tools, property controls and keyboard focus follow the active mode and selection. Navigation is independent of both modes. Preserve caret, page, camera and selection where possible.
- One chronological document history via validated meaningful transactions. Coalesce typing and gestures; transient overlays, selection and camera are not document changes. No competing module histories. Keep unrelated mounts stable; preserve resources through undo/redo. Avoid repeatedly copying large binary bytes; measure snapshot overhead before redesign.
- One preset structure: app library, document snapshot, active configuration. Opening activates saved snapshot; explicit save to app or document. Active presets affect working behaviour and future creation defaults, not existing authored geometry. Templates instantiate independent copies with fresh IDs; linked components deferred.
- HTML is primary portable editable format, JSON independent. Keep inert `script#document-source` and separate `script#document-resources` when needed. Preserve original image bytes and shared IDs. Regenerate presentation on open/save. Standalone HTML works offline without editor chrome or unrelated runtimes. Preserve unknown content payloads safely; validate before commit/write; do not execute imported scripts or unsafe SVG. Source-only agent edits are supported without loading generated markup/assets.
- Retain current vanilla JS/HTML/CSS, Vite, Markdown-it and ProseMirror unless evidence warrants change. Justify new dependencies and licences, package locally and preserve offline operation. Prefer simple native layout and small targeted refactors. Current schema is experimental; retain it unless a real requirement justifies a change, update tests/demos and record changes; no migration framework.

### Deliberate overrides and clarifications

| Reference | Prototype 02 decision |
| --- | --- |
| Architecture §7/E20 | Engine-first priority replaced by authoring-first for this milestone; no change to engine boundaries. |
| Architecture E02 | Prototype 01 independence applied to its initial creation. Now extend the standalone implementation in place. Testlab is out of scope. |
| Standalone `docs/261129_ui_ux_cycle.md` | Override its one-accent-colour rule: strictly grayscale application chrome. Preserve theme/document separation. |
| Architecture E07/E08 | Retain Edit/Source/Preview and both persistent working modes; simplify their controls rather than collapsing distinct concepts. |
| Architecture §10.1/E14 | Expand current three content modules. Simple visual vector editing is in scope; separate raster sketching and advanced vector tooling remain deferred. |
| Architecture §11.5–11.7/E18 | Reliable opt-in autosave and remembered folder handles now in scope. Actual HTML preview remains primary; browsing thumbnails optional, native OS handlers deferred. |

No fundamental change to the established architecture is intended. Report any material new decision before treating it as settled. The roadmap beyond this milestone is deliberately open.

### Source map (use only as needed)

`src/main.js` — shell, session, actions, file workflow and gestures; `workspace-controls.js` — commands and presets; `composition-panel.js` / `blocks.js` — tree, generic operations and inspector; `document.js` — validation/registries/history; `setup.js` — registrations; `presentation.js`, `spatial.js`, `grid.js` — render/layout/views; `markdown.js` — ProseMirror module; `visual-modules.js` — image/SVG; `formats.js`, `local-files.js`, `resources.js` — file and resource workflow; `app.css` vs `paper.css` — UI vs document styles; `presets.js`, `service-worker.js`, `vite.config.js`, `public/app.webmanifest` — settings/offline/build. Current docs describe schema v1 (`placement.free`, `placement.grid`, type `markdown`); inspect actual source before modifying it. Existing `tests/*.browser.js` provide regression flows.

## 3. Stage 01 — Quiet, compact workspace

Refine the current redesigned shell, not a wholesale rewrite. Use a minimal Bento-like arrangement: a dominant document viewport with a small number of rounded functional panels and compact floating/contextual controls. No decorative dashboard cards. Suggested layout: slim top bar with title and key controls, collapsible Blocks/Files on left, Properties on right, optional module tools slot, compact contextual toolbar, quiet status/navigation. Panels independently hide/show and resize, with a distraction-free mode. No advanced docking framework.

Strict UI visual rules:

- Pure neutral grayscale chrome, no coloured accents, including selection, focus, buttons, status and app mark. Muted light/dark themes; communicate states by contrast, outlines, icons and concise wording. Preserve accessible contrast/focus. Document colours, paper, images, drawings and export never change with shell theme.
- Use consistent modest rounding (about 8–12 px), small gaps (4–8 px), compact desktop controls (roughly 28–32 px high, 12–13 px text, 16–18 px icons as starting targets). Keep hit targets accessible; no oversized headers, decorative labels, persistent instructions, explanatory paragraphs, redundant section titles or nested cards. No gratuitous gradients/shadows. Error messages only where relevant.
- Use local Lucide icons (with accessible names and hover/focus tooltips); icon-only for familiar actions, icon + short text where clarity requires it. No CDN. Keep rarely used actions in command palette or contextual menus. Avoid multiple redundant permanent toolbars; don't hide necessary insertion, mode or navigation controls.
- Make current mode and active tool clear. Keep Edit/Source/Preview and spatial view choices accessible but separate in meaning. Preserve scroll/camera/page/caret when switching where appropriate. New blank note starts with visible insertion point and keyboard focus. New board has discoverable add/paste affordance, not a wall of help text.
- Improve existing `createCommands`: register stable IDs, labels, actions, context/availability, shortcut and icon metadata independent of button visibility; palette finds applicable hidden commands. Bind toolbar/menu/shortcut to same action. Provide optional contextual module tools panel without forcing each module to own global UI. Keep preset semantics and current visual settings rather than reimplementing from JSON. Display compact save/dirty/offline/zoom state and version/build commit when available.

Acceptance: both themes at laptop and desktop widths, minimal chrome with panels hidden, keyboard navigation/focus preserved, common commands searchable with hidden controls, document appearance identical across theme/preview/export. Inspect actual rendered screenshots in a real browser; CSS alone is not acceptance.

## 4. Stage 02 — Direct spatial authoring

Build on existing freeform gestures, hierarchy and layout engine. Prioritise ordinary interactions over a general-purpose design framework.

- Insert text/image/SVG/container into chosen parent or visible placement. Support board click-to-place, sensible defaults and flow insertion before/after a block. Clear feedback for insertion target and selection depth.
- Freeform: selection box, corner/edge handles, resize, drag, rotation with meaningful handle/keyboard precision; consistent parent-local coordinate mapping across camera zoom and nested transforms. Multi-select siblings, marquee, group movement with live feedback; preserve relative spacing. Snap to nearby edges/centres or grid with visible guides; modifiers to bypass snapping. Alignment/distribution and nudging as one-off operations, not new layout types.
- Flow/grid: drag to reorder in flow, visible insertion targets, grid cell/span manipulation with valid placements; hierarchy drag-and-drop reparent/nest/unnest with cycle prevention, explicit target and undo. Preserve world placement on freeform transfers where practical; disclose approximations when moving between layout types. Maintain structural order separate from draw order. Covered blocks remain accessible via tree. Exact numeric inspector remains available.
- Clipboard: copy/cut/paste/duplicate blocks with fresh IDs for copies, appropriate resource reuse and reference remapping. Same-document reliable first; cross-document transfer supported where dependency handling is demonstrably safe, otherwise explicit limitation. Clipboard image paste and local image drag/drop insert/replace according to active context. No remote image fetching or clipboard hijacking in text input.
- A gesture produces one transaction, pointer cancel leaves source untouched. Text editing, outer transforms, internal module gestures and camera input never act simultaneously. Preserve existing view conversion and extent behaviours.

Acceptance: on a blank board add, arrange, align and nest mixed content; grid sheet span changes and annotation stacking are usable directly; rotate/resize at non-unit zoom; drag group, cancel drag, undo/redo; convert layouts without data loss. Keep unrelated content mounted.

## 5. Stage 03 — Develop the existing native content modules

**Text / Markdown:** retain working in-place ProseMirror editor and native Markdown. Improve toolbar/keyboard/selection/caret, links, headings, lists, formatting shortcuts, quote/code, checklist and basic Markdown tables. Add predictable typing shortcuts where useful. Use the existing parser/serializer or justified compatible extensions. Test supported syntax round-trip, literal escaping, safe links and paste, IME, formatting and mixed-block undo. Do not silently discard unsupported Markdown constructs when editing; preserve or show a clear source-only fallback. No independent rich-text authority or separate history. Image blocks remain separate composition objects; text internals are not Penbook blocks.

**Image:** extend existing import/replace and shared resource handling. Paste and drop supported local raster files; choose/replace, contain/cover/fill, simple nondestructive crop/reposition in frame and reset, inline caption and alt in appropriate tools/properties. Keep original bytes; crop is authored display configuration, shared between editor and standalone renderer. One replace/crop transaction; deduplicate resources, retain history. No full image editor or filters.

**SVG / vector:** add an internal visual editor for basic rectangle, ellipse, line, arrow, text, selection, movement/resizing/deletion, fill/stroke, line width and basic internal stacking. Keep SVG as native authoritative payload for the supported subset (or propose an explicit alternative if necessary; do not maintain two editable sources). Existing imported supported SVG remains displayable and source-editable; unsupported geometry can be preserved as noneditable/locked with clear limitations, not silently destroyed. Use a safe subset, sanitize imported content and export, no scripts/external refs. Inner graphical coordinates and selection belong to this module, not outer block geometry. Static SVG presentation. Use contextual tools, shared document history and explicit source access. This is simple vector annotation, not a semantic graph or full Graphic Pad replacement.

Acceptance: author text directly with formatting and source round-trip, paste and crop a photo without changing resource bytes, create editable annotations visually, compose the vector block over a sheet, undo across text/crop/vector/outer move in order, save/reopen both formats and verify standalone offline presentation.

## 6. Stage 04 — Daily file and preset workflow

- Improve current standalone file explorer: compact folder list, name search, sorting, refresh, current file identity; quick New, Open, Save and Save As; clear dirty state. Keep ordinary local file authority and HTML default. Avoid accidentally overwriting an existing file when creating a new one; explicit confirmation for intended replacement. Preserve import/download fallback; download is not confirmed native save.
- Opt-in autosave for documents with authorized writable targets only. Debounce valid committed changes, serialize an immutable snapshot, serialize writes (no concurrent overwrite), mark only the saved revision clean, retry/report failures without losing edits. Never trigger picker prompts from background autosave. Do not rely on closing-window async saves. Before switching flush pending saves; skip discard confirmation only after confirmed success, retain current document on failure/cancel. New unsaved/read-only/imported documents require explicit Save As. Detect external changes before write using an appropriate revision/fingerprint and surface conflict with reload/save-copy/explicit overwrite; document residual race limits rather than promise atomic replacement.
- Remember last granted folder and optionally last file handle using IndexedDB only for handles/settings. Recheck permissions, request renewal from user gesture, fail gracefully if revoked, allow forgetting. No copy of authoritative document data in IndexedDB/localStorage. Preserve offline static assets and scope of current worker.
- Refine existing visual preset dialog: built-in presets, temporary working changes, explicit Save to app/document, useful default layout/size/content/module settings where supported, creation templates for new documents/pages captured from ordinary composition when useful. New page/template clones use fresh identities; presets don't alter existing authored content. No raw JSON required in common workflow. Keep optional source access.
- Optional browsing thumbnails only after core workflow is reliable; lazy bounded preview, no full-folder rendering on every edit or new embedded image payload by default. No native OS preview handler, ZIP or new format.

Acceptance: edit and autosave a disposable real file, switch quickly without stale writes; test in-flight edits, failed save, denied permission, external source edit, name collisions, restore folder after reload, re-grant access, offline local reopening; verify both saved formats. Record what requires manual desktop acceptance.

## 7. Stage 05 — Real creative walkthroughs

Use existing fixtures for regression; create/refine five compelling editable examples with realistic original/synthetic or appropriately licensed local content. Test each workflow starting from blank as well as by reopening the fixture. No screenshot substitutes, hardcoded demo-only rendering or instructions required to accomplish ordinary tasks.

| Example | User task |
| --- | --- |
| Research note | Type a heading and structured notes, format, paste a reference image, caption it, save/reopen. |
| Moodboard | Paste several images, arrange, crop, label, align and group, pan/zoom and save. |
| Visual thinking board | Write ideas, draw simple graphical relationships and arrows in a vector block, reposition outer blocks. |
| Architectural sheet | Fixed grid, plans/images/text, layered transparent vector annotation, grid span and draw-order changes, exact numeric placement. |
| Paged journal / portfolio | Create independent pages from stored template, edit text/images, switch modes/views, reopen and create another page. |

Preserve old mixed-composition and stress tests; include nested arrangements in new examples. All demos use same registry, core, file adapters and renderer. Do not implement special notebook/report/diagram document types. Evaluate visual quality and the actual authoring steps, not just successful parsing.

## 8. Stage 06 — Verification and release

Run `npm ci`, `npm test`, `npm run build` and existing real Chromium browser checks (see review's reproduction section only if needed); extend existing `stage1`, `composition`, `workspace`, `redesign`, `offline` and timing flows. Test Vite dev and production preview; verify actual standalone GitHub Pages subpath, app manifest, service-worker lifecycle, offline reload and demo assets. Preserve file:// standalone HTML tests. Do not claim physical pen/touch, native OS permissions, real folders or installed PWA launch from sandbox/headless tests. Keep a concise manual checklist for user testing.

Verify model invariants, unknown content preservation, safe source/SVG/Markdown, round-trip IDs/resources, independent view/mode/preset, shared history, stable unrelated mounts, gesture cancellation, keyboard ownership, save conflicts and permissions. Compare performance to prior matched fixtures; report measured conditions, no invented latency guarantee. Add realistic asset-heavy cases, profile history/encoding if needed rather than speculative optimisation. Check both themes and laptop/desktop widths via actual browser screenshots and walkthroughs. Record remaining limitations.

Product acceptance: a new note can be written immediately; a board can be composed by direct manipulation; an image and annotation can be edited without source; file switching/saving is predictable; a visually coherent document can be created quickly without frequent inspector use. Conduct timed representative tasks (aim to create a simple useful composition in five minutes, not a hardware latency promise). Report friction and decisions. Passing technical tests alone is insufficient. The user makes final manual visual/product judgment.

Update README and concise `docs/YYMMDD_prototype_02_review.md` with implementation decisions, test commands/results, known gaps, deployment evidence and next questions. Bump app version (suggest 0.2.0 for milestone). Keep existing standalone Pages workflow, verify hosted release and report exact commit and URL. No edits to other repos.

## 9. Non-goals

Dedicated raster sketch/pressure/palm handling; full vector CAD/precision editor or semantic graph; linked reusable components, named styles/token architecture, galleries/queries; charts/spreadsheets, 3D/CAD/computational/executable blocks; collaboration/backend/cloud; alternate ZIP formats, OS preview integrations, advanced export/publishing pipeline; framework rewrite, speculative plugin platform, backwards-compatibility migrations. Basic Markdown tables are text formatting, not a spreadsheet module. Keep long-term raster and vector modules distinct. Do not create scaffolding for these deferred capabilities. Decide Prototype 03 only after actual use of Prototype 02.
