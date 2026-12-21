# Graphic Pad project memory

Start with [status](status.md), [roadmap](roadmap.md), and relevant [decisions](decisions.md). Code establishes implementation; these records preserve intent, reasoning, evidence, and uncertainty.

The next-version draft is [Pen and Flow](pen-and-flow.md). [Everyday Design](next-update.md) records the merged development cycle and its remaining acceptance work.

| Location | Purpose |
| --- | --- |
| `status.md` | Current baseline, blockers, next action |
| `roadmap.md` | Agreed work and explicitly uncommitted candidates |
| `decisions.md` | Decisions, scope, rationale, and superseded alternatives |
| `knowledge.md` | Architecture, capabilities, limitations, unresolved questions |
| `sessions/` | Dated discussion, work, checks, and handoffs |
| `visuals/` | Curated screenshots and visual/export evidence |

Use `YYMMDD-HHmm_short-description.ext` for new session records, screenshots, reports, and other generated records. Use the original creation time in the project-local timezone, Europe/London; do not retimestamp historical assets when copying them. Living trackers and normal source/config filenames keep their conventional names.

Browser use is opt-in from 29 October: only open/control a browser when the user explicitly asks, to limit token cost. Do not launch it to satisfy screenshots or visual acceptance automatically. When a browser review is explicitly requested, save representative screenshots of substantial runs/meaningful checkpoints in `visuals/` and link them from the session note. Otherwise record browser/visual validation as not done (not requested). This supersedes the prior automatic capture/browser cadence and TA's per-visual-prompt default. Old screenshots and mockups do not establish current behavior. Documentation-only work does not require launching the app.

Put new disposable test output under ignored `test-artifacts/`. Existing `output/` is retained for historical links; do not use it for new work. Existing colocated `src/*.test.ts` remain test source. Curate useful evidence into `visuals/`; preserve provenance and distinguish screenshots from rendered PDF pages and reference images.

During work, update meaningful decisions, progress, findings, and coverage. End with a concise session handoff and current status. Mark work done only with evidence; historical reports are not fresh verification. Do not manufacture earlier sessions or infer approval from an agent suggestion.

## Sources and precedence

Consolidated from the Graphic Pad discussions and local files listed in the [source inventory](sessions/261028-2156_source-inventory.md). Historic files remain in place. Current explicit user decisions take precedence over older proposals. The living logs index current state; `BRIEF.md`, `PLAN.md`, `LESSONS.md`, `COMMENT_AUDIT.md`, and `VERIFICATION.md` preserve the detailed development history. `SVG_AUTHORING.md` remains the operational guide for SVG document work.

Adapted from [TA Guides project memory](https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/repositories/agent-project-memory.md) and its [repository template](https://github.com/teodor-andonov/261027_ta-guides/tree/main/templates/repository). Design-system guidance was excluded. The generic GitHub PR/Actions/squash-merge workflow is superseded here by the explicit local-source/runtime-only publishing decision; see D08 in [decisions](decisions.md).
