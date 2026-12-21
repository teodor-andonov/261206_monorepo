# Archbook file requests

## Publish a request

Keep one Archbook workspace open with the project selected. Tabs in the same browser profile and origin coordinate request execution, and each tab retains its own build results. A suspended tab can delay processing. Bring Archbook to the foreground if a result is delayed.

Create .agents/requests/ if needed. Choose a fresh lowercase UUID for the filename. Write UTF-8 JSON to a temporary file in that directory, then rename it to <uuid>.json when complete. Leave published requests unchanged and keep request/result pairs until you are done with them.

```json
{
  "schemaVersion": 1,
  "operations": [
    {"command": "component.evaluate", "componentId": "panels"},
    {"command": "browser.exportPreset", "presetId": "glazed", "format": "step"}
  ]
}
```

## Commands

| Command | Arguments |
| --- | --- |
| project.inspect | None |
| component.evaluate | componentId, optional force (default false) |
| component.evaluateAll | Optional force (default false) |
| component.inspect | componentId, optional role for a named input, optional limit (default 50, maximum 500) |
| component.export | componentId |
| component.exportView | viewId and format (step or 3dm) |
| browser.exportPreset | presetId of a saved Model or All Browser preset and format (step or 3dm) |
| component.exportCanvas | componentId, canvasId (the Canvas Object ID), format (pdf or png), optional dpi (default 150, 1–1200) |

`project.inspect` lists component IDs, source paths, connections and current states. `component.evaluate` evaluates a component and required upstream work, while `component.evaluateAll` checks all components. Both return the IDs actually evaluated in dependency order. If a target fails or is blocked, the operation fails. Use a separate `component.inspect` request to read status, errors, retained properties and nested groups. Supply `role` to inspect the receiving component's filtered input. Inspection omits preview geometry. `component.export` writes a ready collection with geometry as JSON. `component.exportView` uses the named saved view in `project.json` or the built-in IDs `:outputs` and `:all`. Its result reports the exported Object count, any skipped collections and conversion failures, and STEP sidecar path when applicable. Inspection and export leave evaluation to explicit commands.

`browser.exportPreset` exports the saved Browser preset's component scope, filters and grouping using the same CAD exporter. Its files use the `view-preset-` prefix. STEP sidecars identify the preset by `presetId`. CAD formats use native SMLib shapes when published and report conversion failures per Object. Check `geometryFidelity` in the sidecar or in Rhino user text. `component.export` JSON includes preview parts and properties only.

### Legacy package commands

| Command | Arguments |
| --- | --- |
| model.rebuild | modelId |
| model.buildAll | None |
| model.inspect | modelId, optional query and limit (default 30, maximum 500) |
| model.export | modelId and format (step or 3dm) |
| canvas.rebuild | canvasId |
| canvas.export | canvasId, optional format (pdf by default, or png) and dpi (default 150) |
| canvas.exportPdf | canvasIds (nonempty array of distinct IDs in page order), optional dpi (default 150) |

`model.rebuild` and `canvas.rebuild` evaluate required upstream Models. `model.buildAll` evaluates all Models in dependency order. Use one ordered batch for a rebuild followed by inspection or export.

## Read results and recover

Poll .agents/results/<uuid>.json for status. Retry an empty read while Archbook publishes the first result. The result contains schemaVersion, requestId, timestamps, completed results, and an error with a zero-based operationIndex when applicable. Build results include diagnostics and timings. Export results give the primary project-relative `path` and all `artifacts` under `exports/`. Read those fields for the actual filenames, including any collision suffix and the matching STEP sidecar.

A running result is provisional. A final result is succeeded, failed, or interrupted. A failed operation stops the batch, and earlier operations may already have written outputs. Inspect the result and any existing artifacts before retrying with a new UUID. If a request has no result, check that Archbook has the folder open and has write access.

If a workspace draft conflicts with a disk edit, resolve it in Archbook before retrying operations that use that file. If a component export reports stale results, evaluate the producer before retrying. Generated Canvas export uses a ready, bounded drawing and resolves its referenced Views and Scenes from saved `project.json`. Changes to those definitions take effect without evaluating the drawing again. Legacy Canvas export uses saved local Views, Scenes and bounds and requires ready Model dependencies.

The supported file commands are explicitly opted into at their command registrations. UI-only and contextual commands are not available through file requests, even when their command IDs are known. Every operation's arguments are prepared and validated before any operation in the batch runs.
