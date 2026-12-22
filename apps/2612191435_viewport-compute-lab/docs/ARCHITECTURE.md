# Architecture

## WHY
Explore viewport-first computational design for people and agents. Ordinary editable project source is authoritative and runnable with declared dependencies, not a second app-owned design model.

## WHAT
- A recipe is a function. A named exported definition invokes a recipe or supplies a value. An evaluated member has a stable key within an output collection, geometry and data. A member need not have its own script; changing a member changes a permitted source argument. A derived curve is inspectable but has no independent endpoints.
- Views reference named outputs and optionally override display color and visibility. Pages reference Views, computed tables and text with independent placements. These are generic values; the project supplies analysis, material meanings and composition.
- Model, Explorer, Inspector and source are ways to inspect the same results. New geometry is shown explicitly. Temporary reveal/isolate is session-only; saved membership is in source.
- One spatial command-examples project demonstrates the supported commands. The command catalogue is declared by the project; app commands are independent. Function definitions and invocations are separate by normal TypeScript module conventions, not a mandatory file schema.

## HOW
The portable-project directory contains ordinary TypeScript, generic dependency-free value and geometry library, project-owned recipe modules and a Node entry point. Exported definitions and optional command descriptors are inspected by a local browser worker after TypeScript transpilation and relative local module resolution. A source parser identifies supported literal and named-reference argument spans; app edits rewrite those spans, never arbitrary algorithms. A member override points to an explicitly supplied function argument. Missing member keys are reported, not remapped. Candidate evaluations precede committed visual edits; failed source retains the last valid scene. The source archive is merely a file container; a saved folder runs independently. Folder sync compares explicit app and disk baselines and never merges or deletes files automatically. The viewport uses generic point, line and quad primitives, while pages use simple SVG projections and tables.

This is not a general CAD engine or full TS IDE. Local relative .ts imports only; no external package resolver yet. Run trusted project code: a worker avoids UI blocking and has a timeout, but is not a security sandbox. Identical-shape instancing, richer collection/field semantics, arbitrary source rewrites, exact NURBS, persistent camera navigation beyond presets, rich page layout and CAD drawing export remain open. No façade semantics in the app path. Model/page output exports and compatibility migrations are deferred. The small example is synthetic.
