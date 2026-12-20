# Three.js Navigation Lab

An independent browser-only CAD-style viewer. The default **WebGPU** button tries WebGPU, then WebGL 2, then the CPU preview. **WebGL** skips the WebGPU attempt; **CPU** opens the software preview directly. Both hardware backends share a single Three.js renderer pipeline, scene, geometry, and materials. The status shows the actual running backend. The software preview uses flat shading at reduced resolution, caches static frames, and uses up to 2,000 simplified bounds for files above 40,000 triangles. Three.js handles graphics and basic orbit input; this app owns the camera presets, surface pivot, first-person modes, collision, interface and property inspector. Rhino files are read directly with McNeel's `rhino3dm` / openNURBS package. The app has no IFC engine or runtime network dependency.

## Try it

- **Orbit:** drag to orbit, right-drag to pan, scroll or pinch toward the cursor. Double-click a surface to set a visible pivot, or press **F** to frame the selection. **Rhino-style** swaps orbit to right-drag and pan to Shift + right-drag. The view picker animates to Isometric, Top, Front or Right; projection is selectable.
- **Walk:** choose Walk or press **2** to drop from your current position without changing heading. Drag to look, or press **L** to lock the pointer where supported. Use WASD or arrows, Shift to sprint, Space to jump, and hold C to crouch. Gravity and capsule collisions use the current mesh geometry, including small steps. Walking is capped at 60,000 triangles in this prototype.
- **Fly:** choose Fly or press **3**. WASD moves relative to view, Q/E moves down/up, and Shift boosts. There are no collisions or gravity in Fly. **1** returns to orbit. Touch movement buttons are provided for both first-person modes.
- Press **K** for commands, including **Open local Rhino .3dm**. The built-in Rhino pavilion shows object names, layers and user text. Local files stay in the browser. The viewer reads authored meshes and cached surface render meshes; it does not tessellate exact geometry, expand block references, or load curves or point clouds.

Scenes include the procedural pavilion, its authored Rhino mesh equivalent, and a 2,000-panel stress scene. FPS is animation-frame cadence; CPU timing wraps the render call, not GPU completion.

```sh
npm ci
npm test
npm run dev
npm run build
```

Vite emits `build/` with relative URLs and a folder-scoped cache worker. There is no separate PWA install identity. The synthetic Rhino fixture can be regenerated with `node src/build-fixture.mjs`.
