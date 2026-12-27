# Glossary

**Occurrence** means a binding and its exact containment path. A filtered panel and the same panel under an assembly share geometry but retain different addresses. A transformed copy has its own geometry.

Click the hovered result. Alt picks an overlapping alternative, Ctrl toggles results in order, and Explorer selects whole bindings. Use the Inspector path to ascend and Outputs to descend. Script and Graph show the owning declaration and supported references.

**Function**: Reusable code that computes data from inputs.

**Call**: A use of a function with specific inputs, such as `const edge = line(A, B)`. The binding names the returned data; `line` is the function.

**Data**: A value, such as a number, curve, panel, camera or table. Its semantic type is distinct from its structure (single value, array, record or nested combination).

**Input**: A value or reference supplied to a call. Declared inputs are parameters; supplied inputs are arguments.

**Output**: Data returned by a function. Structured outputs can have individually addressable items. Computed data is inspected; visual edits change permitted source inputs.

**Property**: Named data associated with a value. A property can be authored or computed; it is editable only through its actual source.

**Reference**: An ordinary source expression addressing existing data, e.g. `edge`, `moved[0]` or `division.surface1.edges["b4-d2"]`. A reference does not create a copy.

Use normal TypeScript terminology for arrays, records, indices and keys, and ordinary domain words for geometry, assemblies, fields, views and pages. Commands are functions offered through the editor with optional descriptors; app actions such as Zoom and Save are separate. Dependencies connect computation; containment describes nested data. Identity and topology correspondence are chosen by project functions. True instancing and local-coordinate geometry remain deferred (#158).

**Consumer** means a call that reads an output through an argument. Replacing a reference changes that argument alone. Inserting an operation creates a named intermediate result and makes the chosen argument read it.

**Local assignment** means a keyed exception to a shared rule. The façade field still controls colour when an assignment supplies the depth.
**Corner setting**: Per-curve point occurrence; sharp (radius 0), circular radius, or local spline smoothing.

**Boundary patch**: A surface determined by an oriented closed loop of evaluated curves. Its parameter chart can be polygonal; preview triangles are not source.

**Edge continuity**: Per-patch edge request; G0 shares position, G1 matches tangent planes on regular shared seams. Neither implies curvature matching (G2).

**Patch group**: Explicit jointly evaluated set of boundary patches, which can coordinate compatible G1 requests on shared curve references.
