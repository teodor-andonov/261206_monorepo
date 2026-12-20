# Testlab migration

The [source inventory](testlab-source.json) records the Testlab snapshot and each project's last original source commit. The [launcher catalog](../projects/261114_testlab/catalog.json) records the original creation and modification dates. Creation dates use explicit Testlab metadata where present and the first folder commit elsewhere. These values describe the source before migration. Use the monorepo build commit to identify new builds.

The 37 prototypes keep their original folder names under `projects/`. The gallery templates, icons and shared navigation files are in `projects/261114_testlab/`. The gallery and service-worker templates retain their publication-relative URLs for the later site assembly. The file-storage module shared by projects lives in `shared/storage/`.

Run `npm ci` from the monorepo root. The root lockfile resolves all workspaces, including dependencies npm installs inside individual workspaces. Separate versions remain where projects request incompatible ranges or use version-specific APIs. Examples include CAD Studio's older Replicad and Three.js, Archbook UI's matching Three.js runtime and types, the two Rhino beta aliases, and Vite or Playwright major/minor lines with different project requirements. No per-project npm install is required.

UI Architecture Lab also downloads pinned prebuilt comparison assets as part of its build. UI Showcase fills missing shadcn registry sources before building and declares their npm dependencies in its workspace. Generated registry files stay local.
