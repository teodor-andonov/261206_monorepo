# svg-viewer offline integration

This is a Testlab web app, not a separately installable PWA. Testlab alone has a web app manifest. The prototype keeps its folder-scoped service worker and app-specific offline cache.

- Keep local update-client and service-worker behavior; do not force reloads of active work.
- On web-asset changes, update the worker cache version and include all runtime assets. Delete only this prototype's own obsolete caches.
- Verify online and offline startup, safe updates, and isolation from other apps on the same origin.
- Publish via the Testlab deployment workflow. See [root guidance](../AGENTS.md).
