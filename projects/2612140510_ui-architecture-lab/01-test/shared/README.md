# UI Architecture Lab

Specification [#142](https://github.com/teodor-andonov/261114_testlab/issues/142). This is a browser-only experiment, not a production UI kit. Initial baseline is under development; unimplemented stack choices must not present simulated results.

## Run

Serve this folder over HTTP (for example `python -m http.server 8000` in the folder) and open its index. No runtime server logic, packages or remote requests are needed for the native implementation. Run model tests with `node --test tests/model.test.mjs`.

## Comparison contract

- A is the neutral reference; C–J reproduce its specified appearance and behaviour with actual idiomatic implementations.
- Share fixtures, model operations, visual values and protocol; never share UI rendering/state binding to make an alternative appear simpler.
- Each preview has its own document and state. Host sends theme/reset messages and receives source identifiers, actual DOM, observable state and event traces. Future previews use the same protocol; message origins/windows must be validated. Internal framework state is not assumed observable.
- Match viewport, theme, initial state and actions; collect screenshots at identical conditions and test equivalent pointer, keyboard and focus workflows. Count styling overrides and glue.
- Only label measured results as measured. Agent tokens, timing and runtime internals are unavailable until independently captured.

Current code is a work in progress on the specification branch. No parity or deployment claim yet.


## Evaluation

See [comparison findings](docs/comparison-findings.md), the Metrics tab, and the linked CI evidence. The iteration experiments apply independent source patches to a disposable build; they never change the baseline. The comparison documents residual visual and interaction differences rather than presenting all alternatives as exactly equivalent.
