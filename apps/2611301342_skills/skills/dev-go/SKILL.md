---
name: dev-go
description: Implement direct instructions, one or more tasks, or a specification; select the next eligible task if no scope is given.
---

- Determine requested scope. Read the [development standard](references/development.md), relevant tasks, full parent specifications and applicable repository guidance.
- Checkpoint existing user changes, confirm branch and delivery scope, and use the existing checkout. No extra worktrees or clones. Resume the relevant specification branch when applicable.
- Follow agreed task order and blockers. With no scope, choose the next eligible task and stop after it. For several tasks or a spec, work sequentially; skip blockers and continue within requested scope.
- Explore relevant code and establish a concise implementation approach before making changes.
- Implement the agreed scope simply. Verify proportionally against acceptance criteria and review correctness, architectural consistency and unnecessary complexity.
- Commit and push verified work, close completed tasks and update parent checklists according to the development standard. Refresh task states before continuing.
- Deliver standalone work according to repository policy. For a full specification, verify integration and respect the agreed review gate; merge and publish only as authorized, close the spec on integration and safely clean up completed branches. Do not deliver an entire spec just because a single task is complete.
- Proceed autonomously; resolve minor decisions independently. Avoid unrelated refactors, speculative features and excessive verification or reporting. Stop when requested scope is complete or genuinely blocked; report unmet criteria and remaining work.
