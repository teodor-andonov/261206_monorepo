# Testlab publication

The intake module now resolves against the page directory so the Vite bundle and native share worker can both use the root-level intake store. Testlab publishes Sourcebook under its gallery scope. The Sourcebook worker retains its app-directory scope for offline use and reports readiness when it controls the page.
