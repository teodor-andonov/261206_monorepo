# Reference contract

The native stack A is the reference, not a dependency of other stacks' UI code.

## Visual

Use the grayscale light/dark variables in testlab-theme.css, 14px system UI text with 1.45 line height, 5px control radius, 1px neutral borders, 6px by 9px control padding, 18px demo padding, 14px demo spacing, compact 12px IDE controls, and neutral focus/selection states. The complete authored reference stylesheet is assets/reference.css. Keep the visual values but implement styling in each stack's appropriate form; record overrides. The same preview width/height, fixture, theme and state must be used when comparing. Capture screenshots for the component default and selected states, IDE default and edited states at desktop width 800 and narrow width 390; the first CI run captures representative screenshots and stores them as evidence.

## Behaviour

- Button increments activation count; inputs update name and width; dropdown selects an object; searchable options filter, move with arrows and choose with Enter; tabs change panel and support arrow navigation.
- Tooltip responds to hover/focus; context menu opens from trigger, right click and keyboard, supports arrows and dismissal; dialog can cancel/confirm; accordion expands independently; palette filters and invokes commands.
- Panels resize via pointer or keyboard; tree expands/collapses and navigates via arrows; modifier-click toggles and Shift-click ranges; drag or Alt+Up/Down changes order.
- IDE fixture is the shared model: Wall, Slab and Core; same selection in tree/canvas; single-object property editing, history, document tabs, both panel separators and commands. Clear selection is explicit; edit operations update domain model; selection itself is not a history entry.
- Inspect observed DOM, state, events, actual source and dependencies; reset returns fixture and clears trace; comparison instances are independent.
- Run equivalent tests for each alternative and record limitations; native select menus are browser/OS-controlled, so system popup appearance may differ from custom menus. Do not count a missing interaction as equivalent.

## Measurements

Record initial implementation and iteration effort if available, authored vs upstream/copied vs shared code, file/dependency counts, runtime and build sizes and repeated timings with environment details. Do not compare raw event/mutation counts as universal performance. The inspector's DOM serialization is not a screenshot or an internal render counter.

## Reproduce

Serve the prototype folder, run node --test tests/model.test.mjs, then node tests/browser-run.mjs <chromium> http://127.0.0.1:8080/ <output-dir>. Tests are intentionally scoped to the lab; use reference screenshots and common behavioural checks as the next variants are added.
