# Testlab launcher

From the monorepo root, run:

```sh
npm run dev --workspace @monorepo/testlab
```

Open http://127.0.0.1:4173/apps/. Set `TESTLAB_PORT` to change the local port. Static projects open directly. For compiled projects, run `npm run build --workspace apps/<folder>` from the root before opening them. The launcher reads the catalog and project builds on request.

[catalog.json](catalog.json) owns titles, icons, descriptions, original dates and publication selection. Use `static` for browser source, `compiled` for a project with a build, `launcher` for Testlab itself and `source` for an entry that opens its GitHub folder or its optional `docs` file. Set `publish` explicitly. Selected source entries can appear in the gallery without a runtime route. A runnable project's `path` is relative to the publication root. `standalone` identifies sibling apps such as Docx Editor. `shellPages` limits shared navigation to the specified HTML pages, and `sharedInputs` lists files outside the project used by its build.

The launcher resolves versions from workspace package manifests with catalog versions for static apps without a package version. Imported source commits come from the [source inventory](../../docs/testlab-source.json). Site assembly supplies the actual build and deployment commits when it publishes the catalog.

The launcher keeps the Testlab manifest identity, the gallery's `apps/` scope and existing prototype routes. The launcher worker caches only gallery files, and a standalone app owns its own worker. To test offline installation for Docx Editor, run `npm run build` and `npm run preview` from the monorepo root. The development gallery includes the original monorepo demos. The assembled preview uses the same catalog selection as the published site.

## Gallery properties

The gallery shows one grid by default. PWA, Repo, and Group filters can be combined with search. Sort and group settings are independent. Pins appear first within each group. Layout, filters, sort and grouping are saved in the browser.

For a monorepo app, `standalone` reserves a sibling route and independent PWA scope. `formerStandalone` preserves the original redirect and retires the old worker when an app moves under Testlab. Testlab's own worker only caches the gallery shell. The gallery derives PWA from `standalone` and the launcher itself, unless a catalog entry provides an explicit boolean `pwa`. Add one optional `group` value such as `Archbook` or `Penbook`.

Add an app hosted by another repo to the catalog's `externalApps` list with a stable `id`, `title`, `repo` (owner/name), HTTPS `url`, and boolean `pwa`. Optional fields include `group`, `description`, `createdAt`, and `updatedAt`. Set `archived: true` to hide a listing. Existing monorepo apps marked archived can still publish their original routes.
