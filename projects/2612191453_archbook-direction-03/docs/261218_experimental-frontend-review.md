# Experimental frontend review

Run `npm ci`, then `npm run dev`. Open the printed localhost URL in desktop Chromium or Edge. Use **Copy curved facade** to start with the real sample or **New project** to register a Model and a Compute in an empty folder. Use Ctrl+K or Command+K for commands. Activate a Model, View or Canvas from its inspector to open the representation.

## Design

The frontend uses the official shadcn/ui Base UI Nova preset with neutral tokens, generated components, Tailwind and Lucide React. Dialog focus handling, tabs and common controls come from the installed components. The Object explorer, Compute form, Elements table and representation controls compose those primitives around project operations. [shadcn/ui Vite setup](https://ui.shadcn.com/docs/installation/vite)

The [UI catalogue](../ui-catalogue.html) imports the production primitives and command palette. Project actions and statuses use Button, Badge and Alert. Forms use Field, Input, Checkbox and Native Select. Native Select preserves platform keyboard and form behavior for Object, file and property choices. Dialog handles creation and registration. Alert Dialog handles evaluation consent and draft discard. The command palette composes Dialog with the Base UI Combobox, including its keyboard navigation and selection. Project disclosure uses Collapsible and Tabs. The Elements table uses the registry Table and adds Archbook selection and reference navigation. [Base UI registry components](https://ui.shadcn.com/docs/components/base/select)

Archbook owns the project tree hierarchy, ordered Compute participation, saved and temporary View state, Element selection, CodeMirror editor, Three.js viewport and Canvas rendering. Those interactions compose registry controls around project-specific behavior. File and directory permissions use the browser picker. The colour field uses a registry Input with the platform colour picker. Workspace layout uses the neutral preset and responsive Tailwind composition.

Project source and accepted evaluations live in the project session. React holds interaction state such as the inspected Object, active representation and current selection. Changing selection updates Three.js highlights independently of record geometry. A View setting goes through the same validated manifest draft and Save flow as Compute configuration. The rendering adapter reads accepted display buffers and owns the viewport lifecycle. Native exports run in the worker. Visual exports use the browser rendering adapter.

The engine contract can be used without mounting React. The direct test supplies files and a transport in-process and compares the client inspection with the file-request operation. Browser folder permissions, monitoring, locking, worker transport and rendering remain host responsibilities. Strict TypeScript covers the app, domain, workers, CAD adapters, rendering, build tooling and tests. External CAD, Rhino and compiler JavaScript and WASM are supplied by dependencies. The release build generates the service worker. Project Compute scripts are loaded and validated at runtime, including legacy JavaScript in private projects and archived studies.

## Verification

Run `npm run typecheck` and `npm test`. Run `npm run build`, start `npm run preview`, and run `npm run verify:browser`. The browser verifier uses temporary browser-managed folders to exercise the filesystem adapter and production Worker/WASM path. Pass `-- --offline` to the npm script to disconnect after service-worker provisioning. Run `node scripts/verify-compute-controls.ts` against preview to check the schema controls, validation and saved values on reopen. [Bundle measurements and offline results](261219_bundle-offline-verification.md)

The integrated workflow creates and saves a blank project's Model and Compute, reopens the folder, inspects the curved facade, picks viewport geometry, edits and saves a View, and displays a generated Canvas. It reads back exact STEP and 3DM outputs, checks PDF dimensions and PNG format, and exercises inspection, evaluation and exports through file requests. A Compute parameter draft changes the panel count before Save. A code error retains the previous results, and an external edit produces a Save conflict that can be resolved by reloading.

For a local private smoke check, run `node scripts/verify-private-project.ts projects/4393_01` against preview. The script reads the local source into a temporary browser folder and checks an evaluated Model, a saved View and a generated Canvas. Distribution verification checks the build tree and service-worker inventory for private project and fixture paths.

## Review limits

Collapsible project navigation and one active representation replace docking and configurable toolbars. Compute relationships appear alongside the inspector and ordered participation. Collections and tables have schema-driven editors, and View camera vectors and Object groups have dedicated controls. CodeMirror remains available for advanced source edits. Geometry and selection have targeted checks. Startup timings cover one local Chromium environment. Private-project verification samples one Model, one View and one Canvas.

The draft PR is for hands-on comparison and disposition of the experiment. The baseline on `main` and the private project sources are unchanged.
