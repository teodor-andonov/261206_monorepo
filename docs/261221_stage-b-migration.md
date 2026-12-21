# Stage B project migration

The [source inventory](stage-b-sources.json) pins the eight project snapshots. The source records include the local Website Studio Builder content edit and the three Archbook direction tags. Project paths use the original recorded start times or source commit times. Date-only records with no matching source time use midnight. The launcher catalog keeps the Stage A URLs and old folder redirects.

## Source snapshots and local cutover

- Website Studio Builder uses the local `feature/v5` snapshot with its authored site changes. Its tests use the original starter content as a fixture. The builder runs locally and can export static pages.
- Graphic Pad uses the authoritative `main-local` source. Its standalone GitHub repository retains the matching runtime release on `main`.
- Penbook uses the fast-forwarded `master` snapshot. Sourcebook 7 includes the local preview and library update. Sketchnote comes from its GitHub default branch.
- Archbook Directions 1, 2 and 3 use `direction-01`, `direction-02` and `direction-03`, respectively. They are independent of the Stage A Testlab prototypes. The first import omitted the 4393 files. The follow-up restores each tagged 4393 source under its app’s `demos/` directory, alongside the existing synthetic demo. The current Pages build distributes both the synthetic demos and the tagged 4393 demos. The original repository retains its Git history and issue archive.
- The legacy Sourcebook publication tips were matched against Notebook and saved as verified Git bundles in `notebook/sourcebook/_retained-publications/`. The older Pages sites were removed and the original repositories were archived.

The Graphic Design System, TA Guides, the development standards repository, the local `archive/` directory and unverified or local-only Notebook and Archbook projects stay outside Stage B. Testlab, App Storage and Monorepo Deploy are excluded.

The archive sequence preserves source repos and remote history. For each transferred local checkout, keep a recoverable copy of the complete working directory, including nested repositories and unpublished files. Leave an Explorer shortcut at its former path using the old folder name and the final workspace as its target.

## Verification

Install from the root and run `npm test` and `npm run build`. Use `npm run preview` for the assembled site. The original Stage B release published all seven apps as standalone sites. The follow-up moves six inside Testlab and keeps Sketchnote as a sibling PWA. See [D011](DECISIONS.md#d011---publish-six-formerly-standalone-apps-inside-testlab). For a source repo with a reviewed public issue selection, pass `--selection FILE` to the issue importer with the source repository and issue numbers in the JSON selection.
