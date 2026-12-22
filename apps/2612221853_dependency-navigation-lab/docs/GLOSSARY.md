# Glossary

Vocabulary for the Viewport Compute Lab experiments. These terms describe the intended model; the collection and assembly details are still being tested in #143.

## Authoring and evaluation

**Project**: Ordinary executable source files defining a design, its computation and its representations.

**Function**: Reusable code that computes a value from its inputs. A recipe is a design-specific function, not a separate runtime type.

**Command**: A public function offered through the app's authoring interface, with a descriptor for permitted inputs and interactions. App actions such as zoom and save are not design functions.

**Definition**: A named authored value or invocation in project source. A definition can produce one value or many. The Explorer indexes definitions, not every generated member.

**Parameter**: An input declared by a function.

**Argument**: The actual value or reference supplied to a parameter in an invocation.

**Result**: The evaluated value of a definition or invocation. Results may be geometry, numbers, collections, tables, views or other data.

**Dependency**: A relationship through which one definition consumes another value. Dependencies form a graph and are distinct from containment.

## Results and identity

**Geometry**: The mathematical shape or spatial data of a result, distinct from its rendering or display appearance.

**Collection**: A value containing multiple results or members, with meaningful keys where persistent references are required. It need not describe a physical assembly.

**Member**: An individually addressable item in a collection or assembly. Its stable key is scoped to its owning result and does not depend solely on list position.

**Assembly**: A composed result representing parts and subassemblies, potentially containing further members. Containment describes composition, not computational dependency.

**Occurrence**: A particular result or member at a particular place in the evaluated design. A transformed copy creates a new occurrence; a filter or reference does not.

**Reference**: A way to address an existing definition or member without creating another occurrence.

**Selection**: A set of references to existing results or members, obtained by picking or querying. A selection can be consumed by another function.

**Property**: Named data associated with a result or member, whether authored or computed. A property is only visually editable when the generating function exposes a corresponding source argument.

**Field**: A function or rule that computes values across members or spatial positions. Evaluating a field yields data; a field is not itself an array of duplicate definitions.

**Object**, **element**: Informal general terms. Prefer definition, result, member, occurrence or geometry when the distinction matters; do not introduce competing formal types under these names.

## Representation and interaction

**Explorer**: An index of authored definitions and their visibility, optionally grouped. Not an exhaustive generated-object tree.

**Inspector**: The interface for the current definition, result or member, its properties, permitted edits and related references.

**Breadcrumb**: The current containment path within an evaluated result. Parent and child navigation follow composition; dependency links follow inputs or consumers separately.

**View**: A project-defined representation selecting results and specifying camera and appearance without altering the model.

**Page**: A project-defined composition of views, tables, text and other placements.

## Deferred concepts

**Coordinate frame**: An origin and oriented axes relative to which spatial coordinates are expressed.

**Instance**: An occurrence referencing shared underlying geometry with its own placement (and potentially other data), rather than a geometrically different output from the same recipe. Local frames, placement composition and realization are future experiments (#158). The current prototype need not implement true instancing.

**Transform**: A spatial mapping of existing geometry. Current additive commands produce a new evaluated result; they do not overwrite their input definition. Lazy placement versus application to geometric data is an implementation choice, not a change in source semantics.

## Dependency navigation (#164)

**Computational depth**: Longest known number of dependency edges from an independent definition to a result. Incomplete analysis is explicitly marked; depth is not spatial elevation.

**Trace anchor**: The selected definition or stable member reference whose dependencies are being explored. It is retained while the user inspects or edits another input.

**Dependency distance**: Shortest known number of input/consumer edges from the trace anchor, with an explicit direction. Member-to-producer hops are shown where provenance is available.

**Member provenance**: Optional evaluated recipe data declaring the local source identity; it is not the same as containment or a complete trace of all executed code.

**Scan / Trace / Edit**: Temporary presentation interactions for computational levels, focused dependency exploration and existing source-backed controls, respectively. They do not persist model edits except when the user explicitly applies an edit.
