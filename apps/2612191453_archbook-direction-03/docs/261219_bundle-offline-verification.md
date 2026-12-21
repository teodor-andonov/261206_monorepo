# Experimental bundle and offline verification

The baseline was `f9d21d6`. A production build with hidden source maps attributed about 421 kB of generated startup JavaScript to Three.js and 207 kB to React DOM. CodeMirror and Lezer accounted for much of the rest alongside Base UI, PDF generation and application code. The four WASM assets total 50.10 MB. The TypeScript diagnostics worker, including the compiler and bundled declarations, is 8.04 MB and starts when a TypeScript source opens.

The browser now loads CodeMirror when a source opens (509 kB) and PDF generation on the first PDF export (420 kB). Three.js stays with the workspace because browsing evaluated geometry is a core project-opening workflow and View and Canvas rendering share its host code. The three unused direct declarations for CodeMirror language, view and Lezer highlighting were removed. Those packages are still used transitively by the editor.

| Local Chromium 159, five runs per build | Baseline | With deferred editor and PDF |
| --- | ---: | ---: |
| Startup JavaScript requested, decoded | 2,038 kB | 1,109 kB |
| Startup JavaScript, gzip estimate | 656 kB | 312 kB |
| Cold startup median (range) | 253 ms (235–329) | 171 ms (168–193) |
| Full provisioning median (range) | 1,245 ms (1,142–1,426) | 1,170 ms (1,108–1,344) |
| Offline reload median (range) | 157 ms (140–179) | 105 ms (97–129) |
| Entire build on disk | 62.36 MB | 62.36 MB |

Measurements used Vite preview on Windows loopback and fresh headless Chromium contexts, alternating the build order. Cold startup and offline reload end when **New project** is visible. Full provisioning ends when the first page gains a service worker controller. The gzip column estimates payload size separately from preview timings. The provisioning ranges overlap, and the full offline cache still includes both deferred modules, workers, CAD WASM, declarations and the sample.

Run `npm run build`, start `npm run preview`, then run `npm run verify:browser -- --offline`. The verifier waits for provisioning, disconnects the browser and reloads through the service worker before opening any project. It creates a blank project and checks TypeScript diagnostics against the public authoring contract. It copies and evaluates the precise curved facade, reads back STEP and 3DM geometry, checks PDF dimensions and PNG format, and exercises file requests and draft conflicts. Private CI runs this workflow against preview.
