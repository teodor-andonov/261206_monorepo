# Decisions

Consequential decisions and their rationale, maintained while relevant. Search headings to discover relevant records; Git preserves superseded history.

## D001 — One architecture document

Use WHY, WHAT and HOW in one document to connect motivation, intent and proposed realisation without overlapping files; retrieve by heading.

## D002 — Self-contained stages

Originally used approximately 150k context tokens as a rough sizing guide for stages. Superseded by D007: coherent, verifiable tasks with genuine dependencies.

## D003 — Manual workflows and explicit installation

Use manual invocation and global installation by default. Avoid automatic remote checks or skill execution during ordinary coding work.

## D004 — Local recap state

Session checkpoints are local to the project and ignored by Git; no transcripts in shared docs.

## D005 — Record settled design immediately

Capture approved vocabulary and consequential rationale once a coherent set of decisions is agreed; avoid editing docs after each individual decision. Keep unapproved proposals distinct.

## D006 — Three adaptive workflows (2026-12-09)

Replace dev-spec, stage-based dev-go, dev-recap and update-docs with dev-think, dev-go and dev-workspace. Formal specs are optional; execution scope determines stopping; workspace improvements require agreement. No dedicated Goal Mode variant.

## D007 — GitHub issue-body workflow (2026-12-09)

Use spec, task, discussion and wishlist labels, textual dependencies and ordered parent checklists across clients. Keep historical Markdown specs but no duplicate live tracker. Prefer small coherent slices and proportionate checks.

## D008 — Existing checkouts and specification branches (2026-12-09)

Sequential development needs no extra worktrees. Checkpoint existing user changes separately, reuse one branch per spec per affected repo, and merge/publish only after integrated verification. Close tasks on verified committed work; close specs on delivery.

## D009 — Separate standards and retrospective evidence (2026-12-09)

Separate documentation and development conventions. Workspace reviews retrieve current guidance, consider conversations, code, tracker and available session evidence, then propose improvements before editing. Preserve local session tooling and privacy.

## D010 - Fresh sessions for automated spec tasks (2026-12-19)

Use a deterministic local queue to start fresh Codex sessions with only the numbered dev-go task prompt. Keep one existing checkout and branch, use explicit skill invocation to start the whole queue, let the initial task pick up existing edits, and leave integration and spec delivery separate.

## D011 - One living specification per delivery branch (2026-12-24)

Decouple issue titles from timestamped branch names; use concise titles and repository-specific app IDs. Extend the same parent spec during review while the branch is open instead of creating parallel planning documents. Keep the agreed ordered task checklist in the spec, matching the deterministic queue's heading. The PR links the spec and records actual verification/review, not a second checklist. Existing historical specs remain intact.
