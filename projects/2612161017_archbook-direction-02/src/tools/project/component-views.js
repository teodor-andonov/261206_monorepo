import { collectionGroupIds, queryCollection, validateCollectionQuery } from '../../core/collection-query.js';
import { componentOwner } from './components.js';

export function validateComponentViews(project) {
  const { objectViews, defaultObjectView } = project;
  if (objectViews !== undefined && (!objectViews || typeof objectViews !== 'object' || Array.isArray(objectViews))) {
    throw new Error('objectViews must map IDs to saved views.');
  }
  for (const [id, view] of Object.entries(objectViews ?? {})) {
    if (!/^[a-z0-9][a-z0-9_-]*$/.test(id) || !view || typeof view.name !== 'string' || !view.name.trim() ||
      !Array.isArray(view.components) || view.components.some(id => typeof id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(id)) ||
      new Set(view.components).size !== view.components.length) throw new Error('Invalid Object view ' + id + '.');
    validateCollectionQuery(view.query ?? {});
  }
  if (defaultObjectView !== undefined && !Object.hasOwn(objectViews ?? {}, defaultObjectView)) {
    throw new Error('defaultObjectView must name a saved Object view.');
  }
  return project;
}

export const defaultComponentView = project => project?.defaultObjectView ?? ':outputs';

export function componentViewChoices(project) {
  return [[':outputs', 'Final outputs'], [':all', 'All components'],
    ...Object.entries(project?.objectViews ?? {}).map(([id, view]) => [id, view.name])];
}

const queriedViews = new WeakMap();

function applyView(collection, viewId, query, signature) {
  if (!collection || !query) return collection;
  if (!queriedViews.has(collection)) queriedViews.set(collection, new Map());
  const cache = queriedViews.get(collection);
  const prior = cache.get(viewId);
  if (prior?.signature === signature) return prior.collection;
  const queried = queryCollection(collection, query);
  cache.set(viewId, { signature, collection: queried });
  return queried;
}

export function resolveComponentView(project, runtime, viewId) {
  const components = runtime.list();
  const byId = new Map(components.map(component => [component.id, component]));
  const consumed = new Set(components.flatMap(component => Object.values(component.inputs)));
  const view = Object.hasOwn(project.objectViews ?? {}, viewId) ? project.objectViews[viewId] : undefined;
  const signature = JSON.stringify(view?.query);
  const ids = view?.components ?? (viewId === ':all' ? components : components.filter(({ id }) => !consumed.has(id))).map(({ id }) => id);
  if (!view && ![':all', ':outputs'].includes(viewId)) throw new Error('Unknown Object view ' + viewId + '.');
  return ids.map(id => {
    const component = byId.get(id);
    if (!component) return { id, name: id, status: 'missing' };
    const { collection } = runtime.inspect(id);
    return { ...component, collection: applyView(collection, viewId, view?.query, signature) };
  });
}

export function collectionRefs(collection, ids = collection.objects.map(({ id }) => id)) {
  const modelId = componentOwner(collection.componentId);
  return ids.map(id => ({ modelId, id }));
}

export function inspectComponentCollection(runtime, { componentId, role }) {
  const receiver = runtime.inspect(componentId);
  if (role === undefined) return receiver;
  const upstream = Object.hasOwn(receiver.inputs, role) ? receiver.inputs[role] : undefined;
  if (!upstream || !runtime.list().some(({ id }) => id === upstream)) {
    return { id: upstream, status: 'missing', name: upstream ?? role };
  }
  const source = runtime.inspect(upstream);
  const query = Object.hasOwn(receiver.inputQueries, role) ? receiver.inputQueries[role] : undefined;
  return { ...source, collection: source.collection && queryCollection(source.collection, query) };
}

export function resolveCollectionSelection(project, runtime, target) {
  const { componentId, group, viewId } = target;
  if (!runtime.list().some(({ id }) => id === componentId)) return {};
  const source = viewId && componentViewChoices(project).some(([id]) => id === viewId)
    ? resolveComponentView(project, runtime, viewId).find(({ id }) => id === componentId)
    : inspectComponentCollection(runtime, target);
  const collection = source?.collection;
  if (!collection) return { source, refs: [] };
  const members = group?.reduce((groups, name) => groups && Object.hasOwn(groups, name) ? groups[name] : undefined, collection.groups);
  return { source, collection, refs: group ? collectionRefs(collection, members ? collectionGroupIds(members) : []) : collectionRefs(collection) };
}
