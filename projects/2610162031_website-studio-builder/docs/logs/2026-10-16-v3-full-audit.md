# 2026-10-16 — V3 first-principles audit

User requested a thorough architecture/code/design/UI/UX audit before a planning session, with no application-code changes. Their value principle is less is more: choose a lightweight, modular solution that captures most of the benefit with materially less effort.

Delivered [V3_AUDIT.md](../V3_AUDIT.md), a proposal-only report rather than a competing roadmap. It contains an architecture/module review, code/data findings, observed human authoring journeys, design-system discussion points, agent-friendly contract proposals, website-basics inventory, effort/value comparisons, scope exclusions and questions for planning.

Reviewed the shared engine, Studio views/actions/persistence/history, canonical data and design contract, operating scripts, test coverage and current/historical documentation. Used an isolated ignored data copy on loopback port 5176 for Studio journeys, in-memory cloned documents for validator/render probes, and ignored output for a harmless unregistered-media build/package test. Live authoring JSON/media and application code were not edited.

Confirmed findings include unregistered asset files copied to public output/ZIP, invalid routine route edits entering blocked-save recovery, incomplete typed collection validation, missing ordinary Page visibility control, missing-image/heading/context handling gaps and navbar capacity mismatch. Source-only findings and usability judgments are explicitly separated from reproduced results. The report records the browser-automation recovery-dialog limitation and does not misrepresent it as an application failure.

V2's prior 169-test/11-step release evidence remains the baseline, not claimed as a new full audit-suite run. Consulted primary W3C guidance for accessibility discussion; no certification or mobile acceptance claim was made.

No code changes, automatic fixes, dependencies, GitHub pushes, PRs, publishing or approved V3 milestones. This documentation remains local on `feature/v3`. Next: brainstorm with the user, choose the highest-value outcomes and agree the V3 roadmap before implementation.
