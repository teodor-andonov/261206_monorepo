# Current state

Updated: 30 October 2026, Europe/London.

**Current PWA cycle:** Reconciled the icon/update rollout into this authoritative source checkout. TaGraphicpad uses canonical pen-tool artwork inside the app, inline favicon and regular/maskable launchers. The hosted build injects manifest metadata into the main head and loads the local guarded update client; portable HTML remains self-contained. Automated checks: 98 tests, TypeScript/build and generated PWA checks pass. Browser use was not requested for this local-source integration and was not performed. Published runtime-only e5a7c0fcb803 from tested local source f320532; Pages Action 40978410630 succeeded. Verified the live main-head manifest, exact name/ID, updater bytes and every icon URL/dimension by HTTP; prior records below remain historical.

**Product:** Graphic Pad 05, a working general SVG editor prototype for designers, architects, and agent/human document editing. Package version is `0.1.0`; GP5 is the project generation, not a release number. V01 scope and release criteria are not agreed.

**Current work:** At the user's explicit “publish” request, unified contextual properties and editable slots were merged into `main-local` as `abb03af`, and runtime-only `main` revision `5b472b9` was pushed. Source and history remain local. [UI handoff and publishing record](sessions/261029-2313_unified-properties-and-slots.md).

**Baseline:** Core editing, image crop workflows, frames, export, themes, portable HTML, and hosted PWA are implemented. Some features have historical browser evidence; important acceptance gaps remain. See [knowledge](knowledge.md).

**Latest verification:** Unified-properties `npm run check`: 98 tests across 18 files, TypeScript/build and generated-build checks pass. `prepare:release` repeated all 98 passing tests and the build from clean main-local. Six allowed publishing paths inspected; portable HTML remains local. Browser/visual interaction review was not requested and was not performed. Previous Pen and Flow browser/performance/export evidence remains historical, not validation of the new UI.

**User feedback:** The user reported the published app was working well. That does not close every installation, offline, file-save, or compatibility acceptance item.

**Branches:** `main-local` is source of truth; `dev/<feature>` holds development cycles. `main` is an independent runtime-only release history. Public distribution: https://github.com/teodor-andonov/261028_gaphic-pad. Live app: https://teodor-andonov.github.io/261028_gaphic-pad/.

**Open verification:** Native OS save/polling and file conflicts end to end; PNG download completion; physical stylus; native image dragging; rotated/nested transforms; external-editor round trips; installed PWA updates/offline use in a real browser. Browser access was disabled during publishing, so no new browser acceptance was claimed.

**Next action:** User feedback on the published UI update; browser review only on explicit request. Publishing verification is recorded in the handoff. Native-client/hardware qualification gaps still apply. Working source is on main-local.

References: [roadmap](roadmap.md), [decisions and clashes](decisions.md), [consolidation handoff](sessions/261028-2156_consolidation.md).
