# Penbook

Penbook is a local, file-first editor for notes, boards, sheets, and paged notebooks. Use desktop Chromium. To run from source, use Node.js 22.12 or newer.

[Open Penbook](https://teodor-andonov.github.io/261129_penbook/)

- Choose **New** to start with a note, board, sheet, or paged notebook. Choose **Files** to open the editable examples or browse a local folder.
- Use **Content** to write or format directly, paste or crop an image, and draw inside an SVG block. Use **Composition** to place and arrange whole blocks. Click **Source** for authored Markdown, SVG, or document JSON, and **Preview** to read the result.
- Drag to move, resize, or rotate blocks on a board. Hold Shift while moving to bypass snapping. Use **Pan** or Alt-drag to navigate. In Composition, **Blocks** and **Properties** collapse independently. Press Ctrl+K or Command+K to find commands.
- Choose **Save As** to create an editable HTML or JSON file. Saved HTML opens directly in a regular browser. Enable **Autosave writable files** in **Files** to save to authorized targets.
- Use **New from file** to make a document from an existing composition. In a paged document choose **Use current page as template** in Presets to reuse the page.

```powershell
npm ci
npm run dev
npm test
npm run build
npm run preview
```

Open the address printed by Vite. Use production preview to test app installation and offline authoring. **Ready offline** appears after the app has cached the production build.

See the [Prototype 02 review](docs/261129_prototype_02_review.md) for keyboard details, browser checks, and manual acceptance.
