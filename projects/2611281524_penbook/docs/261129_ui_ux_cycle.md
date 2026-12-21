# Penbook UI and UX cycle

Make the whole Penbook editor feel like one tool, from opening a file to working on the document and saving it. Give actions visible results, keep the document in view, and make it easy to recover your place. Use boards and sheets to test the hardest interactions early, and design notes, notebooks, mixed layouts, and the surrounding tools as part of the same cycle.

## In scope

- Redesign the whole desktop app, including startup, file and folder workflows, the editing surface, navigation, side panels, tools, presets, Source, Preview, status and feedback.
- Use clean greyscale with one accent colour and a dark app theme. The document follows its own settings in either theme.
- Deliver the finished app in the new public GitHub repository `teodor-andonov/261129_penbook`, push the completed work, and verify a live deployment.

The [Prototype 01 audit](261129_prototype_01_audit.md) records the baseline and the [acceptance brief](PENBOOK_PROTOTYPE_01.md#11-acceptance-and-verification) defines the existing workflows to preserve.

## Editing modes

Keep persistent Content and Composition modes on boards and sheets. In Content, click directly into successive text blocks to type and show the selected block's content tools. In Composition, click to select a block, move and resize freeform blocks, and use grid controls on sheets. Keep the current mode easy to see and switch.

When switching modes, the proposed behaviour is to keep the current block, page and zoom in view. Treat editing focus and block selection as separate so the app can return to the same block without losing the user's place.

## Appearance

Use greyscale with one accent colour. Light and dark themes change the app controls, panels and the area around the document. The document follows its own appearance settings while editing, in Preview, and in saved HTML. A sheet with white paper stays white in a dark app, and a sheet with dark paper stays dark in a light app.

| Surface | Light app | Dark app | Preview and saved HTML |
| --- | --- | --- | --- |
| App controls and surrounding workspace | Light greys | Dark greys | Preview uses the app theme around the document |
| Paper, text, colours, photos and SVGs | Document settings and defaults | Document settings and defaults | Document settings and defaults |

## Workspace layout

Place **Blocks** on the left and **Properties** on the right, with the document between them. Let the user collapse either panel independently. The block tree still provides access to nested or covered blocks, and Properties shows the selected block's relevant fields. Selecting a block from the tree or document updates both panels.

```text
[ Blocks ] [                    Document                    ] [ Properties ]
```

## How the whole app should work

| Workflow | Proposed experience |
| --- | --- |
| Start and switch files | A new document makes the first action obvious. New, Open, demos and the local workspace are easy to find. The user can tell what is open, where it came from, and whether changes are saved. |
| Write and edit content | Click into text in Content mode and continue directly across blocks. Formatting follows the text selection. Image replacement and SVG tools appear when those blocks are active. |
| Arrange and nest blocks | Add, select, move, resize, duplicate and reorder with visible feedback. Reach covered and nested blocks through Blocks. Use Properties for exact placement and sizing. Distinguish reading order from stacking where they differ. |
| Navigate | Provide clear pan, zoom and fit controls for boards, scroll for notes, and page navigation for notebooks. Preserve the view and selection as far as the next action allows. |
| Use commands and presets | Keep related tools in familiar places across document types. Make the same available actions discoverable through labelled controls and command search. Make it clear when a preset is temporary, saved with the document, or saved in the app. |
| Inspect and share | Source and Preview are easy to enter and leave. Source errors keep the last valid document available, and returning to Edit restores the working context. Preview and saved output show the document appearance. |
| Save and recover | Save, Save As, and import and download fallback make their result clear. Show unsaved changes, useful error messages, and a way forward after a denied permission or failed write. Undo and redo span text and layout. |

## Proposed work

1. **Design the shared workspace.** Establish one visual system and layout for the shell, editor, side panels, toolbars, menus, dialogs, empty states and feedback. Walk through the full journey from opening a document to saving it across the existing demos.
2. **Build the workflows on that layout.** Put file actions in one predictable place, Content and Composition together, and view controls where they are easy to reach. Use shared actions for shortcuts, the toolbar and command search. Fix selection and keyboard focus when the tree or inspector updates. Keep page and zoom context across modes where possible.
3. **Test and refine across the whole app.** Walk through all five demos using mouse and keyboard on typical laptop and desktop widths. Check the most common and most complex tasks in each, including file and folder handling, Source and Preview, undo and redo, narrow viewports, and both themes. Check empty states, save errors, and offline loading. Rerun the existing model and browser checks and fix usability issues found in the walkthroughs.
4. **Publish the finished build.** Check what will be pushed, create the public `teodor-andonov/261129_penbook` repository, and push the completed branch. Use GitHub Pages via Actions to build the app and publish its static output. Verify the project URL in Chrome, including demo assets, saving and reopening a local copy, and an offline reload after the app has cached. Share the repository and deployed URL. [GitHub Pages publishing guidance](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

The shell owns theme, panel visibility, focus and tool placement. Reuse the existing document renderer, layout rules, history and file adapters. Penbook remains a local file editor when served from the web.

## Acceptance

A first usability pass succeeds when someone can open a demo, make a meaningful edit and save or export it without written instructions. On a board they can add and position a photo, then edit the nearby caption. On a sheet they can find the covered image and adjust its grid span. In a note and notebook they can type, format, navigate and return to their place. In a mixed layout they can reach a nested block and move or edit it without losing context.

The release is complete when the repository and live URL are available, the deployed app has passed the hosted checks, and the model and browser checks are recorded with any remaining limits.

## Verification

The production build and all seven model tests passed. On Windows Chrome 158.0.8127.38, the six browser scripts passed, including the five demo edit/download/reopen workflows, layout gestures, theme changes, keyboard selection and focus, and offline authoring. The browser checks used Chromium sandbox handles for file and folder writes. Native Windows dialogs, installed offline launch, and physical pen and touch remain unverified.
