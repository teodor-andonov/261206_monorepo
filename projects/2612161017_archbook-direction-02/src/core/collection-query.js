import { combinedObjectGroup, matchesObjectFilters, propertyValue } from './object-query.js';

const mapping = value => value && typeof value === 'object' && !Array.isArray(value);
const path = value => Array.isArray(value) && value.length && value.every(key => typeof key === 'string' && key.length);
const operators = new Set(['eq', 'neq', 'strictEq', 'strictNeq', 'gt', 'lt', 'in', 'contains']);

export function validateCollectionQuery(query) {
  if (!mapping(query) || Object.keys(query).some(key => !['filter', 'groupBy', 'sortBy', 'properties'].includes(key))) {
    throw new Error('Expected a collection query with filter, groupBy, sortBy or properties.');
  }
  for (const key of ['groupBy', 'sortBy', 'properties']) {
    if (query[key] !== undefined && (!Array.isArray(query[key]) || !query[key].every(path))) {
      throw new Error(key + ' must contain property paths.');
    }
  }
  if (query.filter !== undefined && (!Array.isArray(query.filter) || !query.filter.every(item =>
    mapping(item) && path(item.path) && Object.hasOwn(item, 'value') &&
    operators.has(item.operator ?? 'eq') && (item.operator !== 'in' || Array.isArray(item.value))))) {
    throw new Error('Filters must have a property path, a value and a supported operator.');
  }
  return query;
}

export function validateCollectionGroups(groups, ids) {
  if (!mapping(groups)) throw new Error('Expected named collection groups.');
  for (const [name, members] of Object.entries(groups)) {
    if (!name.trim()) throw new Error('Group names must be nonempty.');
    if (!Array.isArray(members)) validateCollectionGroups(members, ids);
    else if (members.some(id => !ids.has(id)) || new Set(members).size !== members.length) {
      throw new Error('Groups must contain unique local Object IDs.');
    }
  }
}

export function collectionGroupIds(group) {
  return Array.isArray(group) ? group : [...new Set(Object.values(group).flatMap(collectionGroupIds))];
}

function retainGroups(groups, order) {
  return Object.fromEntries(Object.entries(groups).flatMap(([name, members]) => {
    const kept = Array.isArray(members) ? members.filter(id => order.has(id)).sort((a, b) => order.get(a) - order.get(b))
      : retainGroups(members, order);
    return Object.keys(kept).length ? [[name, kept]] : [];
  }));
}

function groupRecords(objects, [field, ...rest]) {
  if (!field) return objects.map(({ id }) => id);
  const groups = Map.groupBy(objects, object => {
    const label = combinedObjectGroup(object, field)?.label;
    return label === undefined ? field.join('.') + ' (unset)' : field.join('.') + ' = ' + label;
  });
  return Object.fromEntries([...groups].map(([name, members]) => [name, groupRecords(members, rest)]));
}

function compare(a, b) {
  if (a === b) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

export function queryCollection(collection, query = {}) {
  const { filter, sortBy, groupBy, properties = collection.properties } = query;
  if (!filter?.length && !sortBy?.length && !groupBy && properties === collection.properties) return collection;
  const objects = filter?.length ? collection.objects.filter(object => matchesObjectFilters(object, filter)) : collection.objects.slice();
  if (sortBy?.length) objects.sort((a, b) => {
    for (const path of sortBy) {
      const order = compare(propertyValue(a, path), propertyValue(b, path));
      if (order) return order;
    }
    return 0;
  });
  const groups = groupBy ? (groupBy.length ? groupRecords(objects, groupBy) : undefined)
    : collection.groups && retainGroups(collection.groups, new Map(objects.map(({ id }, index) => [id, index])));
  const nativeGeometry = collection.nativeGeometry && new Map(objects.flatMap(({ id }) =>
    collection.nativeGeometry.has(id) ? [[id, collection.nativeGeometry.get(id)]] : []));
  return { ...collection, objects, groups, properties, ...(nativeGeometry && { nativeGeometry }) };
}
