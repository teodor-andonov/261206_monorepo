# Glossary

| Term | Meaning |
| --- | --- |
| Object | Independently registered project entity with a stable ID and a type. |
| Model Object | Object containing an Element dataset and its Property schema. |
| Compute Object (Compute) | Configured computation with its own ID, source module, Parameters and execution settings. |
| View Object | Object defining how a set of Model states is represented. |
| Canvas Object | Object defining a composition of placements and drawing items. |
| Element | Record identified within a Model Object. Its complete reference includes the Model Object ID. |
| Property | Typed value defined by a Model Object's shared schema and carried by its Elements. |
| Parameter | Authored value passed to a Compute. A computational reference Parameter declares a target Object type and read or write intent. |
| Control | Interface through which a user edits a Parameter, invokes an Action or sees Feedback. |
| Action | Explicit source-defined operation that can return updated Parameters and report an outcome. |
| Feedback | Source-defined information shown alongside Controls without writing authored values. |
| Participation | One Compute's derived relationship to one Object, with read or write capability. |
| Compute stack | The ordered sequence of Computes affecting an Object or reading its intermediate state. |
| Snapshot | An evaluated Object state and any representation references bound to other particular states. |
| Authored project | Registered Objects, bindings, stack order, settings and source resources that define the project. |
| Evaluated project | In-memory Object contents and stage results produced from the authored project. |
