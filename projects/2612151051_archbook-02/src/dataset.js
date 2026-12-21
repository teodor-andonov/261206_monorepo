import { nativeGeometry } from './cad-core.js';

const types = new Set(['geometry', 'number', 'text', 'boolean', 'data', 'object', 'element']);
export const propertyType = definition => typeof definition === 'string' ? definition : definition?.type;
export const propertyLabel = (key, definition) => definition?.label ?? key;
const record = value => !!value && Object.getPrototypeOf(value) === Object.prototype;
const idString = value => typeof value === 'string' && value.length > 0;

function jsonData(value, stack = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return true;
  if ((!Array.isArray(value) && !record(value)) || stack.has(value)) return false;
  stack.add(value);
  const valid = Object.values(value).every(child => jsonData(child, stack));
  stack.delete(value);
  return valid;
}

export function validReference(value, type) {
  return record(value) && idString(value.objectId) &&
    (type === 'object' ? value.elementId === undefined : idString(value.elementId));
}

function validValue(type, value) {
  switch (type) {
    case 'number': return Number.isFinite(value);
    case 'text': return typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'data': return jsonData(value);
    case 'geometry': return Array.isArray(value) && value.every(body => !!nativeGeometry(body));
    case 'object':
    case 'element': return validReference(value, type);
    default: return false;
  }
}

export function validateDataset(dataset) {
  if (!record(dataset) || !record(dataset.schema) || !Array.isArray(dataset.elements)) {
    throw new Error('A Model Object requires a property schema and element array.');
  }
  for (const [key, definition] of Object.entries(dataset.schema)) {
    if (!key || !types.has(propertyType(definition)) ||
        (typeof definition !== 'string' && (!record(definition) || !jsonData(definition) ||
        (definition.label !== undefined && typeof definition.label !== 'string')))) {
      throw new Error('Invalid property definition: ' + key);
    }
  }
  const ids = new Set();
  for (const element of dataset.elements) {
    if (!record(element) || !idString(element.id) || ids.has(element.id) || !record(element.values)) {
      throw new Error('Invalid or duplicate element ID: ' + element?.id);
    }
    ids.add(element.id);
    for (const [key, value] of Object.entries(element.values)) {
      if (!Object.hasOwn(dataset.schema, key) || !validValue(propertyType(dataset.schema[key]), value)) {
        throw new Error(element.id + ': invalid value for ' + key);
      }
    }
  }
}

export function referenceState(reference, objects, contents) {
  const target = objects.get(reference.objectId);
  if (!target) return 'Missing Object · ' + reference.objectId;
  if (reference.elementId === undefined) return '';
  if (target.type !== 'Model') return 'Reference requires a Model Object · ' + target.name;
  return contents.get(reference.objectId)?.elements.some(element => element.id === reference.elementId) ?
    '' : 'Missing Element · ' + target.name + ' / ' + reference.elementId;
}

export function* geometryOf(data, element) {
  for (const [key, definition] of Object.entries(data.schema)) {
    if (propertyType(definition) === 'geometry') yield* element.values[key] ?? [];
  }
}

