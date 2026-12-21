# 2026-10-16 — Local Git workflow and old-branch cleanup

The user confirmed: work locally with Git during development; push a major development branch at the release/merge checkpoint, with approved merges into `main` publishing the website. An earlier push may be performed only on explicit request. Pushing the dev branch itself does not deploy. Local-only commits and ignored data need separate backups.

The user explicitly authorised deleting older development branches while retaining the V1 and V2 development branches. This supersedes the earlier blanket branch-retention rule for this cleanup only. Kept `main`, V1 `feature/m8-advanced-editor`, V2 `feature/v2-unified-studio`, and active `feature/v3`. All four have local branch references and remote counterparts.

Checked that none of the deletion targets had an open PR, saved a recoverable local Git bundle at `backups/before-branch-cleanup-20261016.bundle`, then deleted these three remote branches atomically and pruned their local remote-tracking references:

- `feature/card-item-dom-refactor` — `f711a792c5ba5a8762e1cea9a79f0539919667e7`
- `feature/m8-grid-canvas` — `a1d50b1b6b73cdb61d4ea2a1f38b23d48d9a6696`
- `feature/m8-grid-canvas-controls` — `96c2c2df0407648347b496ef9089ce217c608639`

Verified that the remote contains exactly the four retained branches. No main-branch changes or deployment occurred. Updated agent rules and the living roadmap. This documentation commit stays **local on `feature/v3`** under the newly agreed workflow; no routine push follows it. No product changes or test rerun were needed; `git diff --check` passed.
