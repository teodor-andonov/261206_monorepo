# TaGraphicpad PWA source and release

This local repository is authoritative. Work on dev branches and integrate tested cycles into main-local. Only runtime snapshots from scripts/prepare-release.mjs are published to GitHub main after an explicit request; never push source branches. The independent publishing history retains the imported remote baseline. Future runtime commits are checked against the explicit runtime allowlist, including the local update client and separate icon variants.

Canonical icon: Lucide 1.61.0 pen-tool in branding/icon-source.svg. Generated regular/maskable assets live in public/icons, and branding/app-icon.svg is the same complete regular artwork used inside the app. The favicon is an inline copy for the portable HTML. The hosted build alone adds the manifest and pwa-update.js in the actual main head; never replace the first </head>, which may occur inside a drawing-iframe string in bundled JavaScript.

The local update client is copied from TA Guides. The editor guard checks readiness, unsaved edits, file operations, gestures, text, crops, pens and dialogs. Its matching worker block requires every same-scope window to agree before skipWaiting. The build hashes every updater/icon/worker/manifest input into the app-scoped cache version. Save work and close old app windows once when first adopting this protocol.

The local portable dist/graphic-pad.html remains self-contained and does not load the PWA updater. Public files include only the hosted runtime, updater, manifest, worker and icon assets. Source, logs, tests, editable icon geometry and portable HTML remain local.

Shared standards: https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/pwa/README.md
App icon rules: https://github.com/teodor-andonov/261027_ta-guides/blob/main/guides/graphic-design/APP_ICONS.md

Browser use remains opt-in under AGENTS.md. Automated source/build checks do not establish installed-device acceptance.

For future icon regeneration, use TA Icon Studio with the recorded canonical pen-tool and preset, update the local public/icons exports and branding/app-icon.svg together, and regenerate the inline favicon. Keep source geometry and license pinned. No hosted icon-generation workflow is required by this local-source project.
