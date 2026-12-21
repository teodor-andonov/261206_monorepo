# Agent workflow for SVG documents

Use this workflow when the user asks to create or edit an SVG file, add artwork, or add a frame/page to an existing document. GP5 application development is a separate workflow covered by AGENTS.md.

## Inspect and edit the actual file

1. Read the requested SVG and identify its root viewport, existing page regions, artwork positions, IDs, definitions, styles, namespaces, and linked or embedded resources. Summarize large images and long paths rather than printing their entire data into tool output.
2. Edit the file directly with normal file tools. Keep the SVG XML as the authoritative document. Prefer a focused insertion or replacement that leaves unrelated source untouched; avoid parsing and reserializing the entire document when a small edit is sufficient.
3. Use ordinary SVG elements for artwork: paths, shapes, text/tspans, groups, gradients, markers, clips, and native image viewports. Keep text editable where practical. Do not replace artwork with a screenshot, private scene model, or custom renderer.
4. Preserve existing IDs and references, namespaces, definitions, styles, images, effects, animation, and active source content outside the requested edit. Use unique IDs for new elements. Explain and obtain a user decision before introducing nonnative geometry or meaningful rendering semantics, as required by AGENTS.md.
5. For an existing file, keep a recoverable original when appropriate. Do not overwrite an existing backup. Check for concurrent file changes before writing over a file that was read earlier.

Routine artwork changes authorized by the user's request do not need another confirmation. Make reasonable design choices and complete the result.

## Frames and pages

Pages are standard named SVG view elements. Root-level view elements appear in document order, which defines GP5 page order:

```xml
<view id="page-example" viewBox="1600 80 1280 805">
  <title>05 — Example page</title>
</view>
```

The view defines an independent region, not an artwork container or a visible rectangle. Add the page artwork separately at the matching document coordinates. A background rectangle is artwork, so add one only when the design needs it.

Place a new page in free space after checking existing artwork and page bounds. Preserve the root width, height, and viewBox unless the request needs them changed. A new page may sit outside the root viewport; target its named view when previewing it. Moving a view must not move artwork.

## Validate visually with the simplest renderer

1. Check that the saved file parses as SVG XML, retains the SVG namespace, has unique IDs, and has valid references for newly added artwork. For focused insertions, compare against the original to confirm unrelated content was preserved.
2. Open the SVG directly in a browser, preferably the built-in Codex browser. Use a local file URL if supported. If local file access is unavailable, use a minimal localhost file server or a disposable preview copy. There is no need to start GP5 or its development server just to render artwork.
3. For a named page, use the SVG view fragment, for example `test-01.svg#page-example`. If that renderer does not support named views, make a disposable preview copy whose root viewBox matches the page. Do not change the authoritative document just to obtain a preview.
4. Fit the whole edited page into view and inspect text wrapping and clipping, spacing, overlaps, arrows, geometry, paints, fonts, images, and page edges. Zoom in where details matter. Fix visible problems and inspect again.
5. Preserve active content in the source, but prevent its execution during preview. Use a script-disabled rendering context or a disposable static preview with scripts/event handlers removed. Do not silently strip active content from the editable file.
6. Keep temporary preview files and servers minimal, avoid collisions with existing files, and clean up resources created solely for verification. Disclose missing fonts, unavailable external resources, or renderer limits that affect the result.

Visual verification checks the rendered artwork. XML validation alone does not establish that the design looks correct. Report precisely what was checked if a visual check cannot be completed.

## When to use GP5

Use GP5 when the user explicitly asks to work through its UI, when a task requires its editor behavior, or when developing/testing the application itself. Do not launch it merely because the SVG will later be opened in GP5.

For document-only edits, npm test and npm run build are unnecessary. Run those checks and exercise affected editor interactions when application code changes, as required by AGENTS.md.

## Deliver the result

Save to the requested location and provide a clickable absolute file link. Briefly describe what changed, whether the artwork remains native/editable, and how it was verified. Mention a backup when one was created. Include a useful rendered preview when available, without turning a simple file edit into an application-testing task.
