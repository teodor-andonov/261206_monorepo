# Native Web Components experiment (C)

C does not import A's native UI implementation. Both use the browser, ordinary CSS, the neutral CSS reference and the same shared domain model.

- `lab-action` has an open shadow root and a slot. Its internal button owns native semantics; the outside listens to a composed custom activation event.
- `lab-tree`, `lab-canvas` and `lab-properties` accept model state as a property and emit user intent as custom events. `lab-ide` owns coordination, model subscription and history.
- Most custom elements use light DOM and the shared reference CSS. Extra layout rules and the encapsulated button style are C-specific code. Shared CSS is counted once as shared, not credited as zero styling work.
- Compare A and C in Component Lab and Application Lab. Inspect actual source, light DOM, open shadow roots, state and events.
- Both implementations have zero third-party runtime dependencies. No React, Lit, TypeScript or Tailwind. Agent token and development time measurements have not been independently captured.
