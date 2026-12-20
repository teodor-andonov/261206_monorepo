# JSON Visual Editor

The former Inspector Lab, rebuilt as a standalone native JavaScript JSON editor. Celerex is no longer used or shipped. No frameworks, dependencies, backend or storage service.

## Use

- New creates an empty JSON object. Open JSON reads local files, including root arrays, strings, numbers, booleans and null. Each opened document stays independently selectable.
- UI mode uses a recursive renderer based on the six JSON types. Add/delete/rename keys (including empty keys), change types, reorder arrays and edit values. Code mode is a plain JSON textarea. Both modes share a draft.
- Save JSON downloads the selected ordinary document as a standard JSON file. It does not overwrite the original local file. Discard restores the last saved state. Invalid code must be corrected or discarded before navigating away.
- Load a sample from the Examples list or command palette (Ctrl+K). Application settings, object collection, nested document, mixed types, root array, root scalar and root null are included. The Archbook example remains in Models, Canvases, Objects and Files. It uses real sample descriptors plus synthetic generated Objects. Explicit Archbook references and protected generated fields are enabled only for that example; its Save commits in memory and Export saved Archbook fixture JSON downloads its saved resource and authored-property maps.
- No schema is needed for ordinary JSON. The editor works on the parsed JSON value, not original formatting. Duplicate keys collapse during JSON parsing; numbers use browser Number precision. Unsafe integers and non-finite parsed numbers are rejected rather than silently corrupted. Very large/deep documents may be slow or exceed browser limits. No persisted drafts or arbitrary file-reference loading.

## Implementation

native.js is the independent recursive UI renderer and immutable data operations. json.js handles plain JSON parsing and serialization. demos.js defines ordinary sample files. app.js handles documents, drafts, selection, file actions and the optional Archbook demonstration. fixtures.json retains the Archbook sample descriptors.

## Checks

Test root null, scalar and array, type conversion, empty keys, nested arrays, move/remove/rename, open/save, and UI/code round-trips. Browser testing is separate from syntax and pure data checks. No changes to Archbook itself.
