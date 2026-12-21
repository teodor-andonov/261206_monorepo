# Publishing baseline reconstructed from this conversation

Created: 28 October 2026 21:56, Europe/London. Describes earlier work today, not a new release.

The user requested public repository `261028_gaphic-pad`, then clarified that only the files needed to run the PWA should be uploaded. Local source is authoritative; development cycles use separate branches and merge into `main-local`. The initial source-on-GitHub proposal was replaced before any source was pushed.

Work delivered: local baseline import `24740b1`; PWA/release work `52e52dd`; merge to `main-local` at `0ac2b4f`; independent runtime root `d4a5a02`. Vite produces portable HTML and a hosted shell. Scoped versioned SW caching avoids forced reloads. Release preparation uses an isolated Git index and runtime allowlist. A pre-push hook rejects source branches, source ancestry, and unexpected files.

Earlier checks today: 34 tests passed, TypeScript/build succeeded, compatible dependency fixes applied, audit reported zero vulnerabilities. A temporary Node VM check exercised offline shell requests at the repo subpath, cache cleanup/isolation, manifest/icon sizes, portable/hosted separation, and absence of source maps. This is simulation, not a browser offline test. Guard inputs rejected source branches/source ancestry and accepted runtime history; histories have no merge base. Repeating preparation produced no extra release commit.

Public repository was created and runtime `main` pushed. GitHub Pages was configured to serve branch `main`, root `/`. The app HTML, manifest, worker, and icons returned HTTP 200; remote branch inventory contained only `main`. Public source history was not uploaded. The user subsequently reported that the app was working well.

Fresh app-browser verification was unavailable: local browser access was disabled in Work settings. No installation, installed-client lifecycle, or real-browser offline result is claimed. These remain acceptance items.

No release was prepared or pushed during the later documentation consolidation. Runtime `main` remains `d4a5a02`; all new logs remain in local source history.
