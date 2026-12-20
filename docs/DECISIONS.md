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

## D006 - Verify Pages from the migration branch

Allow the migration branch and `main` to deploy the monorepo site through the `github-pages` environment. The migration branch provides a live verification target before the draft PR is merged. GitHub Actions restores workspace builds and test receipts across runs, and the Node pipeline assembles a fresh `dist/` for each deployment.
