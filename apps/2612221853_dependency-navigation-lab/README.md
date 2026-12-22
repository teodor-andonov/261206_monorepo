# Dependency Navigation Lab

Experimental app **0050**, spec #164. The starting geometry/evaluator and authoring conventions are a snapshot of Viewport Compute Lab v0.6.0 (commit f83a52f). The original app and spec #143 remain independent.

## Try it
- **Scan**: choose a scope in Explorer (e.g. Curves and collections); use left/right or up/down arrows, first/last or the range control. One level shows geometry computed at that level; Cumulative includes earlier levels. Context temporarily ghosts other spatial results. Zoom/F is explicit; scanning does not reposition the camera.
- **Trace**: pick a panel, choose Trace, then Inputs or Consumers. Change distance to reveal more relationships. Trace selected replaces the anchor; simply inspecting a graph row does not replace it. The graph and Inspector use the same selection as the viewport. For adaptive panels the local cell and four named guide edges appear when their distance is reached.
- **Edit controls**: enter from Trace, reveal more levels, click a named control or handle and drag it. The target remains in place while its geometry reacts. Release produces a normal source argument edit; Escape cancels the drag; Undo restores the earlier source. Non-spatial values and guides are edited in the Inspector. Context displays other affected members, sampled around the selected cell at large scale.
- **Examples → 6,000 panels**: a 100 × 60 synthetic loft, with actual keyed panel geometry and generated guide sets. Pick any panel and use Trace/Edit. The source is ordinary project.ts; export it as a folder and run node run.ts outside the lab. This is separate from the synthetic 12-bay adaptive assembly and is not a real project.

## Implementation boundaries
- The named-definition graph covers statically explicit references and limited named representation references. Unsupported expressions are marked partial. Depth is the longest known path from independent inputs; focused distance is shortest hops from the anchor. They are separate concepts.
- Project recipes optionally declare explicit member provenance (cell ID, guide IDs and a producer/cell-source/guide-set mapping). The inspector validates that the actual member belongs to the named producer and the input definitions are connected. Local provenance is not a full dynamic JavaScript dependency engine. Other collections and downstream results are definition-level aggregates unless supported explicitly.
- The original source, model and views are authoritative. Scan/Trace/Edit presentation state is temporary; no persistent graph layout or view rewrite. Containment breadcrumbs remain distinct from computational relationships.
- Large quad collections batch by appearance and retain triangle-to-member picking; focused rendering selects local paths before generating primitives. Large child lists are filterable and capped to 80 displayed options.

## Observations (local HP, Chrome/Chromium with SwiftShader)
Representative passing automated browser run, 1440 × 900 viewport; elapsed times include browser automation overhead. Chrome software-rendering timings are not interactive GPU FPS or a production performance guarantee.

| Study | Explorer rows | Rendered primitives | Draw calls | CPU draw construction |
| --- | ---: | ---: | ---: | ---: |
| 6,000 panels, normal | 17 | 36,000 | 569 | ~92–102 ms |
| Focused trace | 17 | 48 | 18 | ~1 ms |
| Focused edit with local context | 17 | 192 | 97 | ~2 ms |

- Loading the 6,000-panel example including first render took about 1.36–1.40 s in the browser check. The independent Node evaluator took about 156 ms (no rendering).
- Mean wall time for the tested trace radius steps was ~127–132 ms (includes Playwright interaction). Scan with large ghosted context produced ~42k primitives; CPU draw construction ~121 ms; measured step ~460 ms including a 100 ms wait.
- Live preview was observed before release for both the 12-bay case (~1.17–1.30 s for the measured gestures) and 6,000-panel case (~0.30–0.48 s); these timings include scripted pointer movement, worker scheduling and render submission. Smooth 60 fps is not established. Cancellation and one-step Undo restored unchanged source.
- The target path resolves by stable member key; missing members are reported rather than reassigned. General arbitrary-source/member provenance, GPU-device responsiveness, UX preferences, persistent graph layouts and kernel changes are not solved by this experiment.
