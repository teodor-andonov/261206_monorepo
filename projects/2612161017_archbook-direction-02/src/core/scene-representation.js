import { objectKey, objectReferenceKey, propertyValue, queryObjects } from './object-query.js';
import { numericRampPosition, objectValueAssignments } from './object-values.js';
import { objectRef, parseReference, validateReferences } from './references.js';

export const sceneFallbacks = {
  object: { visible: true, locked: false },
  material: { color: '#808080', opacity: 1 },
  surfaces: { show: true, unlit: false },
  surfaceEdges: { color: '#000000', opacity: 1, show: true, thickness: 1 },
  curves: { color: '#000000', opacity: 1, show: true, thickness: 2 },
  background: { color: '#f2f2f2', opacity: 0, show: true },
};

export const sceneTargets = Object.fromEntries(
  Object.entries(sceneFallbacks)
    .map(([target, values]) => [target, Object.keys(target === 'surfaces' ? { ...values, ...sceneFallbacks.material } : values)]),
);

function validValue(property, value) {
  if (property === 'color') return typeof value === 'string' && value.length > 0;
  if (property === 'opacity') return Number.isFinite(value);
  if (property === 'thickness') return Number.isFinite(value) && value > 0;
  return typeof value === 'boolean';
}

function valuesFor(target, source) {
  const entries = (sceneTargets[target] ?? Object.keys(sceneFallbacks[target])).flatMap((property) => {
    const value = source?.[property];
    if (!validValue(property, value)) return [];
    return [[property, property === 'opacity' ? Math.max(0, Math.min(1, value)) : value]];
  });
  return Object.fromEntries(entries);
}

function validateLegacyDefaults(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Enter an object of Scene defaults.');
  for (const [target, settings] of Object.entries(value)) {
    if (!Object.hasOwn(sceneFallbacks, target) || !settings || typeof settings !== 'object' || Array.isArray(settings)) {
      throw new Error('Invalid Scene default target: ' + target);
    }
    for (const [property, setting] of Object.entries(settings)) {
      if (!(sceneTargets[target] ?? Object.keys(sceneFallbacks[target])).includes(property) || !validValue(property, setting)) {
        throw new Error('Invalid Scene default: ' + target + '.' + property);
      }
    }
  }
}

export function publishedMaterial(record) {
  return {
    ...valuesFor('material', { color: record.color }),
    ...valuesFor('material', record.material),
  };
}

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = (value) => typeof value === 'string' && Boolean(value.trim());
const propertyPath = (value) => Array.isArray(value) && value.every(key => typeof key === 'string' || Number.isInteger(key));
const queryKeys = ['refs', 'filter', 'groupBy', 'groupMode'];
const assignmentKeys = ['mode', 'seed', 'value', 'values', 'paths', 'range', 'from', 'to', 'steps'];
const modes = ['random', 'property', 'palette', 'ramp', 'categories'];

function validQuery(query) {
  if (!isMap(query)) return false;
  const { refs, filter, groupBy, groupMode } = query;
  return (refs === undefined || (Array.isArray(refs) && refs.every(ref => parseReference(ref)?.kind === 'object'))) &&
    (filter === undefined || (Array.isArray(filter) && filter.every(condition =>
      propertyPath(condition?.path) || (condition?.operator === 'contains' && Array.isArray(condition.paths) &&
        condition.paths.every(propertyPath))))) &&
    (groupBy === undefined || propertyPath(groupBy)) &&
    (groupMode === undefined || ['combined', 'set'].includes(groupMode));
}

function assignmentSpec(value, property) {
  if (!isMap(value)) return false;
  if (value.mode !== undefined && !modes.includes(value.mode)) return false;
  if (value.mode === 'random' && property !== 'color') return false;
  if (value.mode === 'property') return Array.isArray(value.paths) && value.paths.every(propertyPath);
  if (value.mode === 'ramp') return property === 'color' && Array.isArray(value.range) &&
    value.range.length === 2 && value.range.every(Number.isFinite) && nonempty(value.from) && nonempty(value.to) &&
    (value.steps === undefined || (Number.isInteger(value.steps) && value.steps >= 2 && value.steps <= 32 && value.range[0] < value.range[1]));
  if (['random', 'palette'].includes(value.mode)) return property === 'color';
  return isMap(value.values) && Object.values(value.values).every(setting => validValue(property, setting));
}

/** Convert legacy single-property overrides at the read boundary. Authored files
 * need not be rewritten just to open a project. Preserve original order,
 * including material propagation to surfaces and curves. */
const flatPath = path => ['attributes', 'relationships'].includes(path?.[0]) && path.length > 1 ? path.slice(1) : path;

