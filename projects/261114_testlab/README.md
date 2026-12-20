# Testlab

This document describes the original Testlab checkout and its live deployment. For monorepo development commands, see the [root README](../../README.md).

A gallery of independent, small web prototypes on GitHub Pages. The Testlab gallery is an installable PWA; selected mature apps can be independently installed from sibling publication paths. Prototypes are ordinary web apps by default; they do not need manifests, service workers, install prompts, or a common framework.

## Layout

```text
index.html / site.css / site.js   # Installable gallery + theme toggle
manifest.webmanifest / sw.js       # Gallery-only offline shell
prototype-shell.js / .css           # Shared theme toggle + floating Home control
icons/                             # Gallery home-screen icon
.github/scripts/build_site.py     # Automatic prototype discovery
.github/workflows/deploy.yml      # GitHub Pages publication
YYMMDD_app-name/                  # Each independent web experiment
  index.html
  ...                              # Whatever this app needs
  prototype.json                   # Optional gallery metadata
  package.json                     # Version (or use prototype.json)
  testlab-theme.css                # Per-app light/dark palette
```

To add a prototype, create a folder matching `YYMMDD_app-name` with an `index.html`, and use relative file URLs. Optionally provide `prototype.json`. Set a SemVer version in `package.json` or `prototype.json`, and create `testlab-theme.css` for the app-specific light/dark colours. The site build inserts the two shared circular controls (theme and Home) into every published HTML page; keep duplicate navigation and version badges out of prototype source. The gallery cards display version, first Git commit time, and last Git update time for each folder. GitHub Actions uses full checkout history to calculate the timestamps. Pushing to `main` builds the catalog and deploys all folders.

## Install the gallery

Open https://teodor-andonov.github.io/261114_testlab/ in Chrome on Android and choose **Install**. Use the gallery to launch the contained prototypes. The gallery and every published prototype share the light/dark preference, following the device by default. The choice is stored as `testlab-theme`. The controls are injected at build time, so a prototype's independent `npm run dev` preview omits them; preview the assembled Testlab site to see the final shared UI.

## Scope and isolation

The GitHub Pages project root redirects to `/261114_testlab/apps/`. Source folders keep their dated names. The assembly step publishes ordinary prototypes inside the gallery and explicitly designated `standalonePath` apps as siblings (e.g. `/261114_testlab/docx-editor/`). The gallery ID remains `/261114_testlab/` for existing installs; its new scope and start URL are `/261114_testlab/apps/`. The root manifest remains an identity-compatible migration alias and the old root worker retires without forcing reloads. Legacy prototype URLs redirect, preserving query strings and fragments.

All applications share the same origin. Namespace caches and storage; independent PWAs have disjoint scopes, not security isolation. Existing installed gallery instances may need to be closed and reopened online for manifest/worker updates. The OS/browser controls installation migration timing.

## Local preview

```bash
python3 .github/scripts/build_site.py
python3 -m http.server 4173 --directory dist
```

Open http://localhost:4173/ . The hosted path resolves differently locally; use the published site to test the installed PWA. No backend is needed.

### Gallery preferences
Pin any card to keep it at the top of the gallery. Pins are saved in the current browser only; both pinned and unpinned groups are sorted newest-first by original prototype creation date.
