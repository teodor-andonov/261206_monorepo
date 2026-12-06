# Apps monorepo — publishing test

Private source. This proof of concept publishes only the two explicitly allowed HTML files to the public `apps-home` repository. No source history, documentation, workflow files or private data are copied.

## One-time setup

Create a fine-grained personal access token limited to `apps-home` with Contents: Read and write. Store it in this repository's Actions secrets as `PUBLISH_TOKEN`. In `apps-home`, enable Pages from branch `main`, folder `/ (root)`. Run the Publish demo workflow from main, or push a change to main. The token must not be committed or shared.

Source apps live under `apps/`; the launcher is published at the destination root and the test app under `apps/261206_test-app/`. The static HTML files require no compilation. The workflow stages only allowlisted runtime files.
