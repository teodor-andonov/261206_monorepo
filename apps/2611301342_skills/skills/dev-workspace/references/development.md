# Development standard

## Choose scope

Use the simplest agreed delivery format: direct change, one task, several tasks, or a specification with tasks. Collaborative exploration may end without implementation. Do not publish a spec or start coding without agreement. Follow repository-specific delivery and privacy constraints; surface conflicts rather than silently mixing workflows.

## GitHub issues

Use one canonical category label: spec, task, discussion, wishlist. Task includes features, fixes and refactoring. Use textual relationships consistently across clients, not native issue types, sub-issues, blockers, Projects or milestones.

Use a concise, stable issue title without a date/time prefix. Where the repository uses permanent app IDs, include the target IDs in brackets, e.g. `[0040] Short title` or `[0008, 0032] Short title`; do not repeat the app name. Prefix new tasks belonging to a specification with `[spec#N]` before the app IDs, e.g. `[spec#242] [0040] Loft ordered sections` or `[spec#242] Improve shared tooling` for repository-wide work. For cross-repository tasks, qualify the parent in the body with `owner/repo#N`. Standalone tasks and specs omit the parent-spec prefix; leave historical titles unchanged.

Keep one living parent specification per coherent delivery cycle and active delivery branch (one primary parent for cross-repo delivery). Default to a single spec for the agreed outcome, even if it requires several implementation sessions, milestones or rounds of review. Organize these as ordered tasks rather than separate specs. Split into separate specs only when independent integration or release, a consequential go/no-go decision, or a genuinely distinct deliverable warrants it. Check for the existing spec before filing another; append newly agreed work until integration. Include objective, scope/exclusions, agreed definition, affected apps/paths, references, actual delivery branch and PR (add when created), and exactly one `## Ordered tasks` section with numeric Markdown checklist lines such as `- [ ] #123 — Short title`. Tasks live in repositories they modify. The spec is the source of truth for decisions, scope, ordered tasks and acceptance; the PR links the spec, records actual changes/verification and hosts code review. Avoid duplicate live checklists; keep historical specs as checkpoints without retroactively renaming or rewriting them.

A task contains:
- `Part of #N` when applicable.
- Objective, requirements and relevant references.
- Short, observable acceptance criteria.
- `## Blocked by` with genuine prerequisites or `None.`

Qualify cross-repository references as owner/repo#N. Discussion and wishlist issues may use Originated from references; they are not executable work. Prefer coherent, independently verifiable slices; order prerequisites before dependants. For wide migrations, expand, migrate, then remove superseded paths.

Prefer fewer, substantial, coherent tasks over many small issues. Size each task as a meaningful unit of autonomous agent execution, with approximately 150k tokens of total work as a rough reference, not a requirement. Bundle related changes that share implementation context or verification. Treat smaller requirements as acceptance criteria or internal implementation steps. Split work when complexity, technical risk, context limits, genuine dependencies or distinct deliverable outcomes justify it. Prefer end-to-end vertical slices over separation by application layer.

Follow the parent checklist order within a spec; otherwise select the lowest-numbered eligible task. Verify blockers are closed and any required changes available in the working branches. Skip blocked tasks; never treat missing or inaccessible evidence as completion. Refresh issue states after each task.

## Git and delivery

- Use the existing local checkout; no extra worktrees or clones for individual tasks. If no local checkout is available, use authorised repository tools rather than creating an unnecessary checkout.
- At implementation start, checkpoint existing uncommitted user changes separately on their current branch, without detailed review or modification. Make a quick safety check for secrets, unintended sensitive files and disposable/generated artifacts; exclude them. Preserve uncommitted files that cannot safely be checkpointed and stop if they prevent safe switching. Do not automatically discard or stash user changes. Preserve checkpoint commits when switching branches; integrate them into delivery only when appropriate.
- Confirm the current branch, intended remote and target before pushing. Do not push unrelated changes or user checkpoints outside the agreed delivery scope.
- For a specification, create or resume one persistent branch per affected repo, named `spec/YYMMDD-HHmm_short-title`. Use the same name across repos, and one draft PR per repo. Reuse the branch and living spec for sequential tasks, sessions and agreed review iterations. Do not rename an active branch merely because the spec scope grows.
- Implement and verify each task, commit and push the focused change to its specification branch, then close the task and update its parent checklist. Reference the issue in commits/PRs without relying on auto-close before delivery. A closed task means verified implementation is committed and available on its intended branch; a closed spec means integrated delivery.
- When all spec tasks are verified, check the combined workflow. Reopen relevant tasks if integration reveals a problem. Honor explicit user review and deployment requirements; mark PRs ready, merge in dependency-compatible order and publish only where authorized. Close the spec only after delivery is confirmed. Return existing local checkouts to main and remove completed branches only after verifying no unique work will be lost (including after squash merges).
- Standalone tasks and direct changes follow repository delivery policy; do not merge or publish an unrelated active specification. Multiple explicitly requested tasks do not imply authorisation to finish an entire spec.
- For cross-repo work, use corresponding existing checkouts and branches; verify integration together before merging. No universal package distribution or orchestration machinery.

## Implementation and verification

Read the full relevant task and parent spec, then only necessary repository guidance and source. Prepare a concise implementation approach; use the simplest coherent solution. Preserve working behaviour and unrelated changes. Resolve minor decisions independently; stop only on consequential unresolved decisions or actual blockers.

Verify proportionally against observable acceptance criteria: focused checks and a representative real workflow, including a browser check for meaningful UI changes where possible. Review correctness, architecture and scope. No mandatory TDD, exhaustive tests, screenshots or lengthy reports. Honour explicit repository-required checks. Report actual limitations and leave unmet tasks open. Do not make broad documentation rewrites during implementation.
