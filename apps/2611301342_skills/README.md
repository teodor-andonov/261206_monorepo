# Skills

Four manually invoked workflows for agent-assisted development.

| Skill | Purpose |
| --- | --- |
| [dev-think](skills/dev-think/SKILL.md) | Explore and define application or project work together. |
| [dev-go](skills/dev-go/SKILL.md) | Implement direct instructions, tasks or a specification sequentially. |
| [dev-go-auto](skills/dev-go-auto/SKILL.md) | Run a local spec queue, one fresh dev-go session per task. |
| [dev-workspace](skills/dev-workspace/SKILL.md) | Review and improve documentation, guidance, tools, skills and workflows. |

## Install and update

Use Node.js, npm, and the [Skills CLI](https://github.com/vercel-labs/skills). The public monorepo is the maintained source.

Install for Codex across projects:

```sh
npx skills add https://github.com/teodor-andonov/261206_monorepo/tree/main/apps/2611301342_skills/skills -g -a codex
npx skills list -g -a codex
npx skills update -g
```

To install from this checkout, run `npx skills add ./apps/2611301342_skills/skills -g -a codex` from the monorepo root. The CLI installs global skills into `~/.agents/skills`.

To install for one project, run the add command in that project without `-g`. Use `npx skills list -a codex` and `npx skills update -p` in that project.

For installs from the old Skills repository, run the new add command in the same scope. If the CLI keeps the previous source, remove only the four listed skills from that scope and add them again from the monorepo. Future updates use the recorded monorepo source.

## Use

- $dev-think: explore, brainstorm, resolve decisions and optionally publish agreed work.
- $dev-go #3: implement one task; pass several task references, a spec reference or direct instructions for other scopes. Without scope, select one eligible task.
- $dev-go-auto #109: run the remaining tasks on the current spec branch, one fresh Codex session per task. Optionally say “max 2 issues” to cap this run. Requires PowerShell 7, GitHub CLI and Codex CLI.
- $dev-workspace: investigate available evidence and agree improvements to the development environment.

See [documentation](docs/documentation.md) and [development](docs/development.md) standards. Local session analysis requires Python 3.10+; see [session adapter](skills/dev-workspace/references/local-sessions.md). No transcript uploads.

## Develop

Edit the canonical standards, regenerate packaged references and verify:

```sh
python scripts/sync_standard.py
python -m unittest discover -s tests -v
pwsh -NoProfile -File tests/test_dev_go_auto.ps1
```

Inspired by [Matt Pocock's skills](https://github.com/mattpocock/skills), particularly collaborative grilling, specifications, vertical slices, implementation and retrospective review. Not a fork or runtime dependency. Packaging follows [Agent Skills](https://agentskills.io/specification).

Imported from `teodor-andonov/261130_skills` at `96e20a6ca6a0cc1e65db887a611019b11f08af59`.
