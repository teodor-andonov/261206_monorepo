# Glossary

| Term | Meaning |
| --- | --- |
| Project | Portable folder with a stable project ID, explicit units and up axis, and an authoritative Object registry in src/project.json. |
| Object | Independently registered Model, Compute, View or Canvas with a stable project-scoped ID. |
| Model | Object whose current contents form an Element dataset with a shared property schema. |
| Element | A row in a Model dataset. Its ID is unique within that Model. It can carry native CAD geometry, ordinary data, or both. |
| Compute | Object that runs a project-owned JavaScript module with its own configuration. Multiple Computes can share a source file. |
| Parameter | Authored configuration value declared by a Compute source. Bindings connect Computes to participating Models and Canvases. |
| Participation | A Compute's read or write role in one Object's ordered stack. Several bindings to that Object produce one participation. |
| Stack | Authored order of the Computes participating in a Model or Canvas. |
| Stage | One invocation of a Compute across its participating Objects. It starts from the preceding states and can publish validated replacements. |
| View | Declarative Object that selects Models and describes their current display. |
| Canvas | Object whose computed contents describe a sheet or graphical composition. |
| Reference | Structured identification of an Object by objectId or a Model Element by objectId and elementId. |
| Group | Authored organizational hierarchy within an Explorer type branch. |
| Action | Compute-provided operation that captures an authored decision and returns configuration changes. |
| Draft | An edited source snapshot kept before explicit Save. Valid drafts can be evaluated independently of Save. |
| Native geometry | CAD engine shapes retained in the worker for downstream computation and exact exchange. |
| Display geometry | Mesh, line and point buffers for rendering and selection. |
| Viewer | The dockable panel for free Model display, declarative Views and computed Canvases. |
| File request | Allowlisted application operations published to .agents/requests/ with a corresponding result in .agents/results/. |
