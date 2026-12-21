# Architecture

## WHY

Archbook gives designers and agents access to the same architectural project through ordinary source files. The prototype tests whether persistent architectural Objects can support ordered procedural work, manual design decisions and drawings in one workspace. The facade tests several computations operating on the same cells at different stages. Massing tests the same contracts in a small independent project.

## WHAT

- The project registers Model, Compute, View and Canvas Objects with stable IDs. Objects can exist with empty contents. Evaluation changes their contents. Object creation, deletion and stack edits are authored operations.
- Model Objects contain Elements and a typed Property schema. A Property can hold a scalar, structured JSON, native geometry or a reference. An Element reference identifies both the containing Model Object and the Element within it.
- A Compute Object owns its authored configuration and execution settings. Several Computes can point to the same JS module. A source module declares Parameters and their Controls, and may expose explicit Actions and Feedback. An Action can capture a design decision into authored parameters using the Compute's stage inputs and current selection.
- Computational object references declare read or write intent. Scalar, list and map parameters use the same contract. Membership and role are derived from those bindings, while each participating Object stores the order of its Compute stack. Semantic references and file paths carry no computational intent.
- A View defines a representation of Model states with camera, projection, scale, clipping and styling. A Canvas composes placements of Views and nested Canvases with lines, text, images and tables. A placement uses the state available where it was bound in the stack.
- Explorer perspectives expose the same project, with a source tree in Files. Inspection, selection, visibility and activation serve different workspace operations. Elements is the detailed dataset surface. A single Compute card presents its shared settings. Its stack toolbar also acts on the current participation. Type groups, Inputs and Outputs, and read/write stack filters are presentation only.

## HOW

### Source and evaluation

- [project.js](../src/project.js) owns manifest validation and Object registration. [relationships.js](../src/relationships.js) owns parameter-derived participation and stack reconciliation. Each Compute appears once per participating Object, with write capability if any binding writes. Reconciliation preserves surviving positions, appends new participants and rejects contradictory order before committing a relationship edit.
- [Source session](../src/source-session.js) owns folder access, save conflict detection and export delivery. Source consists of the manifest, ES modules and resource files. The portable archive contains those same files. Stage data stays in memory. An opened project requires a trust decision before running externally supplied JavaScript.
- [Project runtime](../src/project-runtime.js) loads source interfaces and owns the live module and CAD resources. [The evaluator](../src/evaluate.js) schedules one invocation per Compute across all participants. Each receives the preceding state of every participant. Reads pass through and writes can publish replacement contents. Validation completes before results publish together. Cached stage results depend on preceding state identity, configuration and the source files used. Paused or failed writes can retain last good data, and dependent stages report blockage when their inputs are stale.

### Representation and workspace

- [Representation snapshots](../src/representation.js) bind View and Canvas references to the states supplied at evaluation. A later edit carries established bindings forward unless it consumes a new state for the same reference. The viewport, Canvas and SVG export use the same resolver. Free model display and Rhino export use final Model data, with an explicit screen-only preview available from the stack.
- [Workspace representations](../src/workspace-representations.js) resolve Views and cache Canvas drawings by evaluated snapshot collection, project Object array, source files and preview context. SVG export requests the final composition. Earlier stage geometry stays reachable through retained snapshots. [The CAD adapter](../src/cad-core.js) owns native Rhino handles and releases those no longer reachable from retained runtime data. Three.js uses separate display buffers.
- [The app coordinator](../src/app.js) owns the active project, commits validated mutations and publishes only the current evaluation revision. It routes source commands and UI events across the domain, runtime and file session. [Selection](../src/selection.js) owns Element selection, while the coordinator decides what to inspect, activate or preview. Explorer, Inspector and Elements render through their own modules. Selection updates reuse table rows and viewport geometry when the represented data stays the same.

### Transfer readiness

| Carry forward | Adapt in standalone Archbook |
| --- | --- |
| Object and Element identity, typed properties, declared parameter and relationship semantics, ordered multi-Object evaluation and stage-bound representations | Workspace coordination and component presentation within the standalone design system |
| Source-first authoring, explicit Actions and reference navigation, independent selection and activation, contextual stack controls | Directory permissions, file session and export adapters for the standalone environment |
| Relationship, snapshot and fixture tests. The current domain and evaluator modules are candidates for reuse where their interfaces fit. | CAD and display adapters for the standalone kernel and rendering pipeline |

The prototype exercises these contracts through the [verification workflows](../README.md#checks). The current implementation evaluates and prepares drawings on the browser main thread. Responsiveness at larger scales, exact hidden-line drawings, broader CAD operations and production integration need further decisions. The preferred standalone direction is SMLib as the single modelling kernel, Rhino3dm for interoperability and retirement of Replicad. This prototype uses Rhino3dm/OpenNURBS.
