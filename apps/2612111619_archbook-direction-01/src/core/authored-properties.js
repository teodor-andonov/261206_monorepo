import { validateReferences } from './references.js';

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const reserved = new Set(['id', 'modelId', 'shape', 'parts', 'native', 'exactError', 'rhinoGuid', '$ref']);
export const reservedObjectProperty = (key) => reserved.has(key);
export const generatedProperty = (record, key) => reservedObjectProperty(key) || Object.hasOwn(record, key);

export function validateAuthoredProperties(properties) {
  if (!isObject(properties)) throw new Error('properties.json must be an Object ID to properties map.');
  for (const [id, values] of Object.entries(properties)) {
    if (!id || !isObject(values)) throw new Error('Expected a property map for Object ' + id + '.');
    for (const value of Object.values(values)) validateReferences(value);
  }
  return properties;
}

export function mergeAuthoredRecord(record, properties) {
  if (!Object.hasOwn(properties, record.id)) return record;
  const authored = properties[record.id];
  for (const key of Object.keys(authored)) {
    if (generatedProperty(record, key)) throw new Error('Authored property ' + key + ' collides with generated data on Object ' + record.id + '.');
  }
  return { ...record, ...authored };
}

export function mergeAuthoredProperties(records, properties) {
  if (!Object.keys(properties).length) return records;
  return records.map((record) => mergeAuthoredRecord(record, properties));
}

/** Unmatched source properties must not be inferred from layer/order.
 * Keep the authored map intact; report the unresolved keys to the caller. */
export function unmatchedAuthoredProperties(records, properties) {
  const known = new Set(records.map(({ id }) => id));
  return Object.keys(properties).filter(id => !known.has(id)).map(id => ({
    id, code: 'unresolved-authored-object',
    message: 'No current Object matches this authored property key. Preserved unchanged; resolve using a verified source identity.',
  }));
}
