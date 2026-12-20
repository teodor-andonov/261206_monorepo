# UI Architecture Lab — comparison findings

## Evidence and scope

All nine independently runnable implementations use the same shared model, neutral reference design and representative workflows. No production CAD kernel, persistence or backend. The lab's functional browser suite passed at commit f14cd05; source/runtime measurement and iteration suites passed at 5893cec and 18528d9. [Browser evidence](https://github.com/teodor-andonov/261114_testlab/actions/runs/49181063837), [iteration evidence](https://github.com/teodor-andonov/261114_testlab/actions/runs/49181742224). Raw screenshots, per-run resource/timing records and exact reversible patch operations are available in those Actions artifacts. The browser comparison is not a complete accessibility audit and not a production workload.

## What the evidence establishes

- Authored JavaScript and styles use a framework-neutral model. Native and Web Components use no third-party runtime; React is declarative state-to-view rendering, not a widget library. Basecoat and Franken UI load their compiled bundles; shadcn-html uses copied source. UI SDK's web package loads component behavior modules on demand. I and J are actual pinned shadcn registry families, using Base UI + cmdk + resizable panels or UI SDK React/core.
- Decoded resources in the edited IDE fixture were about 31 KiB (A), 40 KiB (C), 437 KiB (D), 102 KiB (E), 458 KiB (F), 323 KiB (G), 212 KiB (H), 591 KiB (I), and 614 KiB (J). These are measured whole-page resources, not package installation sizes. Button-only G loads about 32 KiB, reflecting lazy behavior modules. This lab's authored byte counts are not universal framework overhead; some files are compact, some formatted.
- Median click-to-observed-frame latency was about 16.5–16.6 ms for every stack. The test measures a frame cadence, not CPU work or real input-to-photon latency, and cannot support a speed ranking. Readiness includes CDP polling/settling. Agent elapsed time and token usage were not instrumented.
- Eight independent patch experiments cover appearance, new control, property, panel synchronisation, shortcut, selection rule, reused command and layout. All 72 actual source patches were applied and syntax-checked, and the combined changed builds passed browser checks. Counts represent touched files and replacement bytes, not developer productivity or effort hours. Shared model and styles explain why schema and global behavior changes have similar costs in every variant.

## Deviations from the reference

These are **not verified as exact equivalence**:
- A/C are pixel identical in three tested fixtures. H/I/J React IDE edits preserve field focus and number-input affordances where native A reconstructs the node; this contributes to screenshot differences. Remaining tree row/marker and styling differences in D/E/F/G/I/J are measured and documented in the comparison table. Same model/geometry/layout, not exact pixel equality.
- Search examples A/C/H use inline filtered lists; D/G/I/J use actual input-triggered popups; E/F use actual button-triggered search popups. E/F standalone command examples open the upstream command dialog rather than the inline reference list. Popup versus inline and trigger activation are not the same interaction/presentation sequence. Do not use these cases to claim apples-to-apples visual parity; upstream component structure constrains this design. In the IDE all command palettes open via a toolbar command and invoke equivalent domain actions.
- Native tree/reorder fallback remains in D and I, native resize in E and F, native reorder in G/J. SDK multiple-mode plain click toggles by default; G/J explicitly adapt plain-click replacement and retain modifier/range behavior. The independent model and history are not framework internals.
- Different upstream focus, popup positioning and keyboard defaults remain possible outside the tested sequences; equivalent representative functionality is verified, exhaustive accessibility/interaction parity is not. No runtime CDN, no authored TypeScript or Tailwind course.

## Implications

For Testlab's small independent experiments, A/C remain sensible defaults; the observed data does not justify mandatory React. For Archbook and Notebook Union, keep file/model operations independent of rendering. Evaluate G for reusable interaction primitives, especially tree and resizing, with attention to its beta API and selection semantics. React H is a meaningful alternative when several views are tightly coupled, but still needs widget behavior. I/J offer more upstream components at substantially higher loaded code size; choose them for needed interactions, not the look of a button. For a shared design system, start with explicit CSS tokens, reusable component contracts and agent-facing examples. The framework decision should follow real iteration needs, not a universal score.

## Reproduce

Run npm install, npm test and npm run build from this folder. Serve build/ with a static HTTP server. GitHub's lab workflow runs nine component/IDE suites, matched screenshots, browser resource measurements, independent source-count metrics and a combined iteration test in a disposable copied build. The app displays source and observations, and links to evidence; the original code remains unchanged by experiments. See tests/iteration-experiments.mjs for all 72 reversible transformations. The Metrics table identifies shared code and copied source separately. No claim of final release or publication is made here.
