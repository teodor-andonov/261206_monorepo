# Architecture

## WHY
Test UI interaction and component architecture separately from CAD modelling and persistence.

## WHAT
A compact project workspace with selection, view navigation and contextual property editing over an architectural facade fixture. Views reference project data; UI state is transient. Parameters are editable without implying regeneration.

## HOW
Typed domain records and pure operations in domain.ts. React owns the project and transient selection/workspace state; panels receive derived data and callbacks. Three.js owns the renderer, camera, orbit controls and instanced geometry lifecycle, driven by records and selected IDs. It does not own the canonical project. shadcn registry components supply styled composition; Base UI supplies behaviour. Local CSS sets the visual tokens; Tailwind supports registry classes. No global store, no backend, no production CAD engine.


Editors are independent React components composed by a single workspace. The table derives rows from canonical objects, paginates to 100 rows and edits through domain callbacks. Draft source is a module field. Composition elements reference view IDs rather than owning geometry, and have independent selection; their drawing is a schematic SVG projection of visible object records. Domain commands replace immutable records. No actual model evaluation, production CAD topology, drawing renderer or persistence is implied.


The workspace shell and panel components are separated; the viewport instance transforms update only on object edits, while selection updates colours rather than geometry. Explorer derives grouped rows once; the table mounts one 100-row page. A large fixture is a separate session via URL, not a change to the model engine. Narrow layouts overlay a single inspector or explorer drawer on the editor. The code editor preserves normal keyboard focus traversal.
