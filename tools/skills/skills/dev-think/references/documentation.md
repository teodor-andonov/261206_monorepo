# Documentation standard

## Knowledge model

- README.md: human introduction, setup and usage.
- AGENTS.md: essential directives and conditional navigation pointers.
- docs/ARCHITECTURE.md: intended project, including unimplemented capabilities.
- docs/GLOSSARY.md: canonical domain vocabulary.
- docs/DECISIONS.md: consequential choices and rationale.
- GitHub issues: agreed development increments, tasks and deferred work; see the development standard.
- Code and tests: actual implementation, not proof of intended design.

Create documents only when meaningful. Preserve unique knowledge, distinguish agreed intent from hypotheses and observed behaviour, and flag material discrepancies. Avoid duplicate live specifications, roadmaps and progress logs.

## Writing and retrieval

- Use concise bullets, stable headings, exact terminology and concrete references. Link instead of repeating. Remove obsolete or ineffective guidance.
- Discover headings and search terms first; read only relevant sections. Read full documents for comprehensive review or when essential context cannot otherwise be established. Do not recursively load references.
- Prefix supplementary notes and archived documents with YYMMDD_ (original date if known); exempt canonical and tool-required filenames. Repair links when moving files. Preserve historical specifications as snapshots rather than maintaining a second live tracker.
- Keep AGENTS.md short: high-frequency constraints, project-specific delivery rules and pointers that say when to read a document. Prefer deterministic checks for mechanical requirements.

## Architecture

Use the following H1 and H2 headings. WHY changes rarely; WHAT evolves with understanding; HOW is the proposed realisation, subject to evidence. Do not replace intended architecture with a description of whatever happens to be implemented.

```md
# Architecture

## WHY

## WHAT

## HOW
```

WHY: motivation, problem and foundational hypotheses. WHAT: intended concepts, functionality, workflows and scope. HOW: technical boundaries, contracts, persistence, runtime and open technical questions. Add natural subheadings; preserve the three sections even if one is initially empty.

## Glossary and decisions

Define domain terms independently of implementation, using established vocabulary. Challenge ambiguous synonyms. Keep definitions short.

```md
**Term**: Concise definition.
```

Record consequential decisions with context, choice and rationale. Use stable decision IDs; do not reuse them. Preserve relevant reasoning when superseding guidance.

```md
## D001 — Descriptive choice

Context, decision and rationale.
```

## Maintenance

Consolidate settled decisions when useful, not mechanically after every conversation or implementation task. Review affected documentation against evidence; preserve customised guidance and unrelated work. Do not invent historical decisions or verification. Keep local session state ignored and never commit logs.
