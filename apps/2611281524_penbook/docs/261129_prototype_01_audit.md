# Penbook Prototype 01 audit

29 November 2026

Prototype 01 demonstrates the core editing and file workflows in the [acceptance brief](PENBOOK_PROTOTYPE_01.md#11-acceptance-and-verification). Several shell requirements are incomplete. The current shell also makes working features hard to discover and loses focus in a common keyboard workflow.

## Acceptance evidence

Reran the production build, all seven model tests, and the five existing browser scripts on Windows with Chrome 158.0.8127.38. The four development checks ran against Vite. The offline check ran against the production preview. All completed successfully. The [original review](261129_prototype_01_review.md#reproduce-the-automated-checks) explains how to run them.

| Brief items | What the checks showed | What remains to verify |
| --- | --- | --- |
| F01–F02 · Model and modules | The model rejects invalid structures and preserves unknown content. A test module can be registered, inserted, edited, previewed and exported through the normal app. | The brief also calls for a distinct optional module tools panel. The current shell supplies a contextual toolbar. |
| F03–F07 · Layout, structure and views | Nested layouts, covered block selection, stacking, stable IDs, layout conversion, reparenting, drag, resize, zoom and independent view changes are exercised. | Explicit extent changes, the full sizing and clipping matrix, and physical pointer, pen and touch behaviour still need hands-on checks. |
| F08–F11 · Editing, history and presets | Direct formatting, mode changes, image replacement, shared undo and redo, mounted identity for unaffected blocks, app and document preset saves, and new pages after reopening are exercised. | Preset fields cover defaults for new containers. Insertion of content blocks uses module defaults without a corresponding preset override. |
| F12–F16 and F18 · Formats, presentation and invalid input | The suite exercises JSON and HTML round trips, shared image bytes, source-only edits, regenerated presentation, missing resources, and validation. Saved HTML opens offline from a local file. The production app reloads offline. | Launching an installed app offline still needs a desktop check. |
| F17 and F19 · Files and demos | Chromium sandbox handles exercise local read and write paths, folder workflows, cancellation, denied permission and a failed write. All five demos open, accept an edit, download and reopen. | Native Windows dialogs, real folder grants and native save behaviour still need a desktop check. |
| F20 · Performance | One timing run measured about 24 ms to render and lay out the 803-byte note and 41 ms for the 240-block, 69,768-byte fixture. A moodboard move took about 3 ms, and conversion to grid about 4 ms. | These are single observations. They exclude native picker and disk writes, and the stress run excludes mounting every text editor for live editing. |

## Remaining shell requirements

- The [command palette](../src/workspace-controls.js#L90) searches a hardcoded list of visible buttons. The brief calls for shared command IDs and actions that the palette and toolbars can both use.
- The [shell](../index.html#L29) exposes module controls in the toolbar. The brief also calls for a distinct optional panel for module tools.
- The [keyboard handler](../src/main.js#L610) covers undo, redo, save and command search. Useful selection and navigation shortcuts still need work.
- The [status bar](../src/main.js#L52) shows mode, view, file state and version. Zoom is in the camera controls. The build commit is absent where the brief calls for it if supported.

## Findings for the redesign

- At startup an empty note looks like blank paper. The first two rows already show document actions, Edit/Source/Preview, Composition/Content, a separate View control, and formatting choices. The empty page gives little cue about where to type. [Shell markup](../index.html#L14)
- On the moodboard, the hierarchy and properties share a single sidebar. Add block comes after the inspector fields. Moving into a container takes a dropdown and a separate action. Put common actions where the selection or insertion point already is. [Composition panel](../src/composition-panel.js#L134)
- In Chrome, focusing the moodboard's **Material notes** hierarchy item and pressing Enter selected it and moved focus to the page body. The hierarchy rebuilds its buttons on selection. Changing Edit/Source/Preview also resets the document scroll to the top. Keep focus and position through ordinary changes. [Hierarchy rendering](../src/composition-panel.js#L12) [View switching](../src/main.js#L600)
- The app uses hard-coded warm neutrals and green accents and has no dark theme. App styling and shared paper styling are separate entry points. That gives the next cycle a place to reverse the app's greys while treating the editing paper and authored content as explicit design choices. [App styling](../src/app.css#L4) [Shared paper styling](../src/formats.js#L3)
