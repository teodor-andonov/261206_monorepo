import { isReference, parseReference } from './references.js';

export const objectKey = ({ modelId, id }) => JSON.stringify([modelId, id]);
const queryReferenceKey = (value) => {
  const ref = isReference(value) ? parseReference(value) : value;
  return ref?.modelId && ref?.id ? objectKey(ref) : undefined;
};

export function objectReferenceKey(records) {
  // Canonical identities take precedence over legacy GUID aliases.
  // Never derive aliases from names, layers or enumeration order.
  const aliases = new Map(), ambiguous = new Set();
  for (const record of records) {
    if (!record.rhinoGuid || record.rhinoGuid === record.id) continue;
    const alias = objectKey({ modelId: record.modelId, id: record.rhinoGuid });
    const key = objectKey(record);
    if (aliases.has(alias) && aliases.get(alias) !== key) ambiguous.add(alias);
    else aliases.set(alias, key);
  }
  for (const record of records) aliases.delete(objectKey(record));
  for (const alias of ambiguous) aliases.delete(alias);
  return (reference) => {
    const key = typeof reference === 'string' ? reference : queryReferenceKey(reference);
    return aliases.get(key) ?? key;
  };
}

export function propertyValue(record, path) {
  return path.reduce((value, name) => value != null && Object.hasOwn(value, name) ? value[name] : undefined, record);
}

export function orderedValue(value) {
  if (Array.isArray(value)) return value.map(orderedValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, orderedValue(value[key])]));
  }
  return value;
}

export function combinedObjectGroup(record, path) {
  if (path != null && !Array.isArray(path)) return;
  if (!path?.length) return { key: '', label: '' };
  const value = propertyValue(record, path);
  if (value == null || value === '' || (Array.isArray(value) && !value.length)) return;
  const scalarKey = (item) => item && typeof item === 'object' ? JSON.stringify(orderedValue(item)) : String(item);
  if (!Array.isArray(value)) {
    const key = scalarKey(value);
    return { key, label: key };
  }
  const items = [...new Set(value.map((item) => JSON.stringify(orderedValue(item))))].sort();
  const labels = items.map((item) => scalarKey(JSON.parse(item)));
  return { key: items.length === 1 ? labels[0] : '[' + items.join(',') + ']', label: labels.join(', ') };
}

export function objectPropertyOptions(records) {
  const maxNestedKeys = 32;
  const fields = new Map();

  function collect(value, siblings, name) {
    if (!siblings.has(name)) siblings.set(name, new Map());
    const children = siblings.get(name);
    if (!children || !value || typeof value !== 'object' || Array.isArray(value) || isReference(value)) return;
    for (const [child, item] of Object.entries(value)) {
      if (children.size === maxNestedKeys && !children.has(child)) {
        // Keep the map itself selectable without offering one option per key.
        siblings.set(name, null);
        return;
      }
      collect(item, children, child);
    }
  }

  for (const record of records) {
    for (const [name, value] of Object.entries(record)) {
      if (name !== 'parts') collect(value, fields, name);
    }
  }
  const options = [];
  function list(siblings, prefix) {
    for (const [name, children] of siblings) {
      const path = [...prefix, name];
      options.push([JSON.stringify(path), path.join(' › ')]);
      if (children) list(children, path);
    }
  }
  list(fields, []);
  return options.sort((a, b) => a[1].localeCompare(b[1]));
}

const items = (value) => Array.isArray(value) ? value : [value];

export function matchesObjectFilters(record, filters) {
  const equal = (a, b) => {
    if (isReference(a) || isReference(b)) {
      const left = parseReference(a), right = parseReference(b);
      return Boolean(left && right) && JSON.stringify(left) === JSON.stringify(right);
    }
    return JSON.stringify(orderedValue(a)) === JSON.stringify(orderedValue(b));
  };
  return filters.every((filter) => {
    if (!record || !filter) return false;
    const { path, value, operator = 'eq' } = filter;
    if (operator === 'contains') {
      const paths = filter.paths ?? [path];
      const needle = String(value).toLowerCase();
      return Array.isArray(paths) && paths.some((candidate) => Array.isArray(candidate) &&
        items(propertyValue(record, candidate)).some((item) => item != null &&
          String(typeof item === 'object' ? JSON.stringify(item) : item).toLowerCase().includes(needle)));
    }
    if (!Array.isArray(path)) return false;
    const actual = propertyValue(record, path);
    if (operator === 'gt' || operator === 'lt') {
      return typeof actual === 'number' && (operator === 'gt' ? actual > value : actual < value);
    }
    const strictlyEqual = (a, b) => isReference(a) || isReference(b) ? equal(a, b) : a === b;
    if (operator === 'in') return Array.isArray(value) && value.some(item => strictlyEqual(actual, item));
    if (operator === 'strictEq') return strictlyEqual(actual, value);
    if (operator === 'strictNeq') return !strictlyEqual(actual, value);
    const matches = equal(actual, value) || (Array.isArray(actual) && actual.some(item => strictlyEqual(item, value)));
    return operator === 'neq' ? !matches : operator === 'eq' && matches;
  });
}

/**
 * Query published records with optional explicit Object references, ANDed filter
 * conditions ({ path, operator, value }), and a groupBy property path.
 * Paths are arrays of own-property keys. The default eq and its inverse neq
 * compare the entire value or a list member. Contains is case-insensitive and
 * can search any of several paths using paths instead of path.
 * Each list value contributes its record to one group.
 */
export function queryObjects(records, { refs, filter = [], groupBy } = {}, referenceKey = queryReferenceKey) {
  const keys = refs && new Set(refs.map(referenceKey));
  const matches = records.filter((record) =>
    (!keys || keys.has(objectKey(record))) && matchesObjectFilters(record, filter));
  const groups = new Map();
  if (groupBy?.length) {
    for (const record of matches) {
      const values = items(propertyValue(record, groupBy)).filter((value) => value != null && value !== '');
      const seen = new Set();
      for (const value of values.length ? values : [undefined]) {
        const key = value === undefined ? '' : JSON.stringify(orderedValue(value));
        if (seen.has(key)) continue;
        seen.add(key);
        const label = value === undefined ? 'Uncategorised' : typeof value === 'object' ? key : String(value);
        if (!groups.has(key)) groups.set(key, { key, label, records: [] });
        groups.get(key).records.push(record);
      }
    }
  }
  return { records: matches, groups: [...groups.values()] };
}
