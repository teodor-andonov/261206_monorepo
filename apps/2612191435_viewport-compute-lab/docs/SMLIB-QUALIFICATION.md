# SMLib qualification — #240

**Recommendation: restricted go.** Use SMLib WASM 0.6.2 for the verified native geometry operations in the next modeling cycle. Do not switch the default editor or claim general CAD robustness yet. Rhino exchange has its own capability gate. The original analytic/TypeScript boundary experiments remain runnable, and Archbook owns all authored source, identities, parameters, references, controls and views. No second CAD model/database or second kernel is introduced.

## Capability decisions

| Capability | Outcome | Evidence / limitation |
|---|---|---|
| Portable execution | Pass | Pinned package explicitly declared; static nested-route browser and clean exported Node folder; no general package resolver. |
| Rational curves and compatible untrimmed surfaces | Pass | Weighted quadratic quarter circle, asymmetric weighted surface, native Rhino classes, domains, weights, control data and independent evaluated samples, m/mm, metadata. |
| Smooth loft | Pass, bounded subset | Open ordered profiles: one smooth native face, nonuniform stations, explicit reversal; section and normal checks. Raw reversed correspondence is unsafe despite kernel validity. No arbitrary closed seams yet. |
| Intersection / face split | Pass, bounded subset | Synthetic canopy opening; native cuts, oriented trimmed faces and conserved area/boundaries, native STEP readback. Miss and coincident-boundary cases refused rather than approximated. |
| Native 3DM trimmed B-rep | Restricted | Pinned rhino3dm 8.35.0 cannot author the required trim topology. Existing Direction 03 tests using rhino3dm 9.2.0-beta.2 plus its OCCT exchange bridge passed for the same fixture, but that bridge is not imported into 0040. The original Rhino file remains a reference, native-only trim export refuses. Never export the underlying untrimmed surface as the trimmed face. |
| Worker lifetime | Pass for exercised operations | 100 candidate/accept-or-discard/restore cycles, 10 injected exception cases, explicit escaping-native-object rejection and worker termination/restart. Zero live native handles at each measurement. |
| Full interactive responsiveness | Restricted | Warm worker is fast; current ordinary command preview launches a fresh worker and transfers/renders the scene. Reuse workers and improve renderer/selection before treating this as a production live modeler. |
| General solid booleans, fillets, offsets, topology naming and arbitrary sweeps/trims | Not qualified | Not part of #240. No production claim. |

## Evidence

Run on ZHA, Intel Xeon W-2255 3.70 GHz (20 logical threads), 64 GiB RAM, Windows, Chrome 159.0.8154.113 with SwiftShader, Node 26.13.1. SMLib 0.6.2 and rhino3dm 8.35.0 are pinned. Local static server; no backend or network latency included. The emitted SMLib WASM is 9.43 MB raw / 3.22 MB gzip; associated JS chunk 1.08 MB raw. Licensed notices are emitted to the static artifact. Only declared SMLib projects import the engine at runtime.

Measured using test/smlib-lifetime-browser.mjs, final run. Milliseconds, p50/p95; 90 valid candidate samples at 24 cells, 5 at 6,000 display cells and 5 actual UI samples. Test uses real native geometry for 24 cells; the 6,000-cell fixture is **faceted display stress**, not 6,000 native CAD bodies. No universal performance comparison or claim of GPU speed. Browser automation overhead is included in UI timings.

| Measurement | 24 native cells | 6,000 faceted display cells (+ native line) |
|---|---:|---:|
| Warm worker round trip | 38.3 / 62.4 | 132.0 / 135.7 |
| Worker evaluation | 33.5 / 58.8 | 93.5 / 99.0 |
| Kernel construction | 9.2 / 17.6 | Not 6,000 native operations |
| Kernel tessellation | 11.5 / 20.7 | Faceted input; not measured as CAD tessellation |
| Transfer/queue overhead (wall minus worker time) | 4.0 / 9.5 | 37.5 / 38.5 |
| Editor selection (zero evaluations) | 128.4 / 471.6 | 474.9 / 706.7 |
| First actual command preview (cold candidate worker, waits for Preview ready, not stale status) | 1587.4 / 1983.2 | 1640.0 / 1690.2 |
| Existing plain geometry selection baseline | 134.8 / 145.8 | 1076.4 / 1269.7 |

Cold worker round trip 949.6 ms; SMLib load 184.9 ms, evaluation+transpilation 467.6 ms. Cold native demo UI ready 4571.6 ms vs legacy demo 2713.0 ms (different scene contents). Warm kernel load p95 0.1 ms. Native allocator used 39,396 bytes min=max after warmup, reserved WASM heap 64 MiB, zero retained handles, zero kernel crashes. The fault injections are controlled JS exceptions after allocation, not actual native memory corruption. A pending candidate worker was terminated and restarted with the last accepted source, yielding the same 24 m². Actual editor checks included cancel, undo/redo, stale edit rejection, selection with no evaluation and independent export. Reserved WASM heap is not leaked live memory.

## Integration boundaries

- Worker lazily resolves only the exact manifest dependency. Native objects live in synchronous scopes; the entire browser evaluation is scoped, and native instance escape is rejected. Output is plain value data, independent of native memory; no serialized handles or persistent native topology IDs.
- Model coordinates are metres; bridge converts to mm and back. Preview angular tolerances are degrees. Scope frees roots, temporary meshes and borrowed subshape wrappers; a kernel fault invalidates the worker instead of trusting corrupted memory. Do not use scope around asynchronous code.
- Retain the last valid result and revision checks. Existing source/graph/selection system unchanged. Fresh worker cost is materially larger than warm evaluation; future native authoring should reuse an authorized worker with revision cancellation, and batch display primitives/selection at scale.
- SMLib native surfaces are not necessarily their underlying NURBS domains: trimmed topology is separate. Export only capabilities verified for the exact occurrence. No mesh substitution under native-only fidelity.
- Do not require a migration of old saved source or load SMLib for non-native projects. The opt-in `?demo=smlib` example is the qualification fixture, not the default modeler.

Reproduce: `npm run build`; `npm test`; `node test/smlib-qualification-browser.mjs`; `node test/smlib-lifetime-browser.mjs`. Set CHROMIUM_PATH for a locally installed Chrome if needed. The browser scripts serve the actual built static app under a nested path. See geometry contract and spec #240 for precise loft and split checks.

### Integration checks
All 66 app tests, production typecheck/build, static native-browser and clean Node exchange workflow, browser Rhino reference/edit/export/reopen, and blank-to-façade legacy browser workflow passed. The latter passed on a stable build with a longer browser wait after a concurrent-build timeout. The seven repository cache tests and catalog build plan also passed. Independent Rhino codec readback is verified; desktop Rhino manual visual sign-off is not part of this automated qualification.
