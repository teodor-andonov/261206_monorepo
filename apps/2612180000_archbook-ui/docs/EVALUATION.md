# Evaluation

The prototype deliberately evaluates a single stack and a fixed architectural fixture. It is not a benchmark against another application.

- React centralises selection and editor composition; TypeScript describes domain records and discriminated composition elements. State is passed through props and immutable operations, without an external store.
- shadcn/ui vendored Base UI-based button, input, tabs and dialog are reusable; menu behaviour comes directly from Base UI. Tailwind compiles utilities; local CSS owns the design tokens and workspace-specific layout. Three.js owns imperative camera, raycast and instanced mesh lifecycle.
- Representative change: responsive drawers and command-palette keyboard navigation were added in the shell without changing domain operations or individual editors. The viewport selection update was separated from the transform update; the object table limits mounted rows to 100.
- Remaining custom work: tree hierarchy, object table editing/filtering, selection/context mapping, workspace layout, SVG drawing interaction and Three.js rendering integration. A real CAD engine, schema migration, persistent project/file system, undo/redo and evaluated module code remain outside scope. The elevation camera is a front-facing perspective; sheet views are schematic projections. View camera position resets when switching editors. No general performance comparison or agent token/time figures are claimed.

## Measured checks
Verified [CI run 50397893383](https://github.com/teodor-andonov/261114_testlab/actions/runs/50397893383): locked install, unit tests, TypeScript, production build, licence notices, representative browser and mobile workflows passed.

| Fixture | Navigation to canvas | Selection median | Selection max | Filter | Mounted table rows |
|---|---:|---:|---:|---:|---:|
| 144 objects | 207 ms | 82 ms | 140 ms | 43 ms | 100 |
| 1,440 objects | 428 ms | 200 ms | 640 ms | 69 ms | 100 |

Environment: Playwright Chromium, Ubuntu runner, SwiftShader, 1360 × 900. Wall-clock measurements include browser automation overhead: navigation until canvas, ten selection click/assert operations, and filtering until the matching row. This is a single run, not an isolated rendering benchmark or hardware-independent guarantee. Production assets: 953,676 bytes uncompressed, 268,553 bytes gzip, two assets. Production dependency licences were MIT, ISC or Apache-2.0; shadcn component source and runtime notices are included. No paid components or external application services.
