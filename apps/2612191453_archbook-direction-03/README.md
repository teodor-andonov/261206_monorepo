# Archbook

Archbook is a browser-based workspace for authored architectural computation, CAD review and drawing production. Projects are portable folders. Humans and agents edit the same sources and evaluate them in the same application.

This checkout is the [React frontend experiment](https://github.com/teodor-andonov/261126_archbook/issues/102). Run `npm ci` and `npm run dev`, then open the URL printed by Vite in desktop Chromium or Edge. Use **Open project**, **New project**, or **Copy curved facade** on the start screen. Commands are available with Ctrl+K or Command+K.

- [Project guide](docs/ARCHBOOK.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Source and evaluation contracts](docs/archbook-contracts.md)
- [File requests](docs/archbook-requests.md)
- [Glossary](docs/GLOSSARY.md) and [decisions](docs/DECISIONS.md)
- [Experimental review and verification](docs/261218_experimental-frontend-review.md)

Run `npm run typecheck` and `npm test` for TypeScript, engine and CAD checks. Run `npm run build`, start `npm run preview`, and run `npm run verify:browser` to verify the built application. The UI catalogue is available at `/ui-catalogue.html` on the development server.

Run `npm run verify:browser -- --offline` against preview to verify service-worker provisioning, an offline reload, project authoring, evaluation and export.

This repository and 4393_01 are private. Builds include the curved-facade sample and exclude the private project and test fixtures.
