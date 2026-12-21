# TA Website / Content Studio

A lightweight, local website builder: one JSON document, real media files, a desktop Studio and portable static output. No npm installation or third-party runtime dependencies are required; use Node 20+.

V2 is published on [GitHub Pages](https://teodor-andonov.github.io/ta-website-builder-261012/). V3 is accepted and merged into local `main`; the new local working branch is `feature/v4` (scope not yet agreed); see the [living roadmap](docs/IMPLEMENTATION_PLAN.md).

## Run locally

| Command | Purpose |
| --- | --- |
| `npm run dev` | Edit at http://127.0.0.1:5173/ |
| `npm run check` | Fast read-only data/route/reference checks |
| `npm run check -- --json` | Machine-readable diagnostics for agents |
| `npm run build` | Generate `dist/` from published content |
| `npm run preview` | Build and serve the public site at http://127.0.0.1:4173/ |
| `npm run package:site` | Build the optional public-only `release/website.zip` |
| `npm test` | Node regression checks |
| `npm run test:browser` | Local Chromium DOM, scrolling and Studio journeys |
| `npm run release:check` | Complete local release/restore/package acceptance |
| `npm run release:visual` | Desktop website screenshots for human review |
| `npm run backup:create` | Verified JSON + all-media snapshot |

Studio Overview also offers local project checks and an explicitly rebuilt public preview. It shows whether that preview is current or stale. Previewing and saving never deploy the website.

## Authoring

- **Boxes** own grids, spacing and child placement. **Items** own text, images, links and formatted content. Select on the canvas or tree; edit in the Properties sidebar.
- A Page or collection record owns its properties and a unique composition. Its connected Template wraps that composition; referenced Components and Styles remain shared.
- Bound Items such as `{{title}}` show this page's value in the sidebar. Shared binding expressions belong in template editing.
- Publication visibility is **Draft / Published**, independent of project progress. Published content is eligible for the next release. New objects and copies start Draft.
- Images are local files. Use the image picker to choose/upload supported raster images and the Image library for alt text, replacement and usage information. Uploaded replacements retain asset IDs; old source files remain available for backup.
- Undo covers accepted JSON edits across layout, properties, styles and settings. Uploaded files are not deleted by undo. Invalid field drafts stay editable and never replace accepted data.
- Agent/file changes produce a reload notice when Studio regains focus. Reload explicitly; conflicting changes never silently overwrite either side.

The public design stays grayscale, proportional and fixed across widths. Neutral Boxes may explicitly use zero padding, transparent background and no outline, sparingly. Technical wrappers are internal. Text clipping produces Studio warnings; typography and geometry are never automatically adjusted.

## Files and releases

`content/site.json` + `assets/` are editable sources. `src/` and `studio/` are the engine/editor. `dist/`, `release/` and `backups/` are generated/ignored. Public builds include registered media reachable from published output, not the entire source media folder. Snapshots retain all media.

Daily development stays in local Git. Push a major branch at an approved release checkpoint; merging to remote `main` publishes through the existing Pages workflow. V3 local merge is approved; pushing to GitHub and publication are deferred until requested. Unpushed commits and ignored files need independent backup.

The site-wide indexing switch is independent of publication visibility and remains Off for the placeholder website. `TA_PUBLIC_ORIGIN` is optional for custom-domain canonical metadata; indexing plus a custom origin enables the sitemap. Neither Draft/Published nor noindex provides access control for files you distribute separately.

Use a local server to preview `dist/`; root-relative links do not support double-clicking HTML. Optional Google Fonts requests fall back to system monospace offline.

Read [Architecture](docs/ARCHITECTURE.md), [Authoring reference](docs/AUTHORING_REFERENCE.md), [V3 audit](docs/V3_AUDIT.md), and [development history](docs/logs/README.md).
