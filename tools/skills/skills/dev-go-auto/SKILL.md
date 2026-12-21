---
name: dev-go-auto
description: Run all remaining tasks in a local GitHub spec sequentially, one fresh Codex CLI session per task. Invoke explicitly with a spec issue number.
---

`$dev-go-auto #109` starts the ordered queue on the spec's existing checkout. Run the [bundled PowerShell queue](scripts/Invoke-DevGoQueue.ps1) using `pwsh -NoProfile -File <absolute-script-path> -Spec 109`. Don't code or spawn workers in the launch thread, and don't pass its history. A requested cap such as “max 2 issues” maps to `-MaxIssues 2`; otherwise run all remaining tasks. No preview or extra confirmation flag.

- Use the current `spec/` or `dev/` branch and the GitHub `origin`. The spec needs a same-repository `## Ordered tasks` checklist. The queue uses actual issue state, not checkbox ticks.
- Pass exactly `$dev-go #<task-number>` to each fresh session. Start the first open task in place even if there are existing edits; `dev-go` handles preserving/checkpointing those edits. The launcher never stashes, resets, commits, or removes files. Before advancing, require a clean checkout, a pushed commit on that branch, and a completed issue. Stop on a blocker, failed turn, usage limit, or unverifiable completion; report the stop. Never merge, publish, or close the parent spec.
- Requires PowerShell 7, Git, authenticated GitHub CLI (`gh auth login`), a signed-in Codex CLI and installed `dev-go`. If Codex isn't on PATH, pass a verified `-CodexCommand` path. The worker uses a workspace sandbox with network access for GitHub. Do not change global settings, bypass sandboxing, install prerequisites, or fall back to inline implementation.