function normalizeRule(rule, legacyPaths = false) {
  if (!isMap(rule)) return rule;
  const { query, set } = rule;
  const path = legacyPaths ? flatPath : value => value;
  const paths = pathList => Array.isArray(pathList) ? pathList.map(path) : pathList;
  const normalizeValue = value => isMap(value) && Array.isArray(value.paths) ? { ...value, paths: paths(value.paths) } : value;
  const next = isMap(query) && {
    ...query,
    ...(Array.isArray(query.refs) && { refs: query.refs.map(ref =>
      nonempty(ref?.modelId) && nonempty(ref?.id) ? objectRef(ref.modelId, ref.id) : ref) }),
    ...(Array.isArray(query.groupBy) && { groupBy: path(query.groupBy) }),
    ...(Array.isArray(query.filter) && { filter: query.filter.map(condition => isMap(condition) ? {
      ...condition,
      ...(Array.isArray(condition.path) && { path: path(condition.path) }),
      ...(Array.isArray(condition.paths) && { paths: paths(condition.paths) }),
    } : condition) }),
  };
  const normalized = {
    ...rule,
    ...(next && { query: next }),
    ...(isMap(set) && { set: Object.fromEntries(Object.entries(set).map(([target, properties]) =>
      [target, isMap(properties) ? Object.fromEntries(Object.entries(properties).map(([key, value]) => [key, normalizeValue(value)])) : properties])) }),
  };
  return JSON.stringify(normalized) === JSON.stringify(rule) ? rule : normalized;
}

export function normalizeScene(scene = {}) {
  if (!isMap(scene)) return {};
  const { overrides, defaults, ...rest } = scene;
  const rules = [];
  for (const old of !Array.isArray(rest.rules) && Array.isArray(overrides) ? overrides : []) {
    const { geometry, property } = old ?? {};
    if (!Object.hasOwn(sceneTargets, geometry) || !sceneTargets[geometry].includes(property)) continue;
    const query = Object.fromEntries(queryKeys.filter(key => old[key] !== undefined).map(key => [key, old[key]]));
    const value = old.mode || old.groupBy?.length
      ? Object.fromEntries(assignmentKeys.filter(key => old[key] !== undefined).map(key => [key, old[key]]))
      : old.value;
    if (value === undefined || (old.mode === 'random' && property !== 'color')) continue;
    const previous = rules.at(-1);
    const targets = Object.keys(previous?.set ?? {});
    // Combine adjacent settings only when doing so preserves assignment order.
    if (previous && JSON.stringify(previous.query) === JSON.stringify(query) &&
        (!targets.includes(geometry) || targets.at(-1) === geometry) &&
        !Object.hasOwn(previous.set[geometry] ?? {}, property)) {
      (previous.set[geometry] ??= {})[property] = value;
    } else rules.push({ query, set: { [geometry]: { [property]: value } } });
  }
  const source = Array.isArray(rest.rules) ? rest.rules : rules;
  const normalized = source.map(rule => normalizeRule(rule, defaults !== undefined || overrides !== undefined));
  if (defaults && Object.keys(defaults).length) normalized.unshift({ set: defaults });
  if (overrides === undefined && defaults === undefined && source.every((rule, i) => rule === normalized[i])) return scene;
  return { ...rest, rules: normalized };
}

export function validateScene(scene) {
  if (!isMap(scene)) throw new Error('Expected a Scene object.');
  if (scene.defaults !== undefined) validateLegacyDefaults(scene.defaults);
  if (scene.overrides !== undefined) {
    if (scene.rules !== undefined || !Array.isArray(scene.overrides) ||
        !scene.overrides.every(rule => isMap(rule) && validQuery(normalizeRule({ query: rule }).query))) {
      throw new Error('Invalid or mixed legacy Scene overrides.');
    }
    // Legacy data retains its previous permissive value semantics.
    return normalizeScene(scene);
  }
  if (scene.rules !== undefined && !Array.isArray(scene.rules)) throw new Error('Scene rules must be an array.');
  scene = normalizeScene(scene);
  validateReferences(scene);
  if (scene.rules === undefined) return scene;
  if (!Array.isArray(scene.rules)) throw new Error('Scene rules must be an array.');
  for (const rule of scene.rules) {
    if (!isMap(rule) || !validQuery(rule.query === undefined ? {} : rule.query) || !isMap(rule.set)) throw new Error('Expected a Scene rule with optional query and a set map.');
    for (const [target, properties] of Object.entries(rule.set)) {
      if (!Object.hasOwn(sceneTargets, target) || !isMap(properties)) throw new Error('Invalid Scene rule target: ' + target);
      if (target === 'background' && Object.keys(rule.query ?? {}).length) throw new Error('Background rules apply to the entire Scene.');
      for (const [property, value] of Object.entries(properties)) {
        if (!sceneTargets[target].includes(property) ||
            !(validValue(property, value) || (target !== 'background' && assignmentSpec(value, property)))) {
          throw new Error('Invalid Scene rule value: ' + target + '.' + property);
        }
      }
    }
  }
  return scene;
}

