# Decisions

## D001 — Use npm workspaces with a root lockfile

Keep dependencies declared by the projects that use them. Install and lock them together so local development and CI resolve the same versions. npm provides the workspace coordination required for the current scope.

## D002 — Deploy a selected Pages artifact from the monorepo

Build the selected browser projects in GitHub Actions and deploy the static artifact to Pages from this repository. This removes the proof of concept's separate distribution repository and publishing credential from the deployment path. The launcher catalog controls publication selection.

## D003 — Copy source snapshots without Git history

Migrate the agreed source files while retaining the original repositories and deployments. This lets the monorepo verify each migrated app before any future decision about its original deployment.

## D004 - Keep the Testlab routes in the unified launcher

Use the dated Testlab workspace as the launcher. Its catalog explicitly selects the imported Testlab apps for publication, preserving the gallery at `apps/`, the prototype routes under it and Docx Editor as a sibling. The original monorepo publishing demos stay available in local preview. Keep original dates in the catalog and imported source commits in the source inventory so build and deployment provenance can be recorded independently at assembly.

## D005 - Assemble releases from tested workspace builds

Keep raw workspace builds and their test receipts in the local cache. Reassemble the selected site from source and raw builds on every release so route changes, shared navigation and offline asset inventories are applied consistently. Record the current deployment commit separately from each app's source and build commits.

## D006 - Verify Pages from the migration branch (superseded by D014)

Allow the migration branch and `main` to deploy the monorepo site through the `github-pages` environment. The migration branch provides a live verification target before the draft PR is merged. GitHub Actions restores workspace builds and test receipts across runs, and the Node pipeline assembles a fresh `dist/` for each deployment.

## D007 - Store issue import provenance on the imported issue

Each imported issue records its original repository, URL, author and dates. A marker at the end of the body is the durable mapping key. On rerun, the importer finds the destination issue through this marker, including issues created before an interrupted run. Run one import at a time per source and destination pair.

Run `node scripts/import-issues.mjs SOURCE DESTINATION --plan` for counts, `--apply` to copy or resume, and `--verify` to check metadata and print the mapping. Replace `SOURCE` and `DESTINATION` with GitHub `owner/repo` names. The command prints issue numbers and failure summaries. Issue titles and bodies stay in the GitHub API payloads.

The importer resolves explicit source issue URLs, qualified references and bare references in established relationship and checklist lines. Other bare references are left verbatim where a mechanical rewrite could change their meaning.

## D008 - Keep publication URLs independent of folder names

Project folders use `YYMMDDHHmm_slug` and preserve the start times from source metadata. The catalog keeps existing app paths and legacy redirects. A project that supplies its own manifest and service worker is built and deployed as a sibling of the gallery with a separate scope.

## D009 - Archive migrated Stage B repositories

After the import and release checks, archive the standalone source repositories and retain their history and issues. The two older Sourcebook editions keep recoverable publication refs in Notebook, and their Pages sites are removed before archiving. The Stage A Testlab repository remains outside the Stage B cutover.

## D010 - Keep source and gallery paths independent

The root `apps/` contains app workspaces. Archbook keeps portable demo projects in each workspace's `demos/`, with assets for the existing hosted demos served at their original paths. The launcher lists active apps from the catalog. Add another publishing repository through an explicit external app entry.

## D011 - Publish six formerly standalone apps inside Testlab

Publish Archbook Directions 1–3, Notebook POS, Sourcebook 7 and Graphic Pad under `apps/`. Redirect their former entry points and retire the workers at the old scopes. Their native workers still serve offline assets from each app's own directory. Assembly removes install manifest links and keeps the underlying files where the native offline inventories expect them. Doc Editor and Sketchnote keep separate sibling scopes. Sketchnote uses an explicit path-qualified ID because its former `./` ID resolved to the origin root and collided with Sourcebook's ID. Their gallery links open in a separate browser context.

## D012 - Use permanent app IDs across the gallery and issue tracker

Assign existing projects sequential four-digit IDs in current catalog order. Assign new projects the next unused ID and keep IDs stable when an app is renamed, moved or archived. App-specific issue titles start with one or more IDs in brackets. Repository-wide issue titles keep their existing format.

## D013 - Bundle 4393 with the Archbook demos

Each direction publishes its own tagged 4393 project and linked Rhino input alongside its synthetic demo. Both open through the same picker in memory. Keep local requests, inbox material and generated review outputs out of distribution.

## D014 - Publish Pages manually from main only (source selection amended by D015)

Separate merging code from releasing the site. Use GitHub Actions workflow_dispatch from main, with no push trigger. Both build and deploy jobs refuse other refs, and the github-pages environment allows only main. A human or an authorized agent can dispatch the workflow when a release is wanted. The launcher catalog and build provenance remain unchanged.
## D015 - Select a source branch for manual Testlab review

Keep the workflow and GitHub Pages environment restricted to main. A manually selected source branch defaults to main and may temporarily replace the single live gallery without merging the branch. Restore main with a new dispatch. Keep source branch and actual commit in release metadata; retain separate preview cache keys so preview output caches are not used by production. No automatic deployment or second gallery.
## D016 - Scope incremental build receipts to workspace dependencies

Keep the small existing npm workspace build pipeline rather than adding a second orchestrator. Hash npm lockfile v3 records reachable from each app (including root tooling, dev, peer, optional and actual nested resolutions) and tracked internal dependency sources. Unknown layouts fall back conservatively. Hash build implementation and toolchain globally, not deployment YAML or issue-import tooling. The full static site is still freshly assembled from valid app receipts. A cache schema/algorithm change requires a cold rebuild once. Keep root npm ci per workflow for reproducibility.

## D017 - Simplify issue titles and keep one living spec per branch

Retain D012's permanent four-digit app IDs but remove timestamp prefixes and repeated app names from new issue titles. The parent issue body lists affected apps, branch and PR. Maintain its ordered tasks through review iterations; the PR links to the spec and records verification and review. See the [development standard](../apps/2611301342_skills/docs/development.md). Keep existing historical issue titles and delivery branches intact.
