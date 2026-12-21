# Format Lab

Browser-only comparison of JSON, property-ID JSON, tabular JSON, Hjson, YAML 1.2 and TOON over one JSON-compatible runtime object. Uses real parsers/serializers (native JSON, two experimental JSON codecs, hjson, yaml and @toon-format/toon) and gpt-tokenizer's o200k_base encoding. No service or AI API; dependencies are bundled at build time. 

## Demo cases
- Penbook: Markdown-rich research note and nested/freeform composition board.
- Archbook: view descriptor, adjustable 10–500 panel records, and manual multi-value tags.

Penbook and Archbook demos are synthetic. Website Builder uses an unchanged public `content/site.json` snapshot from `teodor-andonov/ta-website-builder-261012` at `e875bd8b18a297acbffec3fd35d0ae7bd01f7004` (125,799 bytes). Apply source edits to synchronize formats; copy/download each source or open an existing local file. JSON panel layout controls the baseline, even when hidden. The preview is a simplified data visualization, not a full document or CAD renderer.

Metrics: tokens, UTF-8 bytes, lines and savings relative to selected JSON. Benchmark measures 7 warmed encode/parse runs, reporting medians and deep semantic equality. Does not measure agent accuracy, full agent tokens, or human comprehension. Use the independent editing exercises in the app for those tests. Formatting, comments and source-level identity are not part of semantic equality; YAML aliases expand into independent values; cyclic, oversized, or non-JSON values are rejected.

Run: npm install; npm test; npm run dev; npm run build (build/index.html). Testlab owns the PWA shell. No changes to shared infrastructure.

## YAML styles
- Block: conventional YAML.
- Compact: native flow lists and short mappings, multiline Markdown stays literal.
- Tabular: adds explicit `!table` mappings for uniform collections (at least three records, two to sixteen shared fields; scalar or short scalar-list cells). Columns and row widths are validated and decoded into the original array of objects. This is a Format Lab application-specific YAML tag, not standard YAML object-array semantics; use Block or Compact for general interoperability. Ordinary columns/rows mappings are not interpreted as tables.

## References and editor
CodeMirror provides JSON/YAML syntax highlighting, line numbers and folding; the relaxed dialects use an approximate display lexer with actual format-library validation on Apply. The optional Reuse objects toggle deduplicates exactly identical collections of at least 48 serialized characters (at least two entries), emitting standard YAML anchors/aliases. This does not establish shared mutable object identities. Aliases are expanded with resource and cycle limits. Tables are not formed from collections containing anchors or aliases, to avoid losing reference targets. Use explicit application IDs for durable cross-document/model references.

## Multi-format workspace
Use the global format toggles to show or hide panels. The left-to-right sequence is fixed to the toggle order; the comparison scrolls horizontally if necessary. Panels are created lazily and hidden edits are retained until a new document is applied or loaded. Each panel owns its own format settings, metrics, source and actions. JSON supports Pretty, Adaptive (small scalar arrays/maps on a single line), and Compact. JSON IDs and JSON Tables have independent layout controls; Hjson has root braces, inline and quote options; TOON has delimiter selection. YAML retains Block, Compact, Tabular and alias reuse. Hjson can fall back to explicit quoting to preserve semantic values. The format parsers are not intended to preserve textual formatting or comments across formats.

## Experimental JSON codecs
- JSON IDs: a versioned envelope with a property dictionary maps repeated keys (or all keys) to #1, #2, etc. Original keys beginning with # are escaped when not in the dictionary. IDs are serialization-local and do not represent object identity. Save as .ids.json.
- JSON Tables: a versioned envelope encodes uniform object arrays as explicit $table columns and rows, recursively transforming nested values. Irregular arrays remain unchanged; reserved $ keys are escaped. Configurable minimum row count. Save as .table.json.
- Both decode to the exact same JSON-compatible values as the original document. These are custom schema conventions, not extensions to JSON syntax. Standard JSON parsers can read the envelopes but require the codec to restore the original model.
- Each format has an info dialog explaining its syntax, benefits, limitations and standard/experimental status.
