# Penbook — Agent instructions

## Docs

- [PROTOTYPE 02](docs/PENBOOK_PROTOTYPE_02.md) defines current implementation scope and acceptance. Follow its limited reading policy. Consult only relevant excerpts of the founding documents when needed.
- [ARCHITECTURE](docs/PENBOOK_ARCHITECTURE.md) records the living system definition and decision status.
- [VISION](docs/PENBOOK_VISION.md) records durable product intent and non-goals. Read it when requested for high-level work or scoping.
- Use `docs/YYMMDD_*.md` for working plans and other transient notes.


## Notes

- Penbook is experimental personal app for now, not a production software.
- All current documents are disposable test material. Refactor, replace schemas and break compatibility when useful; no migrations or legacy workarounds until explicitly requested. Maintain a format identifier and document the current schema.

- Extend the standalone Penbook repository in place. Do not inspect or change Testlab, the A/B experiments, or unrelated repositories.
- No need to read other references such as chats, my github repos or else unless asked.

- Work through major scope and design choices with the user, explain practical trade-offs, and settle prototype plans together before implementing them.
- When the user asks about software or development, assume no prior knowledge, explain terms in plain language, and walk through a concrete example.
- At the start of work, commit any existing uncommitted changes. Commit completed work at the end, with intermediate commits for substantial steps as useful.
- Update agreed architecture only when the decision is actually made.
- Report blockers, compromises, deviations and evidence for the next prototype.
- Define the next prototype adaptively after evaluation, not via a fixed roadmap.

- Keep the deployed PWA manifest ID stable and unique to this app's Pages path; scope the worker and namespace caches/storage. Never use an origin-root ID for a subdirectory app.
