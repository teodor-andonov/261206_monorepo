# Roadmap

Use `[ ]` planned, `[~]` active, `[x]` verified complete, `[!]` blocked. Candidate ideas have no agreed delivery commitment. Updated 29 October 2026.

## Next-version planning

- [x] Implement and publish unified contextual properties and five editable slots at the user's request. Local merge `abb03af`, runtime release `5b472b9`; 98 tests/build pass. [Handoff](sessions/261029-2313_unified-properties-and-slots.md). Supersedes the earlier three-slot candidate.
- [ ] Browser/visual qualification of the new UI, only when explicitly requested. No browser review is implied by publication.

- [x] Merge the current Everyday Design cycle into `main-local` at the user's request (`57e1352`); automated checks pass. Existing acceptance items below remain open.
- [x] User approved [Pen and Flow](pen-and-flow.md) implementation and subsequently requested wrapping up and publishing the finished updates.
- [x] Native pen construction/resume/history and freehand sample/preset improvements implemented; tests and focused browser checks pass.
- [~] Layout/output/performance qualification: exercised three-frame text/crop/frame workflows, inspected actual SVG/PNG/PDF output, fixed PDF HSL/image-size/crop failures, and recorded foreground medium-fixture timings. Wider platform/hardware/installed-PWA checks remain open. [Handoff](sessions/261029-2209_pen-and-flow-release.md).

## Consolidation before release planning

- [x] Read the main GP5 discussion, later SVG-authoring discussion, current conversation, repository documents, and relevant implementation. [Source inventory](sessions/261028-2156_source-inventory.md).
- [x] Establish durable status, decisions, knowledge, session records, and provenance-linked historical visuals.
- [x] Separate current choices from superseded proposals and report clashes. [Decisions](decisions.md).
- [x] Preserve the local source / public runtime-only publishing policy.

## Existing baseline, not a completed release

The first-build sequence has prototype implementations and historical checks; it is not a V01 release checklist. Current implementation, disabled features, and coverage limits are recorded in [knowledge](knowledge.md). Historical results remain in [VERIFICATION.md](../VERIFICATION.md).

The PWA was published on 28 October. Its runtime files were checked live and the user reported it working well. Full installed-client acceptance remains open. [Publishing record](sessions/261028-2156_publishing-history.md).

## Next: define V01 together

- [x] Record the user's update direction: all three workflows, a major usability/correctness/performance cycle, desktop mouse/keyboard. [Direction record](sessions/261028-2220_update-direction.md).
- [x] User approved the [Everyday Design plan](next-update.md) and implementation start, including contextual path editing.
- [~] M0: four deterministic representative fixtures and regression findings recorded; actual browser workload/performance baseline pending.
- [~] M1: lifecycle guards, visible state, recovery including text drafts, and regression tests implemented; native/browser acceptance pending.
- [~] M2: cached snap indexing, rAF gesture scheduling, nudge grouping, thin-line hit tolerance and endpoint interaction implemented; performance traces/visual checks pending.
- [~] M3: typography/native wrapping, alignment/distribution, frame presets/orientation implemented; layout/image/desktop acceptance pending.
- [~] M4: contextual native paths, gradients, stroke controls, sample simplification and defs-aware clipboard implemented; visual SVG/drawing acceptance pending.
- [~] M5: export preflights, PNG scaling, board bounds/padding and generated PWA checks implemented; real downloads/PDF inspection/installed PWA acceptance pending.
- [~] M6: browser access restored 29 October; initial desktop/compact review and native drawing/path undo checks have fresh screenshots. Fixed compact inspector overlap. Full integrated workflows, native files/exports, and performance acceptance remain open. [Current review](sessions/261029-1505_codex-browser-review.md), [full test list](sessions/261028-2259_everyday-design-build.md).

- [ ] Turn the agreed three-workflow direction into concrete V01 acceptance scenarios for designers/architects.
- [ ] Define must-have capabilities, deliberate omissions, and a realistic SVG compatibility target.
- [ ] Decide which existing acceptance gaps must close before V01.
- [ ] Agree development milestones, their exit criteria, and representative documents.
- [ ] Define browser/device coverage, performance targets, save/recovery behavior, and export quality requirements.
- [ ] Agree naming/versioning and final release acceptance. No V01 release date is set.

## Candidate pool for that discussion

These were raised in the brief, older plans, or agent recommendations; inclusion and ordering remain open:

- Reliability and real-document acceptance: save/reopen, external changes, image resources, undo/cancel, PNG/PDF output, installed PWA lifecycle.
- Interaction quality and representative large-document performance.
- Contextual node/Bézier editing is now included in the approved Everyday Design update; the previous hide decision is superseded by D11. Full direct pen-curve authoring remains distinct from refinement through node mode.
- Basic gradient controls are included locally; advanced gradients, clipping/mask, and symbol/instance visual editors remain future candidates.
- Basic typography and native wrapping are included locally; advanced typography and custom PDF font embedding remain future candidates.
- Boolean operations and optional agent render/export commands.
- Persistent smart connectors, architectural constraints, CAD exchange, and advanced animation require separate scope/compatibility decisions; they are not implied V01 requirements.

Do not turn this candidate list or an old GP4 release plan into an agreed GP5 roadmap. Preserve the native SVG contract when evaluating proposals.

## 30 October — TA PWA identity and update integration

- [x] Apply the canonical pen-tool icon across app, favicon and separate regular/maskable launchers.
- [x] Fix main-head manifest injection in the Vite post-build step so iframe HTML strings cannot capture it.
- [x] Integrate the local update client and actual editor state guard, preserving portable HTML independence.
- [x] Hash every updater/icon/manifest/worker input and update the runtime-only release allowlist.
- [x] Pass 98 tests, TypeScript/build and generated PWA isolation/packaging checks.
- [x] Publish the explicitly requested runtime snapshot and record live file verification (e5a7c0fcb803, Action 40978410630).