export function resolveScene(records, scene = {}, { defaults, included } = {}) {
  const { rules = [] } = normalizeScene(scene);
  const base = sceneFallbacks;
  const background = { ...base.background };
  const byObject = new Map();
  for (const record of records) {
    const appearance = record.appearance;
    const material = publishedMaterial(record);
    byObject.set(objectKey(record), {
      object: { ...base.object, ...valuesFor('object', { locked: record.locked }), ...valuesFor('object', appearance) },
      material: { ...base.material, ...material },
      surfaces: { ...base.material, ...base.surfaces, ...material, ...valuesFor('surfaces', appearance?.surfaces) },
      surfaceEdges: { ...base.surfaceEdges, ...valuesFor('surfaceEdges', appearance?.surfaceEdges) },
      curves: { ...base.curves, ...material, ...valuesFor('curves', appearance?.curves) },
    });
  }
  const referenceKey = objectReferenceKey(records);
  const lensResults = [];
  const colourOwners = new Map();
  function assign(record, target, property, value, entry) {
    if (!validValue(property, value)) return;
    const result = byObject.get(objectKey(record));
    const setting = valuesFor(target, { [property]: value })[property];
    result[target][property] = setting;
    if (target === 'material') {
      result.surfaces[property] = setting;
      result.curves[property] = setting;
    }
    if (property === 'color') {
      const key = objectKey(record);
      if (!colourOwners.has(key)) colourOwners.set(key, {});
      const owners = colourOwners.get(key);
      for (const surface of target === 'material' ? ['surfaces', 'curves'] : [target]) owners[surface] = entry;
    }
  }
  function applyRule(rule) {
    const { query = {}, set = {} } = rule ?? {};
    if (!isMap(query) || !isMap(set)) return;
    const matched = queryObjects(records, { refs: query.refs, filter: query.filter ?? [] }, referenceKey).records;
    const statistics = { name: rule.name, matches: matched.length, missing: 0, entries: new Map() };
    if (rule.name) lensResults.push(statistics);
    if (rule.enabled === false) return;
    for (const [target, properties] of Object.entries(set)) {
      if (!Object.hasOwn(sceneTargets, target) || !isMap(properties)) continue;
      if (target === 'background') {
        if (!Object.keys(query).length) Object.assign(background, valuesFor(target, properties));
        continue;
      }
      for (const [property, value] of Object.entries(properties)) {
        if (!sceneTargets[target].includes(property)) continue;
        if (!isMap(value)) {
          for (const record of matched) assign(record, target, property, value);
        } else if (value.mode !== 'random' || property === 'color') {
          // Match the shared query once; value assignments reuse the existing
          // deterministic property/group mapping machinery.
          const assignment = Object.fromEntries(assignmentKeys.filter(key => value[key] !== undefined).map(key => [key, value[key]]));
          let assigned = 0;
          for (const [record, setting] of objectValueAssignments(matched, {
            ...assignment, groupBy: query.groupBy, groupMode: query.groupMode,
          }, referenceKey)) {
            assigned++;
            let entry;
            if (rule.name && property === 'color' && query.groupBy?.length) {
              const source = propertyValue(record, query.groupBy);
              const ramp = value.mode === 'ramp' && typeof source === 'number' ? numericRampPosition(source, value) : undefined;
              const label = ramp?.label ?? String(source);
              const key = JSON.stringify([label, setting]);
              const order = ramp && (value.steps ? ramp.t : source);
              entry = statistics.entries.get(key) ?? { label, color: setting, count: 0, records: [], order };
              statistics.entries.set(key, entry);
            }
            assign(record, target, property, setting, entry);
          }
          statistics.missing = Math.max(statistics.missing, matched.length - assigned);
        }
      }
    }
  }
  if (defaults) applyRule({ set: defaults });
  if (included) {
    for (const record of records) {
      if (!included.has(record)) byObject.get(objectKey(record)).object.visible = false;
    }
  }
  if (Array.isArray(rules)) rules.forEach(applyRule);
  for (const record of records) {
    const key = objectKey(record);
    const owners = colourOwners.get(key);
    if (!owners) continue;
    const style = byObject.get(key);
    for (const entry of new Set(Object.entries(owners)
      .filter(([target, entry]) => entry && style[target]?.show !== false && style[target]?.opacity !== 0)
      .map(([, entry]) => entry))) {
      entry.records.push(record);
      if (style.object.visible) entry.count++;
    }
  }
  return { byObject, background, lenses: lensResults.map(({ entries, ...result }) => ({
    ...result, legend: [...entries.values()].sort((a, b) => a.order === b.order
      ? a.label.localeCompare(b.label, undefined, { numeric: true })
      : (a.order ?? Infinity) - (b.order ?? Infinity))
      .map(({ order, ...entry }) => entry),
  })) };
}
