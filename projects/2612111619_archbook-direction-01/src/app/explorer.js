import {
  Box, Braces, ChevronDown, ChevronRight, Copy, Eye, EyeOff, File, FileCode, FileText, Focus,
  Folder, FolderOpen, FolderPlus, Image, Layers3, Lock, LockOpen, Move, Package, RefreshCw,
  Scan, Square, SquarePlus, Trash2, X,
} from 'lucide';
import { explorerTree, explorerSelected } from '../core/explorer-tree.js';
import { objectKey, objectReferenceKey, objectPropertyOptions } from '../core/object-query.js';
import { canvasDraft } from './canvas-draft.js';
import { button, el, field, icon, iconButton, input, select, toolbar } from './dom.js';
import { showMenu } from './context-menu.js';
import { selectedObjects } from './selection.js';
import { isTextSource } from './source-drafts.js';

const PAGE = 120;
const ROW_BATCH = 600;
const layer = JSON.stringify(['layer']);
const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);

function fileIcon(path) {
  if (/\.json$/i.test(path)) return Braces;
  if (/\.(?:m?js|html|css|svg)$/i.test(path)) return FileCode;
  if (/\.(?:png|jpe?g|webp|gif)$/i.test(path)) return Image;
  if (/\.(?:3dm|step|stp|glb)$/i.test(path)) return Box;
  return isTextSource(path) ? FileText : File;
}

