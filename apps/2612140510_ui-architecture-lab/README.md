# UI Architecture Lab

Two independent experiments in one Testlab prototype.

- `01-test/`: preserved controlled comparison; nine variants, shared reference and measurements. Each variant has its own source directory. `source-map.json` maps the preserved files into a disposable legacy build/test workspace so Test 01's original imports, behavior and measurements remain unchanged.
- `02-test/`: native-workflow Archbook-style interface experiment, five stacks; shared domain data/geometry infrastructure only. See its README.

Run `npm install`, `npm test`, `npm run build`, and serve `build/` over static HTTP. All Test 01 stack implementations and reference data are preserved by blob identity. The Test 01 host module has a one-line repair to render the previously failing Source inspector after mounting; its integrated test now counts the correct metrics table. The original UI implementations, fixtures and evaluation data remain unchanged. No runtime server or CDN required.
