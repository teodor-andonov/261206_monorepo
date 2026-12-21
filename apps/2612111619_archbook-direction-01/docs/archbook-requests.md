# Archbook file requests

## Publish a request

Keep one Archbook workspace open with the project selected. Tabs in the same browser profile and origin coordinate request execution, and each tab retains its own build results. A suspended tab can delay processing. Bring Archbook to the foreground if a result is delayed.

Create .agents/requests/ if needed. Choose a fresh lowercase UUID for the filename. Write UTF-8 JSON to a temporary file in that directory, then rename it to <uuid>.json when complete. Leave published requests unchanged and keep request/result pairs until you are done with them.

```json
{
  "schemaVersion": 1,
  "operations": [
    {"command": "model.rebuild", "modelId": "canopy"},
    {"command": "model.export", "modelId": "canopy", "format": "step"}
  ]
}
```

## Commands

| Command | Arguments |
| --- | --- |
| project.inspect | None |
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

If a workspace draft conflicts with a disk edit, resolve the conflict in Archbook before retrying operations that use that file. If an export reports stale geometry, explicitly rebuild its model inputs first. Canvas export uses saved Views and Scenes. Set and save Canvas bounds before exporting.

The supported file commands are explicitly opted into at their command registrations. UI-only and contextual commands are not available through file requests, even when their command IDs are known. Every operation's arguments are prepared and validated before any operation in the batch runs.
