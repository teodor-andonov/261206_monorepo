# Decisions

## D001 — Use npm workspaces with a root lockfile

Keep dependencies declared by the projects that use them. Install and lock them together so local development and CI resolve the same versions. npm provides the workspace coordination required for the current scope.

## D002 — Deploy a selected Pages artifact from the monorepo

Build the selected browser projects in GitHub Actions and deploy the static artifact to Pages from this repository. This removes the proof of concept's separate distribution repository and publishing credential from the deployment path. The launcher catalog controls publication selection.

## D003 — Copy source snapshots without Git history

Migrate the agreed source files while retaining the original repositories and deployments. This lets the monorepo verify each migrated app before any future decision about its original deployment.
