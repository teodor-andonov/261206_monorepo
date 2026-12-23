# Glossary

Agreed vocabulary for the next #143 experiment (2026-12-23). The current implementation is v0.6.0; nested ordinary references and the call/output Explorer are planned in #169–171.

**Function**: Reusable code that computes data from inputs.

**Call**: A use of a function with specific inputs, such as `const edge = line(A, B)`. The binding names the returned data; `line` is the function.

**Data**: A value, such as a number, curve, panel, camera or table. Its semantic type is distinct from its structure (single value, array, record or nested combination).

**Input**: A value or reference supplied to a call. Declared inputs are parameters; supplied inputs are arguments.

**Output**: Data returned by a function. Structured outputs can have individually addressable items. Computed data is inspected; visual edits change permitted source inputs.

**Property**: Named data associated with a value. A property can be authored or computed; it is editable only through its actual source.

**Reference**: An ordinary source expression addressing existing data, e.g. `edge`, `moved[0]` or `division.surface1.edges["b4-d2"]`. A reference does not create a copy.

Use normal TypeScript terminology for arrays, records, indices and keys, and ordinary domain words for geometry, assemblies, fields, views and pages. Commands are functions offered through the editor with optional descriptors; app actions such as Zoom and Save are separate. Dependencies connect computation; containment describes nested data. Identity and topology correspondence are chosen by project functions. True instancing and local-coordinate geometry remain deferred (#158).
