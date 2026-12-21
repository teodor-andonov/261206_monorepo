# Field Lab

An extensible browser-only laboratory for algorithmic graphics, with two independent systems.

- **Field Loom:** orthogonal direction fields, radial/vortex sources and seeded streamline tracing. Four presets, SVG paths and DXF polylines. Existing `field-loom@1` project files still open.
- **Space Field:** masses deform a reference grid; density comes from the actual area compression (inverse Jacobian determinant). Particles move with inertia and accelerate up the gradient of log density. Five presets, mass placement and dragging, particle placement and velocity-vector editing, grid/point/handle/trail toggles, play/pause/step/reset, seeded random particle population, SVG drawing and DXF trajectory export.

## Usage

Choose a System and then a Preset. Each system exposes its own controls. The Algorithm button explains the current system. Ctrl/Cmd+K opens shared save/open and system-specific commands. Switching systems retains each in-memory study and pauses Space Field. Project JSON stores initial settings, not simulated history. Export a drawing or trajectories to retain generated geometry.

Space Field is a speculative generative model, not general relativity or calibrated gravity. Compression strengths are proportionally limited when their total exceeds 0.86, ensuring an invertible deformation. Grid display resolution does not influence motion. Test particles do not interact or collide with one another; they stop at the frame and simulations are limited to 60 simulated seconds. Changing masses or initial velocities resets trajectories. Up to eight masses and 48 particles.

## Add a system

Create `systems/<id>.js`, then load it before `FieldLab.start()` in `index.html`. Register a definition using `FieldLab.register({id, title, format, notes, mount})`.

- `notes` is an array of [heading, paragraph] pairs.
- `mount(root, api)` populates the provided main element with an aside (parameters/presets) and work section (viewport). Scope DOM queries to root. The common shell moves its system picker into the active aside.
- Return `commands` (array of [label, callback]), `snapshot()` (versioned JSON), `load(data)` (validate before changing state), and optional `resume()` / `suspend()` lifecycle hooks. Suspend ongoing animations when inactive.
- `api.download(name,data,mime)` and `api.notify(message)` supply common file and status handling. The host chooses the right system based on the project's format.

No server, dependencies, separate manifest or persistent model storage. Open index.html directly for local use; Testlab injects its shared shell and release label on deployment. DXF files contain unitless sampled polylines, not NURBS.
