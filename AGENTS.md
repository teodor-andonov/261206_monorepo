# Monorepo guidance

- Put each independent project in `apps/YYMMDDHHmm_slug/`, using its original start date. Keep repository automation in `scripts/`.
- Install from the root. Declare dependencies in the workspace that uses them, align compatible versions, and commit the root lockfile. Keep generated outputs, local data and credentials out of Git.
- Keep published apps browser-only. Preserve app routes, PWA identities and scopes, user data behavior, and source/build provenance during migration.
- Copy agreed source snapshots without Git history. Follow the parent specification for source repository archival and deployment cutover.
- Use one category label per issue: `spec`, `task`, `discussion`, or `wishlist`. Follow the parent specification's task order and delivery branch.
- Assign each app a permanent four-digit `appId` in the Testlab catalog. Prefix app-specific issue titles with the target IDs in brackets, for example `[0008, 0032] Short title`. For new tasks within a spec, put `[spec#N]` first, for example `[spec#242] [0040] Loft ordered sections`. Omit app IDs for repository-wide work and the spec prefix for standalone tasks and specs. Do not add timestamps or repeat app names; leave historical titles unchanged. Keep one living spec per coherent delivery cycle and active branch; use ordered tasks for milestones and sessions, not separate specs unless independent delivery or a consequential decision warrants it. Include affected app IDs/links and branch/PR in the spec body.
- Read [Architecture](docs/ARCHITECTURE.md) before changing repository layout, runtime boundaries or publication. Record consequential choices in [Decisions](docs/DECISIONS.md).
