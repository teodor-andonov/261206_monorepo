# Authoring reference — V3

Start with `AGENTS.md`, the living roadmap and `npm run check -- --json`. Edit `content/site.json` and real files under `assets/`; generated output is disposable. No package installation is needed.

## Shared contract

The root remains `version: 2` with `site`, `pages`, `collections`, `templates`, `components`, and `assets`. IDs are stable simple identifiers. Node IDs are unique within their owning composition/template/component; record IDs are collection-local. Address a record with **collection + record ID**, not record ID alone. Routes are unique even for Draft objects.

Fields use `text`, `textarea`, `number`, `boolean`, `tags`, `select`, `date`, or `asset`. Numbers are JSON numbers, booleans are booleans, tags are string arrays, dates are real `YYYY-MM-DD` dates, and nonempty asset values refer to registered IDs. Select options accept existing comma-separated strings or a string array. Empty optional properties are supported; `required: true` rejects empty values. A collection must declare title/slug. Reserved engine keys cannot be custom fields.

```json
{"key":"year","label":"Year","type":"number","options":""}
```

Publication is `publicationStatus: "Draft" | "Published"` on Pages and records, independently of project progress in `status`. New objects and duplicates are Draft. In legacy imports, Pages fall back to Published only when `status` is Published; records fall back to Draft only when `status` is Draft. Migration makes that intent explicit without changing current route eligibility. Changing legacy status after migration does not change publication.

## Boxes and Items

Author-facing **Box** retains stored `type: "card"`. A composition has one uniquely owned root Box without `area`; children have explicit 1-indexed integer rectangles (inclusive starts, exclusive ends). Columns/rows are 1–64. No breakpoints or auto-placement are introduced.

```json
{
  "id":"about-root","type":"card","columns":1,"rows":1,
  "padding":"x1","gap":"x1","background":"transparent",
  "border":false,"constrainHeight":false,"heightFactor":0.5,
  "children":[
    {"id":"about-title","type":"text","style":"display","text":"{{title}}",
     "area":{"x1":1,"y1":1,"x2":2,"y2":2}}
  ]
}
```

Padding supports `x0`, `x1`, `x2`, `x4`; gap remains `x1`, `x2`, `x4`. Zero padding, transparent background and explicit `appearance: {"border": false}` make an exceptional neutral Box. Defaults are unchanged. Do not replace meaningful Boxes with internal wrappers or introduce an authored Group type.

Items are `text`, `rich`, `image`, `button`, `divider`; they cannot own children. Item overflow defaults to clip; `overflow: "scroll"` is explicit. Never shrink text, rewrite copy or alter geometry automatically to hide clipping.

## Ownership and reuse

A Page contains `id`, `title`, `slug`, `publicationStatus`, `blocks: []`, a slot `template` ID and its own `composition`. Collection records keep typed fields plus the same explicit template/composition ownership. A record's slot template must belong to its collection. Templates wrap one required empty 1×1 main-slot Box; assembly inserts the composition without editing either source.

Component reference: a normal Box with `reference: "component-id"` and empty children. Record query: a normal Box whose `source` specifies collection, component template, layout, filter, sort and bounded count. Source/reference Boxes cannot contain hidden authored children. References must remain acyclic. Detail-route generation can separately be disabled on a collection or record.

Text bindings use `{{title}}`, `{{summary}}`, `{{body}}`, etc. against the owning Page/record. Shared site bindings are `site.name`, `site.year`, `site.contact.email`, and `site.contact.bookingUrl`; `collection.name` resolves record context. Do not evaluate code or arbitrary object paths. Select a bound Item to edit this page's value in the sidebar; edit shared expressions inside the template/component definition.

Contextual media gallery source:

```json
{
  "kind":"assets",
  "where":[{"field":"projectCode","op":"eq","value":"{{projectCode}}"}],
  "layout":"grid","sort":"original","count":12,"caption":true
}
```

Asset fields are `projectCode` (equals metadata `properties.projectCode`), `tags` (contains one tag), and `name` (equals/contains). Filters combine with AND. Supported contextual properties are projectCode/title/category/status; missing context fails closed. Do not copy matched assets into record arrays or create a relationship database.

Styles contain `id`, `name`, `target` (`card` or `item`) and allowlisted `properties`. Boxes: background/padding/gap/border. Items: role/tone/weight. Resolution is defaults → named `styleRef` → local `appearance`. Styles do not own geometry, bindings or content.

## Images and formatted text

