# Test 02 · Archbook native-workflow comparison

Reference: [standalone Archbook main a9b9eaa](https://github.com/teodor-andonov/261126_archbook/tree/a9b9eaa90bad65c614300c154f0d62cd2c322db8), December 11, 2026. The existing app is native JS, not React or custom elements. Its pure dock-tree operations are copied into shared/dock-model.mjs. Synthetic building fixture, domain state and Three.js renderer are shared; each stack owns its UI, interaction wiring and style. Use the stack's own component idioms rather than matching screenshots. The test is not a port of the actual CAD engine, project folder APIs, CodeMirror integration or canvas computation. Source editor is JSON only. This is a UI comparison.

The five variants: native DOM; custom elements; genuine UI SDK browser components; copied shadcn-html; official React shadcn Radix registry with standard Tailwind utilities. No new application server, runtime CDN or persistent model database.
