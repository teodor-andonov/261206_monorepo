import { isId, isRecord, sourcePath, type ProjectObject } from './project.ts';

const types = ['geometry', 'number', 'text', 'boolean', 'data', 'object', 'element', 'file'] as const;
type PropertyType = typeof types[number];
export type PropertyDefinition = PropertyType | { type: PropertyType; label?: string };
export type Element = { id: string; values: Record<string, unknown> };
export type Dataset = { schema: Record<string, PropertyDefinition>; elements: readonly Element[] };
export type ModelReference = { objectId: string; elementId?: string };

export function propertyType(definition: unknown): PropertyType | undefined {
  const type = isRecord(definition) ? definition.type : definition;
  return types.find(value => value === type);
}

export function propertyLabel(key: string, definition: unknown): string {
  return isRecord(definition) && typeof definition.label === 'string' ? definition.label : key;
}
export const emptyDataset = Object.freeze({ schema: Object.freeze({}), elements: Object.freeze([]) });

function jsonData(value: unknown, stack = new Set<object>()): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return true;
  if ((!Array.isArray(value) && !isRecord(value)) || stack.has(value)) return false;
  stack.add(value);
  const valid = Object.values(value).every(child => jsonData(child, stack));
  stack.delete(value);
  return valid;
}

export function validReference(value: unknown, type: 'object' | 'element'): value is ModelReference {
  return isRecord(value) && Object.hasOwn(value, 'objectId') && isId(value.objectId) &&
    (type === 'object' ? Object.keys(value).length === 1 :
      Object.keys(value).length === 2 && Object.hasOwn(value, 'elementId') && isId(value.elementId));
}

export function isSourcePath(value: unknown): value is string {
  try { return sourcePath(value) === value; }
  catch { return false; }
}

function validValue(type: PropertyType | undefined, value: unknown, isNativeGeometry: (value: unknown) => boolean) {
  switch (type) {
    case 'number': return Number.isFinite(value);
    case 'text': return typeof value === 'string';
    case 'boolean': return typeof value === 'boolean';
    case 'data': return jsonData(value);
    case 'geometry': return Array.isArray(value) && value.every(isNativeGeometry);
    case 'file': return isSourcePath(value);
    case 'object':
    case 'element': return validReference(value, type);
    default: return false;
  }
}

export function validateDataset(dataset: unknown, isNativeGeometry: (value: unknown) => boolean = () => false): asserts dataset is Dataset {
  if (!isRecord(dataset) || !isRecord(dataset.schema) || !Array.isArray(dataset.elements)) {
    throw new Error('A Model Object requires a property schema and element array.');
  }
  for (const [key, definition] of Object.entries(dataset.schema)) {
    if (!key || !propertyType(definition) ||
        (typeof definition !== 'string' && (!isRecord(definition) || !jsonData(definition) ||
        (definition.label !== undefined && typeof definition.label !== 'string')))) {
      throw new Error('Invalid property definition: ' + key);
    }
  }
  const ids = new Set();
  const elements: unknown[] = dataset.elements;
  for (const element of elements) {
    if (!isRecord(element) || !isId(element.id) || ids.has(element.id) || !isRecord(element.values)) {
      throw new Error('Invalid or duplicate element ID: ' + String(isRecord(element) ? element.id : undefined));
    }
    ids.add(element.id);
    for (const [key, value] of Object.entries(element.values)) {
      if (!Object.hasOwn(dataset.schema, key) || !validValue(propertyType(dataset.schema[key]), value, isNativeGeometry)) {
        throw new Error(element.id + ': invalid value for ' + key);
      }
    }
  }
}

export function referenceResolver(
  objects: ReadonlyMap<string, ProjectObject>,
  contents: ReadonlyMap<string, { elements?: readonly { id: string }[] }>,
) {
  const ids = new Map<string, Set<string>>();
  return (reference: ModelReference) => {
    const target = objects.get(reference.objectId);
    if (!target) return 'Missing Object · ' + reference.objectId;
    if (reference.elementId === undefined) return '';
    if (target.type !== 'Model') return 'Reference requires a Model Object · ' + target.name;
    let elementIds = ids.get(target.id);
    if (!elementIds) {
      elementIds = new Set(contents.get(target.id)?.elements?.map(({ id }) => id));
      ids.set(target.id, elementIds);
    }
    return elementIds.has(reference.elementId) ? '' : 'Missing Element · ' + target.name + ' / ' + reference.elementId;
  };
}

export function* referencesIn(value: unknown, path: string[] = []): Generator<{ reference: ModelReference; path: string[] }> {
  if (validReference(value, 'object') || validReference(value, 'element')) {
    yield { reference: value, path };
  } else if (Array.isArray(value) || isRecord(value)) {
    for (const [key, child] of Object.entries(value)) yield* referencesIn(child, [...path, key]);
  }
}

export function* datasetReferenceDiagnostics(dataset: Dataset, resolve: (reference: ModelReference) => string, files?: ReadonlyMap<string, unknown> | ReadonlySet<string>) {
  for (const element of dataset.elements) {
    for (const [key, value] of Object.entries(element.values)) {
      const type = propertyType(dataset.schema[key]);
      if (type === 'file' && files && typeof value === 'string' && !files.has(value)) {
        yield { elementId: element.id, path: [key], message: 'Missing file · ' + value };
      }
      if (type !== 'data' && type !== 'object' && type !== 'element') continue;
      for (const { reference, path } of referencesIn(value, [key])) {
        const message = resolve(reference);
        if (message) yield { elementId: element.id, path, reference, message };
      }
    }
  }
}

export function* geometryOf(data: Dataset, element: Element): Generator<unknown> {
  for (const [key, definition] of Object.entries(data.schema)) {
    const value = element.values[key];
    if (propertyType(definition) === 'geometry' && Array.isArray(value)) yield* value;
  }
}
