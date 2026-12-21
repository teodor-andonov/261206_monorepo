import { Color, MathUtils } from 'three';
import { combinedObjectGroup, objectKey, orderedValue, propertyValue, queryObjects } from './object-query.js';
import { isReference } from './references.js';
import { reservedObjectProperty } from './authored-properties.js';

// Limit the palette so objects can still share render batches in large models.
export function paletteColor(key) {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  const hue = (hash % 32) * 360 / 32;
  const lightness = [42, 54, 66, 76][(hash >>> 5) % 4];
  return `hsl(${Math.round(hue)}, 65%, ${lightness}%)`;
}

export function numericRampPosition(value, { range: [min, max], steps }) {
  const t = MathUtils.clamp((value - min) / (max - min || 1), 0, 1);
  if (!steps) return { t, label: String(Number(value.toPrecision(5))) };
  const index = Math.min(steps - 1, Math.floor(t * steps));
  const boundary = edge => Number((min + edge * (max - min) / steps).toPrecision(5));
  const label = index === 0 ? '< ' + boundary(1) : index === steps - 1 ? '≥ ' + boundary(index)
    : boundary(index) + ' to < ' + boundary(index + 1);
  return { t: index / (steps - 1), label };
}

function assignedValue(record, rule) {
  const { mode, seed, value, values, groupBy, groupMode, paths, range, from, to } = rule;
  if (mode === 'property') return paths?.map((path) => propertyValue(record, path)).find((candidate) => candidate != null);
  const source = groupBy?.length ? propertyValue(record, groupBy) : undefined;
  const empty = source == null || source === '' || (Array.isArray(source) && !source.length);
  if (mode === 'palette') {
    if (!groupBy?.length) return paletteColor(objectKey(record));
    if (empty) return;
    const category = groupMode === 'set' && Array.isArray(source)
      ? [...new Set(source.map(item => JSON.stringify(orderedValue(item))))].sort().map(JSON.parse) : source;
    return paletteColor(JSON.stringify(orderedValue(category)));
  }
  if (mode === 'ramp') {
    if (!Number.isFinite(source) || range?.length !== 2) return;
    const { t } = numericRampPosition(source, rule);
    return '#' + new Color(from).lerp(new Color(to), t).getHexString();
  }
  const category = isReference(source) ? source.$ref : source;
  if (mode === 'categories') return !empty && values && Object.hasOwn(values, category) ? values[category] : undefined;
  const group = combinedObjectGroup(record, groupBy);
  if (!group) return;
  if (mode === 'random') return paletteColor(JSON.stringify([seed ?? 0, group.key]));
  if (!groupBy?.length) return value;
  return values && Object.hasOwn(values, group.key) ? values[group.key] : undefined;
}

export function* objectValueAssignments(records, query, referenceKey) {
  const { mode, seed, value, values, groupMode } = query;
  const direct = groupMode === 'combined' || ['property', 'palette', 'ramp', 'categories'].includes(mode);
  const matches = queryObjects(records, direct ? { ...query, groupBy: undefined } : query, referenceKey);
  if (direct) {
    for (const record of matches.records) {
      const next = assignedValue(record, query);
      if (next !== undefined) yield [record, next];
    }
    return;
  }
  if (!query.groupBy?.length) {
    for (const record of matches.records) {
      yield [record, mode === 'random' ? paletteColor(JSON.stringify([seed ?? 0, objectKey(record)])) : value];
    }
    return;
  }

  // An object can belong to several groups. Use the first assigned canonical key.
  const assigned = new Set();
  const groups = matches.groups.sort((a, b) => (a.key > b.key) - (a.key < b.key));
  for (const group of groups) {
    const next = mode === 'random' ? paletteColor(JSON.stringify([seed ?? 0, group.key]))
      : values && Object.hasOwn(values, group.key) ? values[group.key] : undefined;
    if (next === undefined) continue;
    for (const record of group.records) {
      if (assigned.has(record)) continue;
      assigned.add(record);
      yield [record, next];
    }
  }
}

/** Resolve ordered property rules at the Model's chosen stage. */
export function assignedProperties(records, rules) {
  const properties = new Map();
  for (const rule of rules) {
    const { property, ...assignment } = rule;
    if (reservedObjectProperty(property)) throw new Error('Cannot assign reserved Object property ' + property + '.');
    for (const [record, value] of objectValueAssignments(records, assignment)) {
      if (value === undefined) continue;
      if (!properties.has(record)) properties.set(record, Object.create(null));
      properties.get(record)[property] = value;
    }
  }
  return properties;
}

export function applyAssignments(records, rules) {
  const properties = assignedProperties(records, rules);
  return records.map((record) => ({ ...record, ...properties.get(record) }));
}
