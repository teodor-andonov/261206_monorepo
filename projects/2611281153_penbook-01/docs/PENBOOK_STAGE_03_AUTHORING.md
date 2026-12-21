# Penbook — Stage 03 authoring

**Scope:** Prototype 01, Stage 03. Interim Testlab authoring preview version 0.0.4, experimental schema 1.

## Architecture

The root entry point uses `src/ui/app.js`. A single Session owns the current Engine, Renderer, Navigator, Selection and Gestures. It hosts generic hierarchy and inspector controls, the contextual command list, native module tools and source dialogs. Authored composition remains the Stage 01 JSON tree, and the Stage 02 keyed renderer remains the sole document renderer. No framework, runtime dependency, second authoritative DOM model, or persistent browser document database was introduced.

- `ui/selection.js`: session-only primary/sibling selection, validation against the tree, locked ancestor checks.
- `ui/operations.js`: atomic sibling ordering, independent z-order, reparenting, insertion defaults and logical freeform gesture commits.
- `ui/gestures.js`: transient DOM gesture feedback; commit once on pointer release; cancel on Escape/pointer cancellation. Move/resize use inverse canvas scale; rotated blocks/ancestors use numeric placement controls rather than unsupported transformed gesture math.
- `ui/inspector.js`: common, parent placement, container extent/layout/appearance and module property declarations. Multi-selection structural actions affect the sibling set; numeric/property changes apply to the primary selection.
- `ui/session.js`: mode, active editor, selection, command construction, transactions/history and targeted reconciliation.
- `ui/app.js`: actual shell, command palette, contextual toolbar, source dialog and sample switching. Independent panel visibility and view/mode state are runtime only; presets are Stage 04.

## Interaction

Composition mode selects blocks directly or through the hierarchy. Shift-click adds/removes siblings only; a non-sibling starts a new selection. The hierarchy can reach covered blocks and reveal the appropriate fixed page. Add container or any registered user-facing content type; duplicate/delete/reorder/reparent via commands and inspector. Bring to front/send to back changes draw order without changing hierarchy. The inspector supports per-axis child sizing, grid spans, freeform position/rotation, layout conversion, container extent and basic appearance. An invalid transaction leaves the previous snapshot in place.

Content mode activates one selected unlocked atomic block. Click another block to commit the active draft and switch without leaving the mode. Invalid native SVG prevents switching until corrected or cancelled. Apply/Cancel also available. Image imports read local bytes asynchronously; closing/cancelling the editor prevents a late read from altering another block. Text and valid SVG drafts update the live rendered document through the registered module's existing update hook, not via source scraping or per-keystroke history. The text tools also provide a small rendered preview and basic Markdown formatting. Cancel restores authoritative rendering. The active editor owns its native inputs; other modules stay mounted.

## Module extension contract

Content registration optionally defines `createEditor(host, context, services)`. Return an object with `commit()`, optional `dirty()`, `focus()`, `dispose()` and contextual `commands` (ID, label, run). The host is the module tools region. Context is the scoped block context from Stage 01. Services provide `commit(label, edit)`, `previewData(data)` (derived visual draft), `changed()`, `error(message)` and `active()` (async completion guard). Module-native validation and resource services still go through the engine. Optional `validateSource({data,properties,doc})` checks newly edited native source before the source transaction can commit. SVG uses its existing safe parser; known unsafe constructs remain inert in derived rendering.

The registered three production modules each contribute their own editor:

- Text: editable Markdown, formatting commands (bold, italic, heading, list, link), live rendered draft, commit/cancel.
- Image: original-byte local import/replacement, alt/caption, fit properties through generic inspector.
- SVG: native XML source, local SVG import, parser diagnostics and safe derived preview.

A registration-only browser test demonstrates generic selection, properties and editing for an additional test module without changes to the core or production content registry. Serialization/export evidence remains Stage 05.

## History, source and preview

One engine transaction stack covers all authored operations, including freeform move/resize, content, source, property and resource edits. Temporary input, camera, mode, selection and panel state are not history items. Fixtures now mark the initial snapshot saved and reset construction history. Undo never removes the original fixture merely because it was generated through transactions. Ctrl+Z/Shift+Ctrl+Z and Ctrl+Y operate globally outside native text inputs; ordinary native text input shortcuts remain native. Ctrl+K opens the searchable command palette. Ctrl+D duplicates and Delete removes when focus is outside inputs. Ctrl+S reports that persistence is not implemented.

Document JSON source includes resource metadata but no binary bytes. Block source exposes native payload. Validate changes before committing, including SVG XML syntax for changed known SVG source; unknown content remains opaque. Preview hides authoring panels/selection and disables editing commands, with an exit control. It retains the same visual document. The standalone offline HTML file adapter is still Stage 05.

## Scope and limitations

The module tools region is a side-panel editor, not a full WYSIWYG or in-place rich text editor. Main content stays rendered, with transient draft rendering while typing. Freeform direct resize uses a bottom-right handle; rotated cases, grid editing, hierarchy reorder/reparent and extent conversion use explicit controls. Reparenting uses the established default target-placement policy; it does not preserve world coordinates automatically. Fixed container resizing updates outer sizing and inner extent. Panel visibility is session-only. The layout, Markdown and SVG restrictions from Stage 02 still apply. Mobile/touch/pen hardware interaction has not been manually validated.

The left document region provides generated disposable samples and blank document creation; folder/file access and save are explicitly deferred. Switching away from modified content prompts before discard. There is no autosave, file format adapter, PWA offline verification or final demo file library yet.

## Tests

The dedicated path-filtered Penbook CI workflow runs the existing native Node suite, the Stage 02 real Chrome spatial tests, a public entry-point smoke test and the Stage 03 iframe authoring harness (actual DOM, command dispatcher, synthetic pointer/input events and browser File API). Run locally via `npm test` and `npm run serve:tests`, then open `tests/browser.html?test` and `tests/authoring.html`.

The first authoring checkpoint at commit `3b7e620ba76ddf4f65dd781d9f9a6320dd81ff23` passed 40 native Node tests, 10 spatial Chrome checks and nine authoring checks ([CI run](https://github.com/teodor-andonov/261114_testlab/actions/runs/46144828388)). Subsequent checks extend draft/cancel, native SVG source and image replacement coverage; consult the latest exact-commit CI run for final results. These tests are headless browser interaction assertions, not manual visual review or physical device tests.

## Acceptance checkpoint

F02 generic selection/inspector/editor dispatch, F04 covered-block selection/stacking, F06 generic UI structure operations, F08 persistent modes/one editor, F09 unified history and F10 mounted unaffected content are demonstrated by the authoring harness. F18 source validation/markup safety has further evidence. Complete F01–F20 acceptance, file adapters, offline presentation, native picker/folder permission checks, presets and performance evaluation remain later-stage work. 
