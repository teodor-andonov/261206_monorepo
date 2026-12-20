import { Document, parseDocument, visit, isScalar, isSeq, isMap, isAlias } from 'yaml';

// The tag is explicit so ordinary {columns, rows} objects are never reinterpreted.
const tableTag = { tag: '!table', collection: 'map', resolve: value => value };
const options = { version: '1.2', strict: true, uniqueKeys: true, customTags: [tableTag] };
const stringifyOptions = { lineWidth: 0, blockQuote: 'literal', aliasDuplicateObjects: false };
const shortScalar = n => isScalar(n) && (typeof n.value !== 'string' || (!n.value.includes('\n') && n.value.length <= 80));
const simpleCell = n => shortScalar(n) || (isSeq(n) && n.items.length <= 12 && n.items.every(shortScalar));
const cellValue = n => {
  if (isScalar(n)) return n.value;
  if (isSeq(n) && n.items.every(isScalar)) return n.items.map(x => x.value);
  throw Error('Table cells must be scalar values or scalar lists');
};
const mapKeys = n => n.items.map(p => {
  if (!isScalar(p.key) || typeof p.key.value !== 'string') throw Error('YAML mapping keys must be strings');
  return p.key.value;
});

export function parseYAML(source) {
  const doc = parseDocument(source, options);
  if (doc.errors.length || doc.warnings.length) throw Error([...doc.errors, ...doc.warnings].map(e => e.message).join('; '));
  // Require string keys; YAML 1.2 aliases are expanded to independent JSON values.
  visit(doc, { Map(_, n) { mapKeys(n); } });
  visit(doc, {
    Map(_, n) {
      if (n.tag !== '!table') return;
      const fields = mapKeys(n);
      if (fields.length !== 2 || !fields.includes('columns') || !fields.includes('rows')) throw Error('!table requires exactly columns and rows');
      const cols = n.get('columns', true), rows = n.get('rows', true);
      if (!isSeq(cols) || !cols.items.length || !cols.items.every(x => isScalar(x) && typeof x.value === 'string')) throw Error('Table columns must be a nonempty string list');
      const keys = cols.items.map(x => x.value);
      if (new Set(keys).size !== keys.length) throw Error('Duplicate table column');
      if (!isSeq(rows)) throw Error('Table rows must be a sequence');
      const records = rows.items.map(row => {
        if (!isSeq(row) || row.items.length !== keys.length) throw Error('Table row length must match columns');
        return Object.fromEntries(keys.map((key, i) => [key, cellValue(row.items[i])]));
      });
      const expanded = doc.createNode(records);
      if (n.anchor) expanded.anchor = n.anchor;
      return expanded;
    }
  });
  return expandReferences(doc.toJS({ maxAliasCount: 100 }));
}

// Reject cycles and bound expanded size before cloning shared alias targets.
function expandReferences(value) {
  let budget = 250000;
  const path = new Set();
  function copy(v, depth = 0) {
    if (--budget < 0 || depth > 100) throw Error('Expanded YAML exceeds safety limits');
    if (v === null || typeof v !== 'object') return v;
    if (path.has(v)) throw Error('Cyclic YAML reference');
    path.add(v);
    let out;
    if (Array.isArray(v)) out = v.map(x => copy(x, depth + 1));
    else {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) throw Error('Unsupported YAML value');
      out = Object.fromEntries(Object.entries(v).map(([k,x]) => [k, copy(x, depth + 1)]));
    }
    path.delete(v);
    return out;
  }
  return copy(value);
}

// Exact repeated subtrees only: never infer shared semantic identity from similarity.
// Retain insertion order, and ignore tiny objects where anchor syntax is not useful.
function reuseIdentical(value) {
  const seen = new Map();
  function intern(v) {
    if (v === null || typeof v !== 'object') return v;
    const key = JSON.stringify(v);
    const eligible = key.length >= 48 && Object.keys(v).length >= 2;
    if (eligible && seen.has(key)) return seen.get(key);
    const out = Array.isArray(v) ? v.map(intern) : Object.fromEntries(Object.entries(v).map(([k,x]) => [k,intern(x)]));
    if (eligible) seen.set(key, out);
    return out;
  }
  return intern(value);
}
function hasReference(n) {
  if (!n) return false;
  if (n.anchor || isAlias(n)) return true;
  if (isSeq(n)) return n.items.some(hasReference);
  if (isMap(n)) return n.items.some(p => hasReference(p.key) || hasReference(p.value));
  return false;
}
function tryTable(doc, seq) {
  if (hasReference(seq)) return;
  if (seq.items.length < 3 || !seq.items.every(isMap)) return;
  const keys = mapKeys(seq.items[0]);
  if (keys.length < 2 || keys.length > 16) return;
  if (!seq.items.every(row => row.items.length === keys.length && keys.every(k => row.has(k) && simpleCell(row.get(k, true))))) return;
  const rows = seq.items.map(row => keys.map(k => cellValue(row.get(k, true))));
  const table = doc.createNode({ columns: keys, rows });
  table.tag = '!table';
  table.get('columns', true).flow = true;
  for (const row of table.get('rows', true).items) row.flow = true;
  return table;
}
export function stringifyYAML(value, mode = 'block', refs = false) {
  const doc = new Document(refs ? reuseIdentical(value) : value, { ...options, aliasDuplicateObjects: refs });
  if (mode !== 'block') {
    visit(doc, {
      Seq(_, n) {
        if (mode === 'tabular') {
          const table = tryTable(doc, n);
          if (table) return table;
        }
        if (n.items.length <= 12 && n.items.every(shortScalar)) n.flow = true;
      },
      Map(_, n) {
        if (!n.tag && n.items.length <= 4 && n.items.every(p => shortScalar(p.key) && shortScalar(p.value))
          && n.items.reduce((sum,p) => sum + String(p.key.value).length + String(p.value.value).length + 4, 0) <= 100) n.flow = true;
      }
    });
    // Keep the document root and table envelope vertically readable.
    if (isMap(doc.contents)) doc.contents.flow = false;
  }
  return doc.toString(stringifyOptions);
}
