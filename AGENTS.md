# Monorepo guidance

- Put each independent project in `projects/YYMMDDHHmm_slug/`, using its original start date. Keep repository automation in `scripts/`.
- Install from the root. Declare dependencies in the workspace that uses them, align compatible versions, and commit the root lockfile. Keep generated outputs, local data and credentials out of Git.
- Keep published apps browser-only. Preserve app routes, PWA identities and scopes, user data behavior, and source/build provenance during migration.
- Copy agreed source snapshots without Git history. Follow the parent specification for source repository archival and deployment cutover.
- Use one category label per issue: `spec`, `task`, `discussion`, or `wishlist`. Follow the parent specification's task order and delivery branch.
- Read [Architecture](docs/ARCHITECTURE.md) before changing repository layout, runtime boundaries or publication. Record consequential choices in [Decisions](docs/DECISIONS.md).
