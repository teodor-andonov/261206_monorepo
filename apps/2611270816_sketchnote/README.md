# Sketchnote

A local-first, browser-only sketching and raster image annotation application.

- Open, draw on and save WebP, PNG and JPEG files. WebP uses lossless encoding in a worker.
- Pen, line, rectangle, ellipse, eraser, pressure, grids, zoom, paste with placement preview.
- Undo/redo stores changed tiles with a 64 MiB history budget (plus the current snapshot).
- Installable offline PWA; desktop Chromium supports file associations and direct file/folder access. Other browsers use import/download.
- Files are never uploaded. Settings only are stored locally. JPEG autosave is disabled.

## Development

npm install
npm test
npm run dev
npm run build
npm run preview

GitHub Pages deploys automatically from main through Actions. Install the PWA from the browser to register supported image file types; the OS/browser may request permission.

## License

MIT. Third-party dependencies retain their own licenses.

## Navigation

- Mouse wheel / trackpad scroll: zoom at cursor.
- Middle mouse or Space + left drag: pan; drag outside the image also pans.
- Touch: two-finger pinch/pan; single finger draws unless pen-only is enabled, in which case it pans.
- D: pen; L: line; R: rectangle; O: ellipse; E: eraser.
- Grid and zoom icon buttons cycle through presets. The footer shows live zoom percentage.

## Interface

Floating toolbar and file sidebar can be positioned independently at any edge (Settings). Drag the sidebar's inner edge to resize. The interface control cycles Full / Simplified / Hidden. The status bar is optional; grid and zoom modes are shown there. The zoom button cycles Fit / Fill, and manual navigation remains available. The native document title includes the filename and unsaved indicator.

Overflowing toolbar: drag along the strip or use the mouse wheel. Scrollbars are hidden. The visibility control stays at the trailing edge of the toolbar; the sidebar toggle is adjacent in full mode. The canvas inversion button changes only the displayed colours, never the underlying raster or exports. Transparent regions use the workspace background instead of a checkerboard.

The toolbar is a centered single-row or single-column strip with uniform square controls. The page is white by default for display, independently of the light/dark workspace theme. Page inversion applies to the page background, raster content, and live drawing preview only; it is not saved or exported, and transparency is preserved on disk.

## Drawing presets

The single-axis toolbar has separate colour, thickness and opacity groups. Each group exposes one-click presets followed by a precise control (colour picker, pixel thickness or percentage opacity). Settings allows editing and resetting all preset groups. Numeric fields accept decimals and optional units; apply on Enter or blur, Escape cancels. Existing active drawing settings are retained when upgrading.

Thickness and opacity now use five-step line sliders with adjacent precise inputs. The clear action is a reversible history operation, with a single pre-clear snapshot retained even if it exceeds the usual history budget. Toolbar groups: document/history/settings, drawing/image tools, colour, thickness, opacity, view/interface.

## Folder workflow

With a folder open, Create sketch writes a new image immediately and normal Save writes an untitled image into that folder without a save picker. Existing files save to their own handle; Save As always offers an explicit destination. Name collisions receive numbered suffixes. Settings controls the default transparent or solid-color raster background for new sketches. Sidebar sorting supports natural name, last modified and file size with either direction, plus a refresh button. Creation timestamps are not exposed by standard browser File objects.

## Folder views

The sidebar offers List (filename, date, size), Compact (filename only), and Gallery (small image previews) views. Density is independently adjustable to Dense, Normal or Spacious. View and density preferences persist. The gallery generates previews lazily near the visible region, with two concurrent decodes and a bounded in-memory cache (160 previews or 8 MiB). Preview blobs never touch disk; object URLs are released when cards leave the visible region. Refresh invalidates the preview cache, and saved file metadata automatically invalidates changed previews.

## File workflow refinements

List is the compact filename view; Gallery uses square cards. Page inversion also previews inverted drawing colours in the toolbar; custom colours chosen while inverted are converted back to underlying raster colours. The last directory handle can be remembered in IndexedDB (handle only, never documents), with reconnection when permission is not retained. Autosave flushes lossless edits before switching documents and blocks switching if saving fails or no writable destination exists. JPEG still requires manual saving to prevent repeated lossy encoding. Default new canvas dimensions are configurable. The installed PWA registers only .webp; PNG and JPEG remain available via in-app open/save.

Gallery layout uses measured, explicit square grid tracks in a separate scroll viewport. Images are contained without cropping or stretching; filename overlays cannot affect card dimensions.

Document switches keep the current page visible until the next decoded page is painted before the browser's next frame. Distinct file loads can overlap the required lossless autosave. Saving updates only the affected folder entry rather than rescanning the directory; thumbnails retain their old preview until a replacement is decoded.
