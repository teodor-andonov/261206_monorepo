# Repository documentation standard

## Knowledge model

- README.md: human introduction, setup and usage.
- AGENTS.md: minimal actionable directives and conditional context pointers. Group under natural project-specific headings; no mandatory heading structure. Aim for 150–350 tokens where practical, not a cap.
- docs/ARCHITECTURE.md: complete theoretical project, including unimplemented capabilities.
- docs/GLOSSARY.md: canonical domain vocabulary.
- docs/DECISIONS.md: consequential choices and rationale, one searchable file by default.
- docs/specs/NNN-slug.md: bounded development increments, stages, acceptance and evaluation.
- docs/dev-recap.json: optional machine-maintained local session checkpoints, ignored by Git.
- Code and tests: actual implementation; not proof of intended design.

Create documents when meaningful, not to fill a tree. Preserve empty WHY/WHAT/HOW sections once architecture exists. No mandatory roadmap, backlog, changelog, separate implementation plan, ticket files or session summaries. Add auxiliary references only for a distinct purpose or meaningful retrieval benefit.

## Writing and retrieval

- Prefix supplementary repository documents and notes with `YYMMDD_` (e.g. `261130_geometry-notes.md`), including those in `docs/archive/`. Use the original document date when known, otherwise the migration/creation date; keep that prefix on subsequent edits. Exempt the standard entry points (`README.md`, `AGENTS.md`), canonical documents (`ARCHITECTURE.md`, `GLOSSARY.md`, `DECISIONS.md`, `dev-recap.json`, numbered specifications), skill/package-defined filenames and other required conventional filenames. Preserve references when renaming.

- Default to short, independently meaningful bullets; use prose for nuanced motivation/rationale, tables or diagrams for relationships, code for precise contracts.
- Use stable descriptive headings, co-locate constraints and caveats, link rather than repeat. Delete filler and rules that do not change behaviour. Prefer deterministic checks to repeated instructions.
- Discover headings and line ranges first (e.g. rg -n '^#{1,6} ' docs/ARCHITECTURE.md); ignore fenced examples. Read only relevant ranges up to the next equal/higher heading. For glossary definitions and decision headings, search terms first. Never load full conceptual documents just to orient yourself; only for comprehensive reviews or when needed context cannot otherwise be established.
- Context pointers name the target and when to read it. Link directly to relevant headings; no manually duplicated table of contents. Do not recursively follow all links.
- Preserve unique knowledge during consolidation. Git preserves committed history, not untracked content. Distinguish agreed intent, hypotheses, rejected options, verified behaviour and unresolved questions. Flag material conflicts instead of silently changing direction.

## AGENTS.md

Use imperative bullets and natural groupings. Keep only high-frequency directives, non-negotiable constraints, conditional pointers and project-specific verification/delivery policy. Do not paste this standard into AGENTS.md. Preserve existing meaningful rules; do not invent permissions or change delivery policy. Adapt this minimal map:

- Treat `docs/ARCHITECTURE.md` as intended reality, specifications as agreed increments, and code and tests as actual reality.
- Consult WHY for motivation, WHAT for intended functionality, HOW for proposed realisation.
- Use `docs/GLOSSARY.md` for canonical terminology; search `docs/DECISIONS.md` for relevant rationale.
- Discover headings before reading; retrieve only relevant sections. Do not read full conceptual documents for orientation or recursively load links. Full reads are reserved for comprehensive review or otherwise unobtainable necessary context.
- Follow the applicable specification and its explicit references; do not load unrelated history.

## ARCHITECTURE.md

Fixed H1 and H2; H3 onward grows naturally. Preserve WHY unless motivation actually changes. WHAT evolves gradually; HOW changes through evidence. Include complete intended capabilities without implying implementation or a promise to deliver. Do not use completion percentages or maintain a duplicate roadmap.

```md
# Architecture

Defines the complete intended project as currently understood, independently of its implementation status.

- WHY establishes foundational motivation and reasoning. It rarely changes.
- WHAT defines the intended project and gradually evolves as understanding develops.
- HOW describes the current proposed realisation. It is speculative and continuously evolves through experimentation and development.

This is a living theoretical definition, not a description of the current implementation or a commitment to deliver every capability.

## WHY

## WHAT

## HOW
```

