# GP5 working rules

## Project memory

Browser use is opt-in: use/control/open the Codex browser or another browser only when the user explicitly asks (29 October 2026, token-cost preference). Do not launch it automatically for development, reference review, screenshots, release checks or acceptance. Use code inspection and appropriate tests/builds by default; record browser/visual checks as not done when not requested. This overrides earlier automatic browser/screenshot guidance, including SVG_AUTHORING.md renderer preferences. Keep UI additions minimal, contextual and organized; avoid duplicate controls.

Before work read `logs/README.md`, `logs/status.md`, `logs/roadmap.md`, and relevant decisions/sessions. Verify implementation against code. Keep meaningful discussion, decisions, findings, evidence, status and handoffs in `logs/`; distinguish agreed scope from suggestions and historical checks from current results. Follow `logs/README.md` for timestamp naming and screenshots after substantial development runs or meaningful UI checkpoints, not every prompt (user clarification, 28 October 2026). Save new disposable test output in ignored `test-artifacts/`, not legacy `output/`. Existing historical files and colocated test source need not be renamed. The TA design-system guidance is outside this adoption. Current user decisions and this project's publishing policy take precedence over generic guide defaults.

## Git and publishing

The local repository is the source of truth. Develop on separate `dev/<feature>` branches, then merge tested development cycles into `main-local`. Source, development branches, and source history must stay local. Never push source branches, tags, `--all`, or `--mirror` to GitHub.

`main` is an independent publishing branch containing only the explicit runtime allowlist (hosted HTML, manifest, worker, update client, six icon assets and .nojekyll), without source ancestors. Stay on `main-local`, run `npm run prepare:release` to test/build and update the local publishing branch, then inspect `git ls-tree -r --name-only main`. Only `git push origin main` publishes, and only when the user requests a release. Never merge `main-local` into `main` or check out `main` for source development. The local pre-push hook rejects source pushes and unexpected files anywhere in publishing history. Preserve the local standalone `dist/graphic-pad.html`; it is excluded from the public PWA.

## Choose the workflow

For creating or editing SVG artwork/documents, follow [SVG_AUTHORING.md](SVG_AUTHORING.md). Edit the SVG file directly and verify it visually using the easiest available renderer, preferably the built-in Codex browser. Launching GP5, exercising editor interactions, and running application tests/builds are not required for document-only work.

For developing GP5 application code, follow the application guidance below. The SVG preservation and native geometry rules apply to both workflows.

The authoritative document is ordinary SVG XML. Do not replace it with scene JSON or reduce imported SVG to a private item model. Preserve unrelated nodes, namespaces, definitions, styles, IDs, and references during edits.

User requirement: keep geometry and actual rendering/functionality native, vanilla SVG as much as possible. The user explicitly permits minor, disposable application settings metadata (3 October 2026). Grid, palette, default font, and interaction preferences may live in standard SVG metadata with GP5 semantics; losing or clearing them must only reset preferences, never damage artwork. No further approval is needed for this settings scope. Explain and obtain a user decision before introducing nonnative geometry or meaningful rendering semantics. The user selected standard named view elements as independent export regions; document order defines page order. Moving a frame must not move artwork.

Keep editor state and decorations outside saved artwork. Preserve active content in editable source while preventing execution in the editor. Static exports may strip scripts/events and must disclose conversion limits.

Modules: document.ts owns source preservation and views; geometry.ts coordinate transforms; main.ts editor interaction/UI; files.ts guarded disk writes; export.ts output conversion. Keep the single portable HTML build working.

UI guidance: use Lucide icons, compact spacing and small radii. Figma, tldraw and Janvas are interaction references. Keep a single Document settings entry and remove duplicate actions. Drawing tools expose their remembered settings immediately; click an already-active grouped tool button to toggle variants. HSL is the default paint format. Geometry controls show integer units, exclude stroke/marker bounds, and step by grid spacing. Prefer native geometry mutation over transforms that stretch strokes. Pressure drawing must produce ordinary SVG outlines, never a private brush renderer.

Properties use one contextual inspector with collapsible categories: core properties first, tool-specific controls after, general/object controls last. Show only applicable controls and update them on tool selection. Use consistent English labels rather than raw SVG tags or competing tool-settings panels. Useful property presets use five editable slots alongside exact-value controls; precedence is Built-in defaults (encoded) → App defaults (browser-local) → Document settings (SVG metadata). Slot edits in the inspector are document overrides; editing App defaults must not change artwork. Appearance and applicable tool settings carry forward after changes; object positions, IDs and transforms do not.

After substantive application-code changes, run npm test and npm run build. Exercise affected editor interactions in the Codex browser only when explicitly requested. For document-only SVG changes, use the validation workflow in SVG_AUTHORING.md subject to the browser opt-in rule above. Report coverage honestly; preservation does not mean every feature has a visual editor or every external application recognizes frames.

Frames are always compact text rows. Page previews belong in the separate overview grid and must be cached/lazy, never rebuilt during drawing. Panel visibility is browser UI state, separate from document undo. Image crops are native nested SVG viewports; preserve the original object ID on the viewport so references keep their geometry. Do not silently convert effects or animations.

Theme is a disposable file preference with optional promotion to the browser default. Apply it only to editor chrome and the iframe wrapper backdrop; never theme saved SVG paints, embedded images or exports. Keep the SVG rendering environment in its normal light color scheme so imported system colors retain their appearance.
