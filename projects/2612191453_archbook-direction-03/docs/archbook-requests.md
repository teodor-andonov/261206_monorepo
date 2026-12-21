# Archbook file requests

Open the project in Archbook and save or discard authored drafts. Keep the tab available to run the request. Browser tabs on the same origin coordinate processing.

Create .agents/requests/ if needed. Use a fresh lowercase UUID for the filename. Write UTF-8 JSON to a temporary file in that folder, then rename it to <uuid>.json when the request is complete. Leave a published request unchanged. Archbook writes the matching result in .agents/results/. Keep requests, results and scratch files outside authored sources.

## Commands

| Command | Arguments and results |
| --- | --- |
| project.inspect | Returns project identity, units, up axis and the registered Objects. |
| object.inspect | Takes objectId and optional limit for Model Elements (default 100, maximum 20,000). Returns typed values and body counts for Models, stage status and bindings for Computes, or Canvas contents when available. |
| compute.evaluate | Takes optional computeId and force (default false). Updates ordered stages and reports the requested stages' status and timings. Force bypasses reuse for the requested Compute or all Computes if the ID is omitted. |
| object.export | Takes objectId, format and optional raster dpi (36–600, default 150). Model formats are step and 3dm, View format is png, and Canvas formats are pdf and png. Returns artifact paths under output/ and any conversion warnings. |

```json
{
  "schemaVersion": 1,
  "operations": [
    {"command": "compute.evaluate", "computeId": "panellisation"},
    {"command": "object.export", "objectId": "rationalisation", "format": "pdf"}
  ]
}
```

## Results

The app validates the batch envelope and allowlisted arguments before running the operations in order. The result records the request ID and timestamps. Status is running, succeeded, failed or interrupted. On failure, the result contains an error message and the operation index when applicable. Operations completed earlier in the same batch retain their results and artifacts.

A project switch or tab closure can interrupt a request. Check reported artifacts before retrying with a new UUID. Reopen or focus the tab if the browser has suspended it. The runner checks source freshness before executing and reports unsaved source conflicts.
