# UI Showcase

Three independent implementations in one Testlab prototype. Each has its own five tabs: landing, project, blog/journal, CAD and dashboard. The master shell keeps their styles isolated in frames, preserves their running state, and shares a light/dark theme switch.

- Vanilla JavaScript: standalone public/vanilla.html, now grayscale; no dependencies.
- React / shadcn: official Base UI Nova components and dashboard-01 block.
- Vanilla TypeScript: independent INDEX interface, native HTML/CSS/SVG, typed state and actions, separate domain/DOM/graphics modules, no framework or runtime dependencies. Strict type-check via npm run typecheck:vanilla.

npm ci
npm run dev --workspace testlab-ui-showcase
npm run build --workspace testlab-ui-showcase

Run these commands from the monorepo root. The build installs missing shadcn registry components, runs the strict native TypeScript check, compiles both TypeScript entries and verifies all four HTML output files. CAD examples are schematic geometry and parameter JSON, not B-reps.

Screenshots are strictly on demand: GitHub Actions → UI Showcase visual review → Run workflow. It builds the comparison, captures 60 screenshots (three demos × five tabs × four viewport/theme combinations) and uploads visual-review for 30 days. No screenshot review runs on deployment. Local equivalent: npx playwright install chromium; npm run build; npm run review.
