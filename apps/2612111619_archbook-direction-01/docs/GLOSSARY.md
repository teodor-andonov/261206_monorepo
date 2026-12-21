# Glossary

Canonical vocabulary for the Archbook application and its shared project model. Keep design and computational model terminology local to the project that uses it.

## Project information

**Project**: The independent persistent repository of information belonging to an architectural undertaking.

**Application**: Software through which humans interact with a Project and agents invoke supported operations.

**Resource**: Identifiable project information discoverable through its authored files.

**Model**: Independently identifiable package of related design information, static or computational, which can publish Objects.

**Module**: JavaScript source file within a computational **Model** or Canvas package, connected to other files through ordinary imports and exports. A computational module owns a distinct design operation. A helper module provides supporting functions.

**Object**: A meaningful entity published by a Model or Canvas computation, or loaded from source, with stable local identity and optional geometry. Effective Model Objects combine read-only generated data with independently authored attributes.

**Reference**: Explicit JSON value with a single `$ref` key. It identifies a resource, Object, Canvas-local entity or file within a defined scope.

**Object reference**: Reference combining the publishing resource's stable identity and the Object's stable local ID, such as `{"$ref":"grid/cell-01"}`.

**Attribute**: Named, typed information describing an Object.

**Authored Object property**: Independently persisted attribute associated with a stable Object ID in its owning Model; editable without mutating generated data.

**Generated property**: Read-only information published by a computation or loaded from its source.

**Effective Object**: Flat property map combining generated data and authored properties. Related data can remain nested.

**Relationship**: Named reference expressing a meaningful connection between Objects or Resources.

**Provenance**: Information identifying the source or origin of a result.

**Parameter**: Authored input controlling a computation. Controls can be grouped by the **Module** responsible for their behaviour.

**Assignment**: Authored input associating values with design targets, interpreted by its Model during evaluation.

**Source**: Authoritative authored information, including design definitions and input resources.

**Runtime**: Current evaluated interpretation of Source, including native geometry and display information; disposable rather than authoritative.

**Output**: Explicitly generated persistent representation of evaluated information.

**Canvas**: Independently identifiable 2D composition owning layout, Views, Scenes, graphical elements and optionally one computational package.

**Canvas element**: Identifiable graphical component of a Canvas, authored or generated, including ordinary SVG-like elements and specialised elements such as live Views.

**Group**: Canvas element containing other elements, including nested groups.

**Canvas computational package**: Optional computation local to a Canvas, using Modules, parameters and Model inputs to publish local data, geometry and graphics.

**View**: Canvas-owned camera, projection, framing, placement, scale and spatial presentation definition referencing a Scene.

**Scene**: Canvas-owned or working representation definition containing ordered query/set rules.

**Scene rule**: Assignment of one or more representation values with an optional query. An omitted query matches all Objects. Later matching rules win per property.

**Material**: Object-owned material/representation information, initially embedded, including colour and opacity.

**Query**: Reusable selection and optional grouping definition for Objects.

**Working View**: Remembered or transient working camera and Scene for Model exploration, not an authored saved View.

**Annotation**: Authored presentation information associated with a View, potentially anchored to an Object or a spatial position.

**Study**: Independent design investigation or variation, potentially represented by a separately identified Model.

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

**Selection**: Shared reference to currently selected Objects, Resources or authored presentation elements.

**Rebuild**: Evaluation of missing or outdated computation and its required dependencies. Models can be rebuilt explicitly; open Canvases also evaluate automatically when needed.

**Export**: Explicit generation of an Output from valid evaluated information; distinct from Rebuild and source saving.

**Model panel**: Working 3D environment for Model exploration, selection and interaction.

**Canvas panel**: Panel for graphical composition and View navigation.

**Explorer**: Unified navigation of physical project files and clearly distinguished virtual evaluated entities, with shared selection, filtering and grouping.

**Inspector**: Code editor for viewing selected resources, files and evaluated results and editing their authored sources.

**Structured JSON editor**: Shared tree/raw editor for typed values and references, with source and editability boundaries supplied by the inspected data.

**Save**: Explicit writing of authored drafts to their source files, distinct from Rebuild and Export. Formerly Editor.

**File request**: Explicit agent-published instruction for the application to execute an ordered batch of supported operations on an open Project.
