# Penbook — Stage 04 presets and creation

**Scope:** Prototype 01, Stage 04. App version 0.0.5; document schema 1 (extended optional preset fields). See the founding Architecture section 8 and Prototype 01 section 8.

## Three independent configuration instances

One JSON configuration structure underlies the built-in/user app library, the active session configuration and the document snapshot. Copies are independent. A preset is not a document type or a linked component. Choosing one never applies geometry/layout defaults retroactively to authored blocks.

- App presets: four immutable built-ins and named user presets, explicitly saved/updated/removed through `PresetLibrary`. User presets are persisted under the scoped localStorage key `penbook-01-app-presets-v1`. The library validates each saved configuration before use, falls back to built-ins with a diagnostic if settings are invalid, and does not mutate its in-memory list on storage failure. Built-ins cannot be overwritten or removed.
- Active preset: a mutable session-local copy; mode/view and independent hierarchy, properties and module tools visibility update this configuration. Other creation defaults/templates can be edited in the Presets dialog. Selecting a preset or adjusting active settings never writes the application library or document source. An active content draft must be finished before activating another configuration.
- Document snapshot: `document.preset`, explicitly saved as a copied configuration through the same Engine transaction history. Undo affects the stored snapshot, not the active workspace. Restore document preset explicitly reactivates the stored configuration. A new Session activates the snapshot by default. Stage 01's minimal view/mode snapshots still validate and receive standard missing defaults at runtime.

App-wide theme, camera scale/position, selection, history and transient input are separate from the preset structure.

## Configuration and templates

```json
{
  "view": "scroll",
  "mode": "composition",
  "panels": {"hierarchy": true, "properties": true, "tools": true},
  "defaults": {
    "container": {
      "layout": {"type": "flow", "direction": "vertical", "padding": 12, "gap": 8},
      "extent": {"x": {"mode": "fixed", "value": 240}, "y": {"mode": "fixed", "value": 160}},
      "appearance": {"background": "#ffffff"}
    },
    "content": {"text": {"properties": {"fontSize": 16}}}
  },
  "templates": {"document": null, "page": null}
}
```

`templates.document` and `templates.page` are ordinary container block subtrees with a null root placement. A page template has fixed X/Y extents. A null document template uses the standard empty document structure; a null page template disables page creation. Content defaults support declared module properties, common properties and per-axis fixed/fit/fill size; container defaults support layout, extent, appearance and common properties. Parent-context placement is computed at insertion. Changing defaults affects only new insertions, not existing authored content.

Four built-ins:

| Preset | Document creation | Initial working configuration |
|---|---|---|
| Standard | Empty fixed-width, auto-height vertical flow | Scroll, composition |
| Text note | Initial Markdown block inside fixed-width vertical flow | Scroll, content |
| Freeform board | Empty unbounded freeform root | Canvas, composition |
| Paged notebook | Fixed-size page containing a Markdown block, inside a vertical flow root | Paged, content |

Create a new document from active settings, any saved application preset or Standard. The new composition and selected configuration are independent copies, not links. The chosen configuration becomes the new document snapshot. Explicit capture commands copy the current root as a new-document template or the selected fixed-size container as a page template into the active configuration. Capture does not save it anywhere automatically.

## Identities and resources

`instantiateTemplate` allocates new block IDs for the whole subtree, rejecting duplicates and avoiding collisions with existing blocks and original template IDs. Modules enumerate and remap internal block references using their existing contracts; external references are rejected and remapped references are verified. Unknown template content cannot be instantiated because its references cannot be safely interpreted. This does not change the engine's preservation of unknown content in ordinary compositions.

`addPage` inserts one independent cloned page at the root with ordinary parent-context placement and fixed outer dimensions matching its extent. Adding/editing one page never rewrites another page or the stored template. It is one undoable composition transaction and uses ordinary paged navigation. Captured document templates may reference the current document's resources. New document creation copies only template-referenced resources (including page-template-only resources) into a separate ResourceStore, preserving IDs, metadata and original bytes. Saved document template dependencies are validated alongside the composition, including preventing deletion of resources that remain referenced only by templates. Validation does not duplicate binary payloads.

**Deliberate prototype boundary:** app-library templates must be asset-free because application settings are not a binary/document database. A configuration with image resource references may remain active or be saved in its source document, but saving it to app settings fails explicitly. Document-scoped asset references work, and new documents created from those configurations copy the required resources. This avoids introducing a second persistent resource store or hidden file dependencies.

## Implementation and UI

- `presets/schema.js`: structural configuration validation and normalization.
- `presets/config.js`: built-ins, resource dependency enumeration, template cloning/remapping, validation and creation.
- `presets/library.js`: explicit local settings persistence.
- `core/model.js`: optional extended configuration validation, reusing the normal subtree and resource validator for templates/defaults.
- `ui/session.js` and `ui/app.js`: active configuration and Presets/New document dialogs, panel visibility, capture, page creation and explicit save destinations.

Use Presets in the header or the command palette. Activate a library item, edit active JSON and Apply, restore the document snapshot, capture templates, save to document or save/update/remove an app preset. New document in the left panel opens the creation choices. Add page from active template is available in the command palette and contextual toolbar when supported. View/mode switches and panel toggle commands update active settings. The JSON editor is intentionally a minimal advanced configuration UI; a full graphical preset/template manager is not included.

## Verification and limitations

The isolated CI run [46145627581](https://github.com/teodor-andonov/261114_testlab/actions/runs/46145627581) at `8aaff0887ceac4e25f534463fdae95aa5468444d` passed 50 Node tests (10 new preset tests), 10 spatial Chrome checks and 15 authoring/preset Chrome checks. Tests cover all built-ins, immutable snapshots, explicit app settings, failure atomicity, independent page clones and undo, internal reference remapping, document-only resource dependencies, creation defaults, dialog activation, capture and new-document choices. A subsequent browser regression covers reconstructed in-memory document activation and same-mode editor continuity; consult its exact-commit CI result.

This completes the Stage 04 model/UI checkpoint for F11, except actual file round-trip/reopen. Stage 05 must encode and decode preset snapshots, preserve template resource references, activate saved settings on open, and verify page creation after real local file reopen. No app-owned document storage, real file saving, linked components, or standalone offline file export introduced. Manual desktop visual testing and touch/pen testing remain pending.
