# Consolidation source inventory

Created: 28 October 2026 21:56, Europe/London. Records were reconstructed today; source events retain their original dates.

## Project discussions

| Source | Coverage and contribution |
| --- | --- |
| [Recap project progress](codex://threads/01a0febd-9828-7752-ad3f-19daf78acba3) | Read all 10 returned turns, from 2 October recap through GP5 creation, native SVG decision, frame choice, settings exception, UI revisions, comment audit, and 3 October dark theme. Starts in the GP4 directory but contains the GP5 development history. |
| [Add CAD as Code page](codex://threads/01a10102-bc35-7593-b955-04da7abe6ba5) | Read all 3 returned turns: native SVG page work, verification-workflow failure explanation, and the explicit separate authoring-guide decision. The external artwork was not modified or reverified during consolidation. |
| [Current publishing and consolidation discussion](codex://threads/01a18456-b78e-7d90-a6d9-af2ed90b70a1) | Current conversation context: public repo naming, runtime-only publishing correction, implementation/verification, user feedback, roadmap audit, consolidation authorization, and instruction to stay scoped to project chats. |

The broader thread index was initially used to locate the project history. Some predecessor threads were returned before the user's scope clarification: “Plan Graphic Pad 04”, “Plan SVG source format”, and “Design a custom SVG format”. They supply historical context only; they were not exhaustively audited and do not establish current GP5 requirements. No further predecessor/global chat survey was performed after clarification. This inventory does not claim to cover inaccessible, deleted, cloud-only, or undiscovered conversations.

## Local source documents

| File | Role and treatment |
| --- | --- |
| [BRIEF.md](../../BRIEF.md) | Product intent and native SVG principles; stale gesture/frame wording clarified |
| [PLAN.md](../../PLAN.md) | First-prototype sequence, not an agreed V01 roadmap; completeness wording qualified |
| [LESSONS.md](../../LESSONS.md) | GP1–GP4 source-review history and corrected lineage; stale unresolved-frame note clarified |
| [VERIFICATION.md](../../VERIFICATION.md) | Historical checks/limits and named evidence; preserved, with current-status pointer |
| [COMMENT_AUDIT.md](../../COMMENT_AUDIT.md) | User requirement mapping and superseded UI choices |
| [SVG_AUTHORING.md](../../SVG_AUTHORING.md) | Separate direct-document authoring workflow; retained |
| [README.md](../../README.md) | Current features, limitations, and release instructions |
| [AGENTS.md](../../AGENTS.md) | Current project instructions; extended with durable memory conventions |
| [UI references](../../references/ui/README.md) | Existing project-specific interaction references, not TA design-system adoption |

Relevant implementation inspected: document parsing/serialization and views; node-tool activation; page overview; file-save/external-change flow; export limitations; Vite portable/PWA build; release preparation and push guard; package version and current Git histories. This was not a full line-by-line code audit.

## Guide sources

- [Repository guide index](https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/repositories/README.md).
- [Agent project memory](https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/repositories/agent-project-memory.md).
- [Copyable agent instructions](https://github.com/teodor-andonov/261027_ta-guides/blob/main/templates/repository/AGENTS.md) and matching logs README/status/roadmap templates.
- [GitHub development and publishing](https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/repositories/github-development-and-publishing.md), adapted to the explicit local-only-source exception.

Read through the connected GitHub tools in this conversation. TA design-system guides were excluded. No external guide was made a runtime dependency.

## Evidence

Existing 3 October files were copied byte-for-byte from ignored `output/playwright/` to tracked `logs/visuals/`, retaining their original creation-time filename prefixes. [Manifest and provenance](../visuals/README.md). Original files remain for old links. Three screenshots (focused editor, page overview, dark theme) were inspected during consolidation; they are historical rendered states, not fresh acceptance screenshots. PDF and page PNGs were preserved as historical export evidence without fresh PDF inspection.
