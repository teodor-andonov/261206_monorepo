import { generatedProperty, mergeAuthoredRecord, validateAuthoredProperties } from './authored-properties.js';

const jsonContainer = (value) => value !== null && typeof value === 'object';
export const jsonEqual = (a, b) => {
  if (a === b) return true;
  if (!jsonContainer(a) || !jsonContainer(b) || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && jsonEqual(a[key], b[key]));
};
const own = (obj, key) => obj != null && Object.hasOwn(obj, key);
const put = (obj, key, value) => Object.defineProperty(obj, key, { value, configurable: true, enumerable: true, writable: true });

// A projection of selected records, with only authored properties editable.
// Model maps are supplied independently so mixed values are never overwritten by omission.
export function objectInspection(items) {
  const records = items.map(({ record, properties }) => JSON.parse(JSON.stringify(mergeAuthoredRecord(record, properties))));
  const locked = (key) => items.some(({ record }) => generatedProperty(record, key));
  const value = records.length === 1 ? records[0] :
    Object.fromEntries(Object.entries(records[0] ?? {}).filter(([key, value]) =>
      records.every(record => own(record, key) && jsonEqual(value, record[key]))));
  function apply(next) {
    if (!jsonContainer(next) || Array.isArray(next)) {
      throw new Error('Expected an Object property map.');
    }
    const before = value, after = next;
    const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((key) =>
      own(before, key) !== own(after, key) || !jsonEqual(before[key], after[key]));
    if (changes.some(locked)) throw new Error('Generated Object data is read-only.');
    const maps = new Map();
    for (const { record, properties, modelId } of items) {
      if (!maps.has(modelId)) maps.set(modelId, structuredClone(properties));
      const map = maps.get(modelId);
      const attrs = own(map, record.id) ? { ...map[record.id] } : {};
      for (const key of changes) {
        if (own(after, key)) put(attrs, key, after[key]);
        else delete attrs[key];
      }
      if (Object.keys(attrs).length) put(map, record.id, attrs);
      else delete map[record.id];
    }
    for (const map of maps.values()) validateAuthoredProperties(map);
    return maps;
  }
  return { value, locked, apply };
}

export function selectionHistory() {
  let entries = [], index = -1;
  return {
    reset() { entries = []; index = -1; },
    remember(selection) {
      if (selection == null || jsonEqual(entries[index], selection)) return;
      entries = entries.slice(0, index + 1);
      entries.push(structuredClone(selection));
      if (entries.length > 100) entries.shift();
      index = entries.length - 1;
    },
    canBack: () => index > 0,
    canForward: () => index >= 0 && index < entries.length - 1,
    back() { if (index > 0) return structuredClone(entries[--index]); },
    forward() { if (index < entries.length - 1) return structuredClone(entries[++index]); },
  };
}
