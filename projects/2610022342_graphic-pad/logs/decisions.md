# Decisions and clashes

Consolidated 28 October 2026 from the [listed sources](sessions/261028-2156_source-inventory.md). Dates below describe the original events; this is a reconstruction, not a claim that logs existed at the time.

## D01 — General SVG editor (2–3 October, agreed)

GP5 deliberately pivots from earlier experimental persistence formats to ordinary SVG XML as the authoritative document. Preserve unrelated nodes, IDs/references, definitions, styles, namespaces, and active source content. No reduced scene JSON or duplicate generated artwork. GP4 `.gpad` and embedded-JSON decisions belong to that earlier experiment and do not govern GP5. The corrected lineage is documented in `LESSONS.md`; early recap messages simplified it incorrectly.

## D02 — Native geometry, disposable settings (3 October, agreed)

Keep meaningful rendering and geometry native SVG. The user explicitly allowed disposable settings metadata: grid, palette, font/tool/interaction preferences, and subsequently theme; removing it must reset preferences without altering artwork. Individual values can be promoted to browser-local defaults. This resolves the initial absolute "no custom data" wording. Persistent nonnative rendering/relationships still require explanation and a user decision.

## D03 — Independent frames (2–3 October, agreed)

Root-level named `<view>` elements define export regions; document order defines page order. Moving a frame does not move artwork. `<title>` supplies names. Other editors may not recognize these views as artboards. Earlier nested-SVG frame proposals are superseded. Native nested SVG remains appropriate for image/text clipping; that is a different purpose.

## D04 — Compact floating interaction (3 October, agreed)

Retain the existing project-specific minimal floating interface and contextual properties. Active grouped tools open/close variants on **click-again**, replacing the earlier double-click choice. Tool order: Select, Hand, Pen/Freehand, Eraser, Text, Shape, Image, Line/Arrow, Match, Frame. Matching copies compatible appearance without geometry. Erasing removes whole objects, not path fragments. No hierarchical artwork Layers panel was agreed in that polish pass.

## D05 — Frames text list plus separate overview (3 October, agreed)

Frames always use compact text rows. A separate page grid provides adjustable cached/lazy previews. This explicitly supersedes the proposed preview/text switch in the original polish plan. Panel visibility is browser UI state, outside artwork history.

## D06 — Geometry, text, images, themes (3 October, agreed)

Displayed bounds use whole SVG units, exclude strokes/markers, and step by grid spacing. Native curve/rotation/crop values may retain precision. Resize geometry without stretching strokes where supported. Text uses native text/tspan and explicit line breaks; optional clipping frames do not auto-wrap or stretch text. Image crop placement uses nested SVG viewports and preserves original IDs/references; unsupported effects must not be silently converted. Theme changes editor chrome/backdrop only, never saved artwork paints.

## D07 — SVG authoring and app development are separate (3 October, agreed)

For SVG document work, edit the actual XML and verify with the easiest safe renderer; launching GP5 or running its application suite is unnecessary. App changes require relevant tests/build and affected editor checks. A picker-automation timeout in the document trial was not established as an app defect. `SVG_AUTHORING.md` is the operational source.

## D08 — Local source, public runtime only (28 October, agreed)

Develop on `dev/<feature>`, merge good cycles into local `main-local`. Source, development branches, logs, and source history stay local. Prepare six allowed runtime files on independent `main`; explicit `git push origin main` publishes. No source ancestors, source branches, or tags on GitHub. Portable HTML stays a local build artifact. Public name is exactly `261028_gaphic-pad`, including the requested spelling.

This consciously differs from TA Guides' general source-on-GitHub, PR/squash-merge, custom Actions workflow. The project-specific decision prevails. GitHub Pages deploys the root of runtime `main`; do not silently migrate release policy. Generated JavaScript is public because the browser executes it. Logs are committed locally and excluded from publication.

## D09 — Consolidate first; V01 scope is open (28 October, agreed)

Apply TA repository memory conventions, excluding its design-system material. Review the Graphic Pad project discussions/files rather than collecting all Codex chats. Consolidate decisions/evidence before roadmap planning. V01 is a proposed release name, not approved scope or a deadline. Agent recommendations about next features are proposals, not user decisions.

## D10 — Broad next update, desktop first (28 October, agreed direction)

The user explicitly chose all three workflows, a big update across the app, and desktop mouse/keyboard. Priorities are everyday usefulness, correctness, responsiveness, smoothness, and intuitive interaction. This supersedes the agent's one-workflow recommendation. [Detailed checkpoint plan](next-update.md) records the proposed implementation, with no deployment or V01 release inferred. Restoring contextual path/node editing remains a specific question because its previous removal was explicit.

## D11 — Implement Everyday Design, including contextual paths (28 October, agreed)

After the detailed plan and recommendation to include proper contextual path editing, the user replied “ok sounds good / let's roll”. This authorizes local implementation of the update and is treated as acceptance of the recommended path editor, superseding the rough-tool hide decision for this replacement. It does not authorize publishing. The planning branch was merged locally, and implementation proceeded on `dev/everyday-foundation`; browser-dependent acceptance remains open. Native SVG text wrapping and gradients follow the approved ordinary-SVG plan, with no private layout/rendering schema.

