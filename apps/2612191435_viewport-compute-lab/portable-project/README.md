# Executable command examples
Run with Node.js 26: `node run.ts` or `npm run run` in this directory. No install or browser globals are required. Shared types and geometry helpers live in core.ts, public and custom design functions in commands.ts, and design invocations in project.ts. These are ordinary local modules. Only run trusted source.

## Rhino reference (optional)
Reference 3DM copies original bytes into assets/<name>.3dm and stores explicit GUIDs in project.ts. Lab coordinates are metres, Z-up. Refresh Rhino reference replaces only the project copy, retaining GUID addresses and reporting removed objects. Original native geometry stays in the 3DM. Points, polylines and meshes preview directly; other curves are sampled, B-reps use existing render meshes or sampled edges, standalone surfaces are sampled. Unavailable previews are flagged.
For a folder containing 3DM assets install only the optional codec first: npm install --no-save rhino3dm@8.35.0, then node run.ts. No codec installation is necessary for ordinary projects. Never run untrusted project source.
