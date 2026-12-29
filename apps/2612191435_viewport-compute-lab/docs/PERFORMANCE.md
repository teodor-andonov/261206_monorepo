# Projection and geometry reconciliation (#190)

Evaluation results and their source snapshots are immutable. Address/provenance indexes use weak revision keys. Source ASTs retain at most three exact source strings, dependency graphs retain one exact source per evaluation, and each evaluated view retains at most twelve projection settings (visibility/representation/colors/object addresses). Empty temporary projections bypass indexing. Never mutate a cached result; transient render marks are copied before appending or annotating.

The viewport reconciles stable occurrence classes (including shared addresses and source appearance), not current picked address or interaction color. Point, line and batched face/edge geometry survives changes in selection, role, opacity and pick eligibility. A changed vertex payload updates existing attributes when lengths match; changed topology/attribute lengths allocate a replacement and dispose old resources. Removed resources are disposed on revision change; at most 2,000 hidden geometry entries survive within a revision. First reveal or reveal after eviction may allocate. Materials and picking metadata are independent of geometry. No instancing or new kernel.

## Measured ZHA Chromium / SwiftShader

Run `node test/geometry-performance-browser.mjs http://127.0.0.1:4383/` with the development server. Metrics count viewport-owned geometry objects (not GPU-driver internals), geometry updates, worker requests and elapsed wall time, cache misses/hits, renderer reconciliation time, and live resources. Worker time is aggregate round-trip duration, including transpilation and transfer, not CPU execution time. The test also checks idle canvas pixels.

Actual 6,000 independently addressable quad outputs plus one point, with live coordinates derived from P1. Cold visible scene allocated 12,000 face/edge buffers plus reused one point. The old draw path disposed and replaced these 12,000 buffers on every selection; the new path has **zero** allocations/disposals/workers on visible selection. Normal selection reconciliation 4.4 ms; 6,000 member and alternate selection 32.8–34.1 ms, entire call 121.9 ms in the first isolated run; filter/panel toggle performs no renderer/evaluator work. Editing the shared P1 control and undo each updated all 12,000 buffers in place (179.8 / 172.1 ms reconciliation, one worker each). These are illustrative timings, not FPS or interaction latency targets; concurrent tests and hardware variation increase elapsed time.

Original isolated projection microbenchmark pre-provenance: 16–31 ms for 6,000 quads, 7–11 ms for empty overlay. Current exact same synthetic projection: 51.3 ms cold (provenance indexing now included), below timer resolution warm and empty; actual large fixture cold projection 16.6 ms in the isolated run. Cache hits do not rebuild provenance. Cold performance is not claimed to improve over a different implementation.

Actual physical handle input tested by focus-browser.mjs: 3 live evaluation requests, 96 changed buffers, zero allocations/disposals, aggregate renderer reconciliation 41.8 ms, worker round trips 1,134 ms (parallel test run). Undo restores source/geometry. This leaves geometry evaluation/transfers, scene reconciliation of large selections, and rendering cost as future measured bottlenecks. No FPS guarantee or claim that 6,000 independent meshes is an optimal final renderer.

## Boundary geometry experiment (spec #228)

Historical v0.16 numbers (before curve-only discovery removed G1 authoring) from ZHA, Node benchmark `node test/boundary-benchmark.mjs` (median 25 runs after 5 warmups; metres). Both versions consume the same four straight boundary curves. The spatial interior laws and preview mesh resolution differ, so this is not a fidelity-matched NURBS or total application comparison.

| Case | Patch evaluation 2,401 points | Coons evaluation | Patch cold build | Patch cached build | Coons rebuild |
|---|---:|---:|---:|---:|---:|
| Planar | 2.77 ms | 7.93 ms | 0.114 ms | 0.064 ms | 7.02 ms |
| Spatial | 10.51 ms | 7.59 ms | 3.93 ms | 0.082 ms | 7.36 ms |

Planar preview: two triangles vs 512 Coons quads. Spatial preview: 1,504 triangles vs 512 quads, so costs are not measured at identical preview densities. Runtime definition JSON (not authored source) is 549/417 bytes for the planar/spatial patch and 230 bytes for the Coons definition; the boundary definition includes chart and edge metadata. Spatial boundary deviation ~5e-16 m on the sampled straight-edge case. Finite-line query median 0.029 ms planar, 5.01 ms spatial; residual target 1e-5 m in the sample. No universal speed advantage proven. The regular G1 seam test compares actual finite-difference inward derivatives with <0.05° normal-angle and <1e-8 m positional targets, excluding corner singularities. A separate 99-station measurement found maximum normal-angle deviation 0.00506° for a straight shared seam and 0.00110° for a curved shared seam, with positional deviation below 1.2e-16 m.

In Chromium on ZHA, the integrated 75-value study took 2.44 s from navigation to valid project (includes startup). One actual shared-point drag + commit took 3.00 s including mouse/test waits and 3 evaluation requests (1.65 s cumulative worker wall time). This is a prototype, not yet a consistently 60 fps editing path. G1 group evaluation, tessellation, worker overhead and transfer are optimization targets if the interaction feels slow. Existing renderer metrics count buffer changes, not number of model objects.

### Quadratic boundary correction (v0.20, #237)

The six-coefficient spatial fit is cached per definition; boundary residuals are evaluated on demand, with no extra authored geometry. On the same 2,401-point four-straight-edge fixture, the updated evaluator measured 15.86 ms spatial / 1.60 ms planar; corresponding Coons evaluations were 12.05 / 8.01 ms. Cold patch rebuilds 4.96 / 0.23 ms and cached rebuilds 0.35 / 0.14 ms (concurrent ZHA tests, not isolated performance measurements). Spatial boundary error remained below 5e-16 m. Spatial preview had 352 triangles vs 512 Coons quads; no matched interior fidelity comparison. The canopy's four centres rise 0.42-0.43 m relative to the former corner-mean law, with no reversed projected triangles in those four patches. Analytic quadratic surfaces on 3/4/5/8-sided domains reproduce positions within 1e-7 m. Nonplanar concave loops can have projected folds; report this diagnostic, not a validity guarantee. Studio reflections are renderer-only and are not part of source geometry performance.

### Side-by-side patch methods (v0.21, #238)

The same nonplanar canopy face and oriented input curves, one derived mesh each, six retained runs after two warmups on ZHA Node. The methods have different interiors and mesh density, not matched shape/tolerance guarantees:

| Method | Cold build | Cached build | 2,401 interior queries | Preview triangles |
|---|---:|---:|---:|---:|
| Quadratic | 17.29 ms | 2.44 ms | 13.64 ms | 1,288 |
| Generalized Coons (quad optimized) | 24.71 ms | 2.66 ms | 19.73 ms | 2,632 |
| Thin-plate minimum bending | 43.39 ms | 2.35 ms | 31.76 ms | 1,288 |

A cached build includes rechecking inputs and output metadata. All methods use exact mathematical boundaries; the thin-plate calculation solves the sampled constraints once per definition, then evaluates its radial basis and exact boundary residual. No native CAD parity or universal runtime advantage is claimed.
