# Archbook development

## Architecture and scope

- Maintain the unified Object architecture defined in [spec #92](https://github.com/teodor-andonov/261126_archbook/issues/92). Follow the [source and evaluation contracts](docs/archbook-contracts.md) and [file requests](docs/archbook-requests.md). Keep the PWA browser-only and projects portable.
- Keep authoritative project files under src/ and explicit deliverables under output/. Keep local requests, results and work under ignored .agents/ subfolders. Preserve stable identities, explicit Save, draft conflict handling, and shared operations for humans and agents.
- Keep the geometry engines outside the domain. Preserve the worker, native CAD fidelity and Three.js navigation. The experimental frontend uses stock neutral shadcn/ui Base UI components, imported by the [UI catalogue](ui-catalogue.html). Verify meaningful interaction changes in the browser.
- Application development maintains reusable contracts and verifies representative workflows. Project development serves architectural intent through ordinary project code and proportionate checks. Use the [curved facade](docs/ARCHBOOK.md#curved-facade-study) for precise CAD, analysis and drawing verification. Keep 4393_01 private and outside distribution assets.
- Keep the PWA manifest ID stable and scope the service worker, storage and caches.

## Documentation and issues

- Treat [ARCHITECTURE](docs/ARCHITECTURE.md) as intended functionality, agreed specs as increments, and code and tests as implemented functionality. Search headings before reading conceptual documents. Read the relevant task, parent specification and targeted guidance before implementing.
- Keep durable operational guidance in [ARCHBOOK](docs/ARCHBOOK.md) and use the [glossary](docs/GLOSSARY.md) and [decisions](docs/DECISIONS.md) for terminology and rationale. Preserve stable decision IDs when superseding decisions.
- Follow the [shared development standard](https://github.com/teodor-andonov/261130_skills/blob/main/docs/development.md). Publish specifications as parent GitHub issues titled YYMMDD-HHmm — Short title, using the UTC creation timestamp. Maintain the ordered task checklist in the parent issue. Use one category per issue, Part of #N in child tasks, a Blocked by section in each task, and qualified references across repositories.
- Use YYMMDD_ for supplementary notes and keep required and canonical filenames. Versioned direction tags and historical issues hold the superseded design history.

## Delivery

- On the [#102 experimental branch](https://github.com/teodor-andonov/261126_archbook/issues/102), deliver verified tasks to the draft PR for hands-on review. Keep the specification open for the user's decision. Promotion requires separate approval.
- Integrate unified development into main. Preserve the annotated direction-01 and direction-02 history tags. Complete spec #92 delivery only after the requested final user review.
- Use the existing private checkout and checkpoint user changes separately. Use a persistent spec/YYMMDD-HHmm_short-title branch and one draft PR per affected repository. Work through unblocked tasks in order. Close verified tasks after commits are available and update the parent checklist. Close the specification after integrated delivery.
- Run npm test, npm run build and npm run verify:browser where relevant. Browser verification covers blank project authoring and the precise curved-facade workflow against preview or a supplied URL. Verify integrated changes before merge.
- Keep private project material and independent test fixtures outside distribution assets. Preserve dependency notices and corresponding source. Private CI verifies builds. Public release and Pages publishing are deferred.
