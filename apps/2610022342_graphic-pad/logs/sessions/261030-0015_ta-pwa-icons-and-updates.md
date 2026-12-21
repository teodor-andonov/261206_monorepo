# TA PWA icon/update source integration

The owner requested consistent TA icons, the same in-app/installed symbol, clear update prompts, a shared guide, publication and missing local checkouts. Initial work used the public runtime checkout; the existing local source was identified when setting up local repositories. Integrated the changes into a dev branch from main-local so future builds retain them.

Source changes: canonical Lucide 1.61.0 pen-tool and the approved grayscale tile; separate 192/512 regular/maskable PNGs and SVGs; preserved license; inline canonical favicon and identical complete in-app identity artwork. Hosted-only updater copied from TA Guides; the editor guard checks dirty/file/gesture/text/crop/pen/dialog state. The matching worker requires every same-app window to agree before activation. Portable HTML has no updater dependency.

Fixed the original build bug at its source: replacing the first </head> could find a drawing-iframe HTML string inside bundled JavaScript. Inject into the first actual <head> instead, and verify the manifest appears before the first script. Cache hash includes all updater, worker, manifest and icon inputs. Runtime snapshots now contain 11 explicitly allowed files; local source, tests, logs, canonical editable glyph and portable output remain local.

Validation: 98 Vitest tests across 18 files; TypeScript/Vite build; generated hosted/portable distinction, true PNG dimensions, main-head manifest, correct ID/name, simulated offline navigation and foreign-cache preservation all passed. Browser/visual checking of this local-source integration was not requested and was not performed, under AGENTS.md. Earlier distribution-browser checks in the cross-app rollout are separate evidence, not local editor/device acceptance.

Reconcile independently advanced public main by retaining it as an imported publication baseline, then prepare a runtime-only child snapshot from tested main-local. No source ancestry, source branch or force push is published. The owner explicitly authorized publication. Release evidence will be appended after publishing.

## Published result

Merged source f320532 into main-local. Retained independently advanced public baseline e50598e and prepared runtime-only child e5a7c0fcb803 containing the 11 allowed files; source and portable HTML stay local. Pages Action 40978410630 succeeded. HTTP checks verified exact TaGraphicpad name/ID, manifest in the main head before bundled JavaScript, final update client and all icon URL/dimensions. No browser interaction or screenshots were performed for this local-source integration; installed-device acceptance remains open.
