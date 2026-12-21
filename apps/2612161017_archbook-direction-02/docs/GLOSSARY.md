# Glossary

Component-first vocabulary for Archbook, including the interaction architecture agreed in #80. Legacy package terms describe existing Model and Canvas projects; implementation may temporarily retain older terminology during migration.

## Project and computation

- **Project**: Independent, portable repository of authoritative architectural information.
- **Source**: Authored project files, including code, configuration and reference assets.
- **Runtime**: Disposable evaluated state derived from source and dependencies.
- **Export**: Explicit deliverable generated from evaluated information.
- **Component Definition**: Reusable computational implementation with declared interface and intended behaviour.
- **Component Instance (Component)**: Configured occurrence of a definition with its own connections, parameters and evaluated results.
- **Planned Component**: Component with intended behaviour and interface specified but no executable implementation yet.
- **Available Component Definition**: Project-owned reusable definition, whether or not instantiated in the Graph.
- **Linked Component**: Instance sharing a definition with other instances.
- **Independent Component**: Instance with its own definition.
- **Module**: Ordinary source file supplying functionality; not necessarily an independently evaluated component.
- **Input**: Declared role receiving information for a component.
- **Parameter**: Authored controllable value affecting computation.
- **Output**: Collection of results published by a component.
- **Connection**: Explicit dependency from an upstream output to a receiving input.
- **Stream**: Collection flowing through a connection; does not imply asynchronous streaming.
- **Evaluation**: Execution of a component and required missing or outdated dependencies.
- **Stale**: Retained result whose relevant source or dependency has changed.
- **Graph**: Automatically arranged network of component instances and connections, used for selection, dependency inspection and graph authoring.

## Architectural information

- **Object**: An entity with properties, relationships and optional geometry, published as a computational result.
- **Collection**: Collection of objects, optionally containing sub-collections.
- **Group**: Sub-collection, often formed by a query.
- **Type**: Optional project-defined classification property; not a mandatory object hierarchy.
- **Property**: Named value associated with an object.
- **Reference**: Explicit link to an object, component, definition, file or other project entity.
- **Relationship**: Meaningful explicit reference between entities.
- **Provenance**: Information identifying the origin of a result, including producing component and relevant upstream information.
- **Query**: Operation or configuration that selects, filters, groups or sorts information.
- **Model**: Coherent body or selection of architectural information, not a mandatory owning package.
- **Browser Preset**: Saved Browser configuration describing entity perspective, filters, grouping, sorting and displayed properties.
- **Canvas**: Generated graphical composition containing identifiable elements, optionally including representations referencing Views and Scenes.
- **View**: Independent reusable camera definition; position, orientation, projection and optional clipping/crop, without object inclusion or appearance.
- **Browser (Project Browser)**: Panel for navigating, organising and selecting project entities through type perspectives and queries.
- **Model panel**: 3D representation using an independent View and Scene.

**Canvas element**: Identifiable drawing content such as text, shape, image or model representation.

**Representation**: Display of project information combining a View and a Scene; a Canvas representation additionally has composition placement and dimensions.

**Native shape**: A geometry kernel's curve, surface or solid, including its topology where applicable. A component can publish the shape for computation or CAD exchange and separately publish its tessellation for display.

**Display tessellation**: Sampled linework and triangle mesh derived from geometry for interactive viewing and raster drawing export.

**Scene**: Independent reusable definition of object inclusion, visibility, appearance and environment, with ordered Lenses.

**Lens**: Named, optionally enabled query/set rule within a Scene, targeting objects through a query or explicit references and assigning representation values or mappings. Later enabled matching Lenses win per property.

**Material**: Object-owned material/representation information, initially embedded, including colour and opacity.

**Working View / Working Scene**: Temporary camera / representation state derived from independently saved entities; exploration does not implicitly modify saved sources.

**Annotation**: Authored presentation information associated with a View, potentially anchored to an Object or a spatial position.

**Study**: Independent design investigation or variation.

**Facade base surface directions**: The local frame of a facade area as viewed from its exterior. Local X (grid U) points right, local Y (grid V) points up, and local Z follows the outward surface normal. These directions follow the surface, including on inclined or horizontal areas.

## Application concepts

**PWA mode**: Work through the running Archbook application, authorised project files and file requests.

**Developer mode**: Work with application source in a local checkout alongside project source, using the locally running Archbook browser application.

**Core**: General infrastructure enabling the Application and its Tools to operate together.

**Tool**: Modular unit of functionality which can contribute Data types, Commands and/or Panels.

**Data type**: Defined information contract understood by one or more Tools, describing persistent information, runtime information or both.

**Command**: Named executable operation with defined inputs, behaviour and results.

**Panel**: Graphical interface for inspecting information and interacting with functionality.

**Context**: Shared runtime state of the currently open Workspace.

**Workspace**: Application environment in which one Project and its resources are opened and interacted with.

**Selection**: Shared contextual target and associated objects; component selection targets its outputs only. Selection does not imply opening, visibility change, navigation or evaluation.

**Isolation**: Temporary visibility restriction to explicitly selected information, with previous visibility restored on exit.

**Declared property**: Definition-specified editable value or default whose configured value belongs to authored source, not the generated result.

**Automatic evaluation**: Optional evaluation of affected dependency chains after committed computational edits.

**Canvas panel**: Generated graphical composition viewer with selectable elements; authored property editing is through Inspector.

**Inspector**: Primary contextual typed property editor for selected entities, exposing declared authored values and read-only computed information.

**Save**: Explicit writing of authored drafts to their source files.

**File request**: Explicit agent-published instruction for the application to execute an ordered batch of supported operations on an open Project.

## Legacy package terms

**Model package**: Independently identifiable package of related design information, static or computational, which can publish Objects.

**Authored Object property**: Independently persisted attribute associated with a stable Object ID in its owning Model; editable without mutating generated data.

**Effective Object**: Flat property map combining generated data and authored properties. Related data can remain nested.

**Assignment**: Authored input associating values with design targets, interpreted by its Model during evaluation.

**Saved Canvas**: Independently identifiable 2D composition owning layout, Views, Scenes, graphical elements and optionally one computational package.

**Canvas computational package**: Optional computation local to a Canvas, using Modules, parameters and Model inputs to publish local data, geometry and graphics.

**Rebuild**: Evaluation of missing or outdated computation and its required dependencies. Models can be rebuilt explicitly; open Canvases also evaluate automatically when needed.