WHY: context, problem, opportunity, significance, philosophical background and fundamental hypothesis.
WHAT: vision, principles, scope/non-goals, conceptual system/domain, features, user experience and workflows.
HOW: technical boundaries, information structures, persistence, contracts, runtime, technologies, open implementation questions. Label hypotheses; put open questions near their subject. These are content guides, not mandated subheadings.

## GLOSSARY.md

```md
# Glossary

Canonical project vocabulary. Definitions are concise and independent of implementation details.

**Term**: One or two sentences defining the concept.
_Avoid_: Ambiguous synonym
```

Define domain-specific terms only. Choose canonical names, optionally list avoided synonyms, bold references to other terms. Use terms consistently in code, specs and conversation. Group if useful.

## DECISIONS.md

```md
# Decisions

Consequential decisions and their rationale, maintained while relevant. Search headings to discover relevant records; Git preserves superseded history.

## D001 — Descriptive decision title

Context, choice and reason in one short paragraph.
```

Record only when reversal is costly, the reasoning would otherwise be non-obvious, and real alternatives were considered. Include alternatives/consequences when useful. Capture approved decisions immediately. Never reuse IDs; use Git history or a brief supersession pointer to preserve identity. Replace superseded guidance; preserve relevant rationale and update affected references. Split only when a single file becomes unwieldy; retain an index if split.

## Specifications

One active specification per project scope by default. Number files sequentially. Status is exactly Draft, Active, Completed or Superseded. Only explicit approval activates a draft; reconcile existing active work first. Stages are independently verifiable agent sessions, not necessarily small tickets. Use one if enough; about 150k context tokens is a rough sizing guide, not a limit or reserved headroom. Split for complexity, coherent delivery or genuine dependencies. Prefer end-to-end slices; use ordered expand–migrate–contract for wide refactors. Do not require equal counts or sizes.

```md
# 002 — Descriptive increment

An agreed development increment with stages and verifiable acceptance.

Status: Draft

## Objective

Problem, intended result and benefit.

## Scope

Included behaviour and explicit non-goals.

## Definition

Shared agreed behaviour, constraints, domain language, interfaces, integration contracts, test seams and references. State overall acceptance where needed.

## Stage 01 — Descriptive result

Status: Pending
Depends on: None

### Work

- End-to-end work and relevant constraints.

### References

- Specific section links and relevant entry points, only if needed.

### Acceptance

- [ ] Observable criterion with an agreed verification method.

### Result

Pending.

## Evaluation

Pending.
```

Stage status: Pending, In progress, Blocked or Complete. Dependencies use stable stage numbers within the spec. Keep stage IDs unique and dependencies acyclic. Mark criteria complete only with evidence. Record verified checkpoints, deviations, blockers and integration results in Result. Completed means all agreed criteria and overall verification met; otherwise retain Active. Supersede explicitly, never silently discard active work.

The spec is a handoff: the fresh implementation agent reads AGENTS.md, shared requirements, chosen stage, explicit references and relevant code/tests. It should not need prior chats, broad research, other stages' full requirements or unresolved design decisions. Prefer exact interface/behaviour over prescriptive code; use stable section links and relevant code entry points rather than brittle line numbers. Capture decision-rich schemas or examples if needed. Agree testing boundaries at the highest useful public interface; state critical behaviours, error cases, regression checks and how to verify. Avoid testing internals for their own sake.

## Maintenance

- dev-spec: design, capture agreed knowledge inline, approve a spec. No implementation.
- dev-go: implement and verify one stage, record progress/evaluation. No broad conceptual rewrites.
- dev-recap: extract durable knowledge from local coding sessions only, reconcile, checkpoint. No implementation.
- update-docs: one adaptive reconciliation workflow; reconstruct missing docs and glossary from available evidence, clarify consequential unknowns with the user, consolidate existing knowledge. No session scans, invented intent or application changes.
- Small routine fixes need no formal spec. No automatic invocation or remote updates.
- Preserve project-specific delivery instructions and unrelated work. Record deviations and limitations truthfully.