Asset metadata contains a stable ID, name, local src, alt, caption, credit, tags and optional properties. Uploads support PNG/JPEG/WebP/GIF; existing checked-in SVGs remain usable. Arbitrary SVG upload and remote image dependencies are outside V3. Replace through the library to retain IDs; do not silently delete old files.

`rich` Item `source` and bound body fields use the existing small formatting subset: `## Heading`, `### Subheading`, `**bold**`, `*italic*`, inline backticks, `- list item`, and `[label](https://destination)`. This is not a full Markdown implementation or a second content database.

## Checks and edit coordination

`npm run check -- --json` returns version, valid, diagnostics, public routes and shared usages. Diagnostics have severity/code/scope/path/message. Paths use stable IDs, not array indexes; they describe locations and are not a patch API. Errors exit nonzero, warnings alone exit zero. File parse/read errors also produce a JSON report.

Use fast model checks for content changes, targeted browser checks for interactions/layout and full `npm run release:check` at release. Missing optional content may intentionally be empty; warnings require contextual review rather than automatic filler.

The Studio API requires ETags for saves/uploads. Direct agent file edits are supported, but Studio must reload explicitly when notified on focus or a pre-save revision check. Never retry a conflict with an invented/new ETag to overwrite user edits. Export/reconcile unsaved work first. External reload resets document undo.

Local preview/build/package commands never deploy. Public output includes only registered media reachable from resolved published pages, galleries and metadata; snapshots include all source media. Daily work stays local Git. Discuss new design-system rules with the user; remote pushes/merges/publication remain governed by the existing release approval rule.

## V4 canvas semantics

Canvas pan/zoom/selection and previews never appear in JSON. Areas remain integer exclusive grid lines; direct manipulation clamps to the existing parent dimensions without adding tracks. Overlap is valid. Duplicate renews every authored descendant ID, preserves areas and appends copies on top. Stack controls change sibling/DOM reading order.

New Image Items default to `fit:"contain"`; existing fit remains unchanged on replacement. A single-file/image drop on an authored Image updates its source or its current Page/Record bound property, preserving the binding. Multiple files insert individual Items in the same authored parent/cell when necessary. Do not implement instance replacement by replacing a shared asset binary. Undo restores document/metadata references and retains imported binaries. Generated reference/query children remain read-only.

The image library is the Workspace panel's Images tab; Properties remains the only property inspector. [Interaction guide](V4_REVIEW.md).


## Content Box — approved 2026-10-17

A Content Box is one Box with split ownership: the template controls its position/area; the Page or Record controls its internal grid, padding, appearance and children. Assembly replaces the template placeholder with the uniquely owned composition root, inheriting only its area. It never nests the composition inside another slot Box. A root placeholder is replaced directly without adding an area. Both authored trees remain immutable.

`type:"card"`, `layoutMode:"slot"` and `slot:"main"` remain compatible storage names. Content is a Box role, not a third primitive or a separate neutral wrapper. Template placeholders stay empty 1×1 internally; their reserved grid/appearance fields are not the resulting Box's layout and are not exposed as editable appearance in Studio. Page Design edits the Content Box internals; Template Design edits its placement. Global website tokens still apply.

Simple templates consist solely of the Content Box. Shared sections require an actual template grid with sibling sections; adding the first shared section creates that parent with zero padding and no outline. Existing meaningful authored Boxes remain. The semantic `<main>` landmark is a technical container with zero padding and no authored Card styling; Page/Navbar/Footer and genuine Boxes keep the shared appearance rules. This explicitly refines the earlier M7 visual Main-Card and M12 nested-slot contracts, by user agreement. No type-scale, copy or geometry-fitting changes are involved.

The existing General, Project and Post layout templates each lose their redundant single-child parent. Preview/public output loses two template wrapper Boxes and the visual/padded technical Main; Page/Record compositions, routes, IDs, content and bindings remain intact. Content intentionally gains the room previously consumed by these wrapper paddings. At fit zoom, 1px website outlines are scaled with the canvas; at 100% their authored rule is unchanged. Hover and selection must not override authored outlines; selection is a separate editor overlay.

## V5 image framing and editor continuity

Image Items optionally store `focalPoint:{x,y}` with both finite percentages in 0–100. Omission means centre. Cover uses this validated object-position in the shared renderer; Contain stays centred and retains the stored point. Framing belongs to the Image instance, preserving its source binding and asset metadata/files. No migration or image processing is required. Hover, history labels and continuity state remain editor-only. Ordinary Component Design/Preview is isolated from unrelated site chrome. See [V5 review](V5_REVIEW.md).
