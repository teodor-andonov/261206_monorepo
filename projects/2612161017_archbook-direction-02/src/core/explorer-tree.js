import { objectKey, queryObjects } from './object-query.js';
import { parentPath } from '../tools/project/files.js';
import { componentOwner } from '../tools/project/components.js';

const key = (...parts) => JSON.stringify(parts);
const unique = (records) => [...new Map(records.map(record => [objectKey(record), record])).values()];
const branch = (id, label, kind, extra = {}) => ({ key: id, label, kind, children: [], ...extra });

export function explorerTree({ project, records = [], canvases = [], text = '', filterPath, groupPath = ['layer'], mode = 'project' }) {
  if (!project) return [];
  const search = text.trim().toLowerCase();
  const fileMatch = (value) => !search || (!filterPath?.length && String(value).toLowerCase().includes(search));
  const all = new Map();
  const roots = [];
  for (const entry of project.tree) {
    all.set(entry.path, branch(key('file', entry.path), entry.name, entry.kind, { path: entry.path }));
  }
  for (const node of all.values()) {
    const parent = all.get(parentPath(node.path));
    (parent?.children ?? roots).push(node);
  }
  const byModel = new Map();
  for (const record of records) {
    if (!byModel.has(record.modelId)) byModel.set(record.modelId, []);
    byModel.get(record.modelId).push(record);
  }
  const isLayer = groupPath?.length === 1 && groupPath[0] === 'layer';
  function matching(items, ownerMatches) {
    const filter = [];
    if (search && (filterPath?.length || !ownerMatches)) {
      const paths = filterPath?.length ? [filterPath] : [...new Set(items.flatMap(Object.keys))]
        .filter(key => key !== 'parts').map(key => [key]);
      filter.push({ operator: 'contains', paths, value: search });
    }
    return queryObjects(items, { filter, groupBy: groupPath });
  }
  function objectBranch(owner, items, canvasId) {
    const matched = matching(items, fileMatch(owner.path));
    if (search && !matched.records.length) return;
    const root = branch(key('records', owner.key), 'Objects · ' + matched.records.length, 'records', {
      members: matched.records, canvasId, virtual: true,
    });
    const leaf = (record, parent) => branch(key('object', parent.key, record.modelId, record.id),
      record.id, canvasId ? 'canvas-record' : 'object', { record, members: [record], canvasId, virtual: true });
    if (!groupPath?.length) root.children = matched.records.map(record => leaf(record, root));
    else {
      const groups = new Map();
      for (const group of matched.groups) {
        let parent = root;
        const segments = isLayer && group.key
          ? group.label.split('::').filter(Boolean).map(label => ({ key: JSON.stringify(label), label }))
          : [group];
        for (const segment of segments) {
          const id = key('group', parent.key, segment.key);
          let child = groups.get(id);
          if (!child) {
            child = branch(id, segment.label, 'group', { members: [], canvasId, virtual: true });
            parent.children.push(child);
            groups.set(id, child);
          }
          child.members.push(...group.records);
          parent = child;
        }
        parent.children.push(...group.records.map(record => leaf(record, parent)));
      }
      for (const node of groups.values()) node.members = unique(node.members);
    }
    return root;
  }
  for (const model of project.models) {
    const node = all.get(parentPath(model.path));
    if (!node) continue;
    node.kind = 'model';
    node.modelId = model.descriptor.id;
    node.descriptorPath = model.path;
    node.members = byModel.get(node.modelId) ?? [];
    const objects = objectBranch(node, node.members);
    if (objects) node.children.push(objects);
  }
  for (const component of project.components ?? []) {
    const node = all.get(component.path);
    if (!node) continue;
    node.kind = 'component';
    node.members = byModel.get(componentOwner(component.id)) ?? [];
    const objects = objectBranch(node, node.members);
    if (objects) node.children.push(objects);
  }
  for (const { resource, canvas, generated } of canvases) {
    const node = all.get(parentPath(resource.path));
    if (!node) continue;
    node.kind = 'canvas';
    node.canvasId = resource.descriptor.id;
    node.descriptorPath = resource.path;
    for (const [kind, values] of [['view', canvas.views], ['scene', canvas.scenes],
      ['element', canvas.elements], ['generated', generated?.graphics]]) {
      function itemNode(item, inherited = fileMatch(node.path)) {
        if (filterPath?.length && search) return;
        const matches = inherited || fileMatch(item.name ?? item.id) || fileMatch(item.id);
        const children = item.type === 'group' ? (item.children ?? []).map(child => itemNode(child, matches)).filter(Boolean) : [];
        if (search && !matches && !children.length) return;
        return branch(key('canvas-item', node.canvasId, kind, item.id), item.name ?? item.id, 'canvas-item',
          { canvasId: node.canvasId, canvasKind: kind, itemId: item.id, virtual: true, children });
      }
      node.children.push(...(values ?? []).map(item => itemNode(item)).filter(Boolean));
    }
    if (generated?.records?.length) {
      const objects = objectBranch(node, generated.records, node.canvasId);
      if (objects) node.children.push(objects);
    }
  }
  function prune(node) {
    if (node.virtual) return node;
    const children = node.children.map(prune).filter(Boolean);
    if (mode === 'objects' && !['model', 'canvas', 'component'].includes(node.kind) && !children.length) return;
    if (search && !fileMatch(node.path) && !children.length) return;
    if (mode === 'objects' && node.kind === 'file') return;
    return { ...node, children };
  }
  return roots.map(prune).filter(Boolean);
}

export function explorerSelected(node, selection, selectedKeys, resolve = objectKey) {
  if (!selection) return false;
  if (node.kind === 'canvas-record') return selection.type === 'canvas' &&
    selection.canvasKind === 'record' && selection.canvasId === node.canvasId && selection.canvasItemId === node.record.id;
  if (node.kind === 'canvas-item') return selection.type === 'canvas' && selection.canvasId === node.canvasId &&
    selection.canvasItemId === node.itemId && (selection.canvasKind ? selection.canvasKind === node.canvasKind : ['view', 'element', 'scene'].includes(node.canvasKind));
  if (node.kind === 'canvas' && selection.type === 'canvas') return selection.canvasId === node.canvasId && !selection.canvasItemId;
  if (node.path) return selection.type === 'resource' && selection.path === node.path;
  return selection.type === 'objects' && !node.canvasId && Boolean(node.members?.length) &&
    node.members.every(record => selectedKeys.has(resolve(record)));
}