export function explorer(panel, app) {
  const { state, run } = app;
  const controls = [
    iconButton(FolderPlus, 'New folder', () => run('project.folder')),
    iconButton(SquarePlus, 'New model', () => run('model.new')),
    iconButton(RefreshCw, 'Refresh project', () => run('project.refresh')),
  ];
  const title = el('div', 'project-name');
  const mode = select([['project','Project'],['objects','Objects']], 'project');
  mode.setAttribute('aria-label', 'Explorer perspective');
  const search = input('', 'search');
  search.placeholder = 'Search Explorer';
  search.setAttribute('aria-label', 'Search Explorer');
  const filter = select([['','Search all']], '');
  const groups = select([['','None'],[layer,'Layers']], layer);
  filter.setAttribute('aria-label', 'Filter by');
  groups.setAttribute('aria-label', 'Group by');
  const tree = el('div', 'tree explorer-tree');
  const searchRow = el('div','object-search');
  searchRow.append(search, iconButton(X, 'Clear selection', () => run('selection.clear')));
  panel.append(toolbar(...controls), title, toolbar(mode, searchRow, field('Filter by', filter), field('Group by', groups)), tree);
  let projectFiles, previousProject, previousRecords = [], previousCanvas = [], previousOptions = [], previousQuery;
  let previousScene, previousIsolation, nodes = [], selected = [];
  let expanded = new Set(), collapsedSearch = new Set(), limits = new Map(), rows = [], rowLimit = ROW_BATCH;
  let resolve = objectKey;
  function options(all) {
    const properties = objectPropertyOptions(all);
    const built = [[layer,'Layers'],[JSON.stringify(['groups']),'Groups'],[JSON.stringify(['type']),'Types']];
    const paths = new Set(built.map(([value]) => value));
    for (const [control, choices] of [[filter, [['','Search all'], ...properties]],
      [groups, [['','None'], ...built, ...properties.filter(([value]) => !paths.has(value))]]]) {
      const value = control.value;
      control.replaceChildren(...choices.map(([key,label]) => new Option(label, key)));
      control.value = choices.some(([key]) => key === value) ? value : control === groups ? layer : '';
    }
  }
  function inspect(node, event = {}) {
    if (node.kind === 'canvas-record') return run('selection.canvas', node.canvasId, node.record.id, 'record');
    if (node.kind === 'canvas-item') return run('selection.canvas', node.canvasId, node.itemId, node.canvasKind);
    if (node.path) return run('selection.resource', node.path);
    if (node.canvasId) return run('selection.canvas', node.canvasId);
    const append = event.ctrlKey || event.metaKey || event.shiftKey;
    if (node.record) return run('selection.set', node.record, append);
    if (node.members?.length) return run('selection.group', node.members, append);
  }
  function activate(node) {
    if (node.kind === 'model') return run('model.activate', node.modelId);
    if (node.kind === 'canvas') return run('canvas.open', node.canvasId);
    if (node.kind === 'file' && isTextSource(node.path)) return run('editor.open', node.path);
    if (node.kind === 'canvas-item' || node.kind === 'canvas-record') {
      return run('canvas.open', node.canvasId).then(() => inspect(node));
    }
    if (node.children.length) toggle(node);
  }
  function opened(node) { return search.value.trim() ? !collapsedSearch.has(node.key) : expanded.has(node.key); }
  function toggle(node) {
    const set = search.value.trim() ? collapsedSearch : expanded;
    set.has(node.key) ? set.delete(node.key) : set.add(node.key);
    draw();
    [...tree.querySelectorAll('[data-control]')].find(item => item.dataset.control === node.key + ':expand')?.focus();
  }
  function mark() {
    selected = selectedObjects(state);
    const keys = new Set(selected.map(resolve));
    for (const { node, entry } of rows) {
      const active = explorerSelected(node, state.selection, keys, resolve);
      entry.classList.toggle('selected', active);
      if (active) entry.setAttribute('aria-current','true');
      else entry.removeAttribute('aria-current');
    }
  }
  function draw() {
    const focus = tree.contains(document.activeElement) ? document.activeElement.dataset.control : null;
    const all = previousRecords;
    const effective = all.length ? app.workingRepresentation(all).byObject : new Map();
    const shown = record => (!state.modelIsolation || state.modelIsolation === record.modelId) &&
      effective.get(objectKey(record))?.object.visible !== false;
    const locked = record => effective.get(objectKey(record))?.object.locked === true;
    rows = [];
    let remaining = rowLimit, truncated = false;
    function render(node, depth) {
      remaining--;
      const { kind, path, label } = node;
      const open = opened(node);
      const glyph = kind === 'model' ? Package : kind === 'canvas' ? Square :
        kind === 'file' ? fileIcon(path) : kind === 'directory' ? (open ? FolderOpen : Folder) :
        kind === 'object' || kind === 'canvas-record' ? Box : kind === 'canvas-item' ?
          (node.canvasKind === 'scene' ? Layers3 : node.canvasKind === 'view' ? Scan : node.canvasKind === 'generated' ? FileCode : Square) : Layers3;
      const wrap = el('div','tree-row');
      wrap.style.paddingInlineStart = depth * 12 + 'px';
      const arrow = node.children.length ? iconButton(open ? ChevronDown : ChevronRight,
        (open ? 'Collapse ' : 'Expand ') + label, () => toggle(node), 'tree-arrow') : el('span','tree-arrow');
      if (node.children.length) arrow.setAttribute('aria-expanded', String(open));
      arrow.dataset.control = node.key + ':expand';
      const entry = button(label, event => inspect(node, event), 'tree-entry');
      entry.prepend(icon(glyph));
      if (kind === 'canvas-item') entry.append(el('span', 'muted explorer-kind', ' · ' + node.canvasKind));
      entry.dataset.control = node.key;
      if (path) entry.dataset.path = path;
      if (node.virtual) { entry.dataset.virtual = kind; wrap.classList.add('virtual-entry'); }
      entry.title = path ?? (node.canvasKind ? node.canvasKind + ' · ' + label : 'Evaluated · ' + label);
      entry.ondblclick = () => activate(node);
      rows.push({ node, entry });
      wrap.append(arrow, entry);
      const members = !node.canvasId ? node.members ?? [] : [];
      const visible = members.some(shown);
      const isLocked = members.length > 0 && members.every(locked);
      const modelId = kind === 'model' ? node.modelId : undefined;
      const visibility = () => run('scene.visibility', members, !visible, modelId);
      if (members.length) {
        const eye = iconButton(visible ? Eye : EyeOff, (visible ? 'Hide ' : 'Show ') + label, visibility);
        const lock = iconButton(isLocked ? Lock : LockOpen, (isLocked ? 'Unlock ' : 'Lock ') + label,
          () => run('scene.lock', members, !isLocked, modelId));
        lock.setAttribute('aria-pressed', isLocked ? 'true' : members.some(locked) ? 'mixed' : 'false');
        const frame = iconButton(Focus,'Frame ' + label, () => app.frameRecords(members));
        frame.disabled = !visible;
        wrap.append(eye, frame, lock);
      }
      function menu(point) {
        if (path) {
          inspect(node);
          showMenu(entry, [
            { label:'Open', glyph:FolderOpen, action:() => activate(node) },
            { label:'Move or rename', glyph:Move, action:() => run('project.move',path), disabled:path === 'project.json' },
            { label:'Duplicate', glyph:Copy, action:() => run('project.duplicate',path), disabled:path === 'project.json' },
            { label:'Delete', glyph:Trash2, action:() => run('project.delete',path), disabled:path === 'project.json' },
          ], point);
        } else if (members.length) {
          if (!node.record || !selectedObjects(state).some(ref => resolve(ref) === resolve(node.record))) inspect(node);
          showMenu(entry, [
            { label:'Frame', glyph:Focus, action:() => app.frameRecords(members) },
            { label:'Isolate', glyph:Scan, action:() => run('selection.isolate') },
            { label:visible ? 'Hide' : 'Show', glyph:visible ? EyeOff : Eye, action:visibility },
          ], point);
        }
      }
      entry.oncontextmenu = event => { event.preventDefault(); menu(event.clientX || event.clientY ? {x:event.clientX,y:event.clientY} : undefined); };
      entry.onkeydown = event => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) { event.preventDefault(); menu(); }
        if (event.key === 'Enter' && event.ctrlKey) { event.preventDefault(); activate(node); }
      };
      return open ? [wrap, ...renderList(node.children, depth+1, node.key)] : [wrap];
    }
    function renderList(list, depth, key) {
      const limit = limits.get(key) ?? PAGE;
      const result = [];
      for (const node of list.slice(0, limit)) {
        if (remaining <= 0) { truncated = true; break; }
        result.push(...render(node,depth));
      }
      if (remaining > 0 && list.length > limit) {
        const more = button('Show more (' + (list.length-limit) + ')', () => { limits.set(key, limit+PAGE); draw(); }, 'tree-more');
        more.style.marginInlineStart = depth*12 + 'px';
        result.push(more);
      }
      return result;
    }
    tree.replaceChildren(...renderList(nodes,0,'root'));
    if (truncated) tree.append(button('Show more entries', () => { rowLimit += ROW_BATCH; draw(); }, 'tree-more'));
    if (!nodes.length) tree.append(el('p','empty', state.project ? 'No matching entries.' : 'Open a project.'));
    mark();
    if (focus) [...tree.querySelectorAll('[data-control]')].find(item => item.dataset.control === focus)?.focus();
  }
  function update() {
    const project = state.project;
    if (projectFiles !== project?.files) {
      projectFiles = project?.files;
      expanded.clear(); collapsedSearch.clear(); limits.clear();
      mode.value = 'project'; search.value = ''; filter.value = ''; groups.value = layer;
      previousProject = undefined; previousQuery = undefined;
    }
    title.textContent = project?.project.name ?? 'No project open';
    for (const control of [...controls,mode,search,filter,groups]) control.disabled = !project;
    const all = project ? app.records() : [];
    const canvases = (project?.resources.canvas ?? []).map(resource => {
      const draft = canvasDraft(app,resource.descriptor.id);
      return { resource, canvas:draft?.canvas ?? resource.descriptor, generated:state.runtime.canvas(resource.descriptor.id) };
    });
    const canvasSignature = canvases.flatMap(({resource,canvas,generated}) => [resource,canvas,generated?.records,generated?.graphics]);
    const optionRecords = all.concat(canvases.flatMap(({generated}) => generated?.records ?? []));
    if (!same(optionRecords, previousOptions)) { options(optionRecords); previousOptions = optionRecords; }
    const query = JSON.stringify([search.value, filter.value, groups.value, mode.value]);
    if (query !== previousQuery) { collapsedSearch.clear(); limits.clear(); rowLimit = ROW_BATCH; }
    if (project !== previousProject || !same(all, previousRecords) || !same(canvasSignature, previousCanvas) || query !== previousQuery) {
      previousProject = project; previousRecords = all; previousCanvas = canvasSignature; previousQuery = query;
      resolve = objectReferenceKey(all);
      nodes = explorerTree({project, records:all, canvases, text:search.value,
        filterPath:filter.value ? JSON.parse(filter.value) : undefined, groupPath:groups.value ? JSON.parse(groups.value) : [], mode:mode.value});
      previousScene = state.workingScene; previousIsolation = state.modelIsolation;
      draw();
    } else if (previousScene !== state.workingScene || previousIsolation !== state.modelIsolation) {
      previousScene = state.workingScene; previousIsolation = state.modelIsolation;
      draw();
    } else mark();
  }
  search.oninput = filter.onchange = groups.onchange = mode.onchange = update;
  return update;
}
