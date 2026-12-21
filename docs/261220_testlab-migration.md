# Testlab migration

The [source inventory](testlab-source.json) records the Testlab snapshot and each project's last original source commit. The [launcher catalog](../projects/2611142042_testlab/catalog.json) records the original creation and modification dates. Creation dates use explicit Testlab metadata where present and the first folder commit elsewhere. These values describe the source before migration. Use the monorepo build commit to identify new builds.

Stage A originally kept the 37 app folder names under `projects/`. The gallery templates, icons and shared navigation files are in `projects/2611142042_testlab/`. The gallery and service-worker templates retain their publication-relative URLs through site assembly. The file-storage module shared by projects lives in `shared/storage/`.

Run `npm ci` from the monorepo root. The root lockfile resolves all workspaces, including dependencies npm installs inside individual workspaces. Separate versions remain where projects request incompatible ranges or use version-specific APIs. Examples include CAD Studio's older Replicad and Three.js, Archbook UI's matching Three.js runtime and types, the two Rhino beta aliases, and Vite or Playwright major/minor lines with different project requirements. No per-project npm install is required.

UI Architecture Lab also downloads pinned prebuilt comparison assets as part of its build. UI Showcase fills missing shadcn registry sources before building and declares their npm dependencies in its workspace. Generated registry files stay local.

## Historical tracker

The [original Testlab repository](https://github.com/teodor-andonov/261114_testlab) remains the source of the historical checkout and its original deployment. Use the [monorepo tracker](https://github.com/teodor-andonov/261206_monorepo/issues) for new work on migrated projects. The import brought over 48 issues with their category labels, closure reasons and provenance. Comments and PR history remain in the source repository.

To audit the mapping, run the following command. See [D007](DECISIONS.md#d007---store-issue-import-provenance-on-the-imported-issue) for planning or resuming an import.

```sh
node scripts/import-issues.mjs teodor-andonov/261114_testlab teodor-andonov/261206_monorepo --verify
```

## Stage A review

- [Pages](https://teodor-andonov.github.io/261206_monorepo/) serves the launcher and 37 selected app routes. The gallery and Docx Editor have separate service-worker scopes.
- The root lockfile covers 23 workspaces. It resolves 28 direct dependencies from the root for multiple workspaces, with nested installs where npm needs them.
- The [cold and cached deployment attempts](https://github.com/teodor-andonov/261206_monorepo/actions/runs/50626784117) took about two minutes and one minute respectively. The cached run reused project builds and assembled the full artifact. Adding the issue importer under `scripts/` invalidated the prior build receipts on a [later run](https://github.com/teodor-andonov/261206_monorepo/actions/runs/50632672247) because the pipeline fingerprints the entire directory.
- The [migration draft PR](https://github.com/teodor-andonov/261206_monorepo/pull/12) and [parent specification](https://github.com/teodor-andonov/261206_monorepo/issues/1) remain open for review. Stage B requires explicit approval.