## Clash register

## D12 — Screenshot cadence follows substantial runs (28 October, agreed)

The user clarified that screenshots are generally sufficient after each substantial run; they are not needed all the time. Use representative captures at substantial development runs/meaningful UI checkpoints, with extra affected states when useful. This supersedes the imported TA Guides per-visual-prompt cadence locally. Keep timestamped actual rendered evidence and session links; do not substitute old screenshots or claim successful capture when blocked. The central TA Guides repo has not been edited by this clarification.

## Clash register

| Clash | Disposition |
| --- | --- |
| Brief says double-click; later chat/code says click-again | Correct the stale brief wording; retain history here under D04. |
| Early notes say frame representation unresolved | Named views are agreed (D03); label the old proposal as superseded. |
| Original polish plan specifies preview/text panel modes | Explicit user steering replaced it with D05. |
| Plan says all five stages implemented and node editing checked | Prototype coverage, not release completion. Node editing was subsequently hidden; underlying code does not make it a current UI capability. |
| GP4 native format, autosave, connectors, wrapping, presentation, and rc versions appear in earlier discussions | Historical GP4 scope. Do not inherit those claims/features into GP5. |
| Earlier agent roadmap recommends restoring node tools and prioritizing features | Unagreed candidates. No implementation until prioritization is agreed. |
| “Improve stroke/effect bounds” versus geometric sizing excludes strokes | Unresolved product detail: selection/export visual extents may differ from geometry fields. Preserve D06; do not silently change numeric sizing. |
| GP5 name, package `0.1.0`, possible V01, old GP4 `1.0.0-rc.2` | Distinct identifiers. V01 naming/version policy remains open. |
| Guide recommends source PRs/Actions; user requires runtime-only GitHub | Explicit project exception D08; current publishing remains unchanged. |
| Old screenshots/tests versus current verification | Preserve original provenance; do not treat old or simulated checks as new browser acceptance. |

No user decision is needed to correct stale wording where later instructions are explicit. The remaining product questions belong in the upcoming V01 planning discussion.

## D13 — Merge local cycle and plan a good pen (29 October, agreed direction)

The user explicitly requested “ok lets merge then / then lets make a plan for next version / i think we need a good pen too”. This authorizes the local Everyday Design merge despite remaining broad acceptance checks; those checks carry forward and are not marked complete. `dev/everyday-foundation` merged into `main-local` as `57e1352`. No public release or source push is authorized. The next-version plan must prioritise a good pen; the [Pen and Flow draft](pen-and-flow.md) recommends precise Bézier construction plus freehand refinement. Its detailed feature list, modifiers, version and timing remain proposals pending feedback.

## D14 — Implement Pen and Flow; wrap and publish (29 October, agreed)

After the plan, the user instructed “go go”, authorizing its implementation. During development the user asked to limit further token use, wrap the exercise and “push after all planned updates are done”. Complete the implemented cycle's fixes/checks, merge locally and publish only the six allowed runtime files via `git push origin main`. This release authorization supersedes D13's earlier no-release state; source/history still stay local. Unperformed hardware/platform qualification must stay explicit, not be marked passed. No additional feature expansion, new package naming, or 3D/private geometry semantics is inferred.

## D15 — Browser only on request; minimal UI and editable-slot direction (29 October)

The user explicitly restricted browser use to when they ask because of token cost. This overrides automatic browser checks and screenshot capture; use code/tests/builds by default and label unrequested visual checks not done. Updated AGENTS.md and logs guidance to persist this preference.

The user highlighted Spetchpad's exact-value inputs plus three editable/defaulted slots each for colour, opacity and thickness, and requested minimal, well-organized UI as capabilities grow. Current GP5 has Freehand (B) and three fixed quick presets per property; preset slots themselves are not editable. Treat editable slots as the next design direction, with a compact contextual arrangement and no duplicated settings panel. Detailed editing gesture/persistence design and implementation have not been agreed or started in this discussion.

## D16 — Unified contextual properties and five-slot hierarchy (29 October, user requirements)

The user requested unified, consistently named UI; one properties system rather than separate pen settings; collapsible categories with important/core controls first, tool-specific controls after and generic controls last; only applicable properties; and properties updating when the tool is picked. Their refined slot direction is general-purpose with approximately five slots per useful property, replacing the generated palette controls. Encoded defaults, browser-editable defaults and file overrides form separate tiers. The implementation names those Built-in defaults, App defaults and Document settings. Slot edits in the inspector are saved in document metadata; App defaults are edited explicitly through settings. Appearance and relevant tool values apply to selected artwork and carry forward to new objects, including compatible other tools; positions, IDs and transforms are deliberately not sticky.

Local implementation uses native details/summary categories and a five-value edit form per slot set, replacing the separate paint palette and pen settings popover. The user's browser opt-in rule remains in force; no browser or fresh screenshot is authorized merely by requesting this UI refactor. No new publication was requested in this turn.
