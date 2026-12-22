# Viewport Compute Lab

One editable spatial command-examples project, in ordinary TypeScript. Explore the four groups in Explorer or create commands from the left list. The Inspector edits source literals and named references; the viewport previews valid candidates. Apply commits one undoable command; cancel preserves the source. Double-click geometry with declared handles to activate a visual edit. Inputs highlight during command execution. The Source editor supports syntax highlighting.

The project contains reusable geometry/value definitions (runtime.ts and commands.ts), project-specific functions (recipes.ts), and the named design invocations (project.ts). Files are a convention, not a schema. Standard and custom function descriptors use the same editor contract. Derived results without a declared editable input are read-only. The app renders generic primitives and views, not façade-specific geometry.

Open only trusted project source. Local TypeScript is evaluated in a worker, which is not a security sandbox. The current demo is synthetic, not an exact CAD kernel.

## Run and check
From the monorepo root install dependencies, then in this app workspace:

```sh
npm test
npm run build
npm run dev -- --host 127.0.0.1 --port 4382
node test/portable-browser.mjs
```

Open project selects an ordinary project folder (Chrome/Edge with File System Access). Save folder writes and attaches the source files. Sync with folder explicitly compares the last app/disk snapshots; if both changed, choose which side to keep. Other files are not deleted. Open archive and Download project remain portable fallbacks. Save folder writes ordinary project source. In that directory, run `node run.ts` with Node 26 to evaluate it independently; this demo has no external dependencies. No 3D rendering is required for this headless result.
