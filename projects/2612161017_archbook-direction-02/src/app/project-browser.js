import { Box, Download, Ellipsis, Eye, EyeOff, Focus, Layers3, Package, Plus, Scan, Square, Workflow } from 'lucide';
import { collectionGroupIds, queryCollection } from '../core/collection-query.js';
import { objectKey, propertyValue } from '../core/object-query.js';
import { browserPerspectives, defaultBrowserPreset, validateBrowserPresets } from '../tools/project/browser-presets.js';
import { elementTree } from '../tools/project/canvases.js';
import { componentOwner } from '../tools/project/components.js';
import { inspectComponentCollection } from '../tools/project/component-views.js';
import { iconButton, button, el, input, select, toolbar, treeRow } from './dom.js';
import { showMenu } from './context-menu.js';
import { selectedObjects } from './selection.js';
import { parseSourceJSON } from './source-drafts.js';
import { representationProject } from './representation-controls.js';

export function browserDescriptor(app) {
  const entry = app.drafts.get('project.json');
  if (entry) {
    try { return validateBrowserPresets(parseSourceJSON(entry.draft)); }
    catch { /* Keep the last readable project configuration while a raw draft is invalid. */ }
  }
  return app.state.project?.project;
}

export function projectBrowser(panel, app) {
  const { state, run } = app;
  const presetPicker = select([]);
  presetPicker.setAttribute('aria-label', 'Browser preset');
  const edit = iconButton(Ellipsis, 'Edit Browser preset', () => run('browser.inspectPreset', active));
  const add = iconButton(Plus, 'New Browser preset', () => run('browser.newPreset', current()));
  const exportPreset = iconButton(Download, 'Export saved Browser preset', () => run('browser.exportPreset', active));
  const perspectives = toolbar();
  perspectives.classList.add('browser-perspectives');
  perspectives.setAttribute('role', 'group');
  perspectives.setAttribute('aria-label', 'Browser perspective');
  const tabs = browserPerspectives.map(key => button(key, () => { perspective = key; draw(); }));
  perspectives.append(...tabs);
  const search = input('', 'search');
  search.placeholder = 'Search project';
  search.setAttribute('aria-label', search.placeholder);
  const tree = el('div', 'tree project-entities');
  panel.append(toolbar(presetPicker, edit, add, exportPreset), perspectives, toolbar(search), tree);
  let files, active, perspective, renderedRecords, signature;
  let rows = [];
  const expanded = new Map();
  const preset = () => browserDescriptor(app)?.browserPresets?.[active] ?? defaultBrowserPreset;
  const current = () => ({ ...preset(), perspective: perspective ?? preset().perspective });
  const updateExport = () => {
    exportPreset.disabled = !active || !['All', 'Model'].includes(preset().perspective) ||
      !app.commands.get('browser.exportPreset').available() || app.drafts.has(app.drafts.get('project.json'));
  };
  presetPicker.onchange = () => {
    active = presetPicker.value;
    perspective = undefined;
    edit.disabled = !active;
    updateExport();
    draw();
  };
  search.oninput = draw;
  app.revealBrowser = (tab, id) => {
    if (id) active = id;
    perspective = tab;
    search.value = '';
    draw();
  };
  app.activeBrowserPreset = () => active;

  function applySelection() {
    const selection = state.selection, refs = new Set(selectedObjects(state).map(objectKey));
    for (const { entry, node } of rows) {
      const active = node.selected?.(selection, refs) ?? false;
      entry.classList.toggle('selected', active);
      if (active) entry.setAttribute('aria-current', 'true');
      else entry.removeAttribute('aria-current');
    }
  }

  function draw() {
    const project = state.project;
    if (!project) {
      tree.replaceChildren(el('p', 'empty', 'Open a project.'));
      return;
    }
    const components = state.components.list();
    const all = app.records();
    const shown = app.modelVisibility(all);
    const descriptor = browserDescriptor(app);
    const settings = current();
    const tab = settings.perspective;
    const term = search.value.trim().toLowerCase();
    const canvasNodes = [], modelNodes = [], graphNodes = [], viewNodes = [], sceneNodes = [];
    const presentation = representationProject(app);
    for (const [kind, definitions, fallback, nodes, glyph] of [
      ['view', presentation?.views, presentation?.defaultView, viewNodes, Scan],
      ['scene', presentation?.scenes, presentation?.defaultScene, sceneNodes, Layers3],
    ]) {
      for (const [id, { name }] of Object.entries(definitions ?? {})) {
        const select = () => run('presentation.select', kind, id);
        const open = () => run('presentation.activate', kind, id);
        nodes.push({ key: kind + ':' + id, label: name, glyph, note: fallback === id ? 'Default' : '',
          select, open, selected: selection => selection?.type === 'representation' && selection.kind === kind && selection.id === id,
          menu: [{ label: 'Activate', action: open },
            { label: 'Inspect', action: () => run('presentation.inspect', kind, id) },
            { label: 'Set as project default', disabled: fallback === id, action: () => run('presentation.default', kind, id) }] });
      }
    }
    tabs.forEach((control, index) => control.setAttribute('aria-pressed', String(browserPerspectives[index] === tab)));
    const resourceSelected = path => selection => selection?.type === 'resource' && selection.path === path;
    const section = (key, label, glyph, children, expand = true) => ({
      key, label, glyph, children, expand,
    });
    function toggle(key, fallback) {
      expanded.set(key, !(expanded.get(key) ?? fallback));
      draw();
      rows.find(({ node }) => node.key === key)?.disclosure.focus();
    }
    function componentNode(component, children = [], refs = [], collection = false) {
      const { path, id, name, count, status } = component;
      const inspect = () => run('selection.resource', path);
      const open = () => run('component.reveal', path);
      return { key: (collection ? 'collection:' : 'component:') + id, label: name, glyph: Workflow,
        count: collection ? refs.length : count, note: status === 'ready' ? '' : status, selected: resourceSelected(path),
        select: inspect, open, refs, children, expand: collection && components.length < 2,
        menu: [{ label: 'Show in Graph', action: open }, { label: 'Inspect', action: () => run('component.configure', id) },
          { label: 'Evaluate', disabled: app.busy || status === 'planned', action: () => run('component.evaluate', id) }] };
    }
    for (const component of components) {
      const { id, definition } = component;
      const owner = componentOwner(id);
      const collection = state.components.inspect(id).collection;
      const refs = (collection?.objects ?? []).map(object => ({ modelId: owner, id: object.id }));
      const ports = [...Object.keys(definition?.inputs ?? {}), undefined].map(role => {
        const source = inspectComponentCollection(state.components, { componentId: id, role });
        const refs = (source.collection?.objects ?? []).map(object => ({ modelId: componentOwner(source.collection.componentId), id: object.id }));
        const select = () => run('component.selectCollection', { componentId: id, role });
        return { key: JSON.stringify(['port', id, role]), label: role ?? 'Output', glyph: Layers3, count: refs.length, refs, select,
          selected: selection => selection?.collection?.componentId === id && selection.collection.role === role && !selection.collection.group };
      });
      graphNodes.push(componentNode(component, ports, refs));
      if (!collection) continue;
      for (const object of collection.objects) {
        const drawing = state.components.canvas(id, object.id);
        if (!drawing) continue;
        if (preset().perspective === 'Canvases' && settings.components && !settings.components.includes(id)) continue;
        if (preset().perspective === 'Canvases' &&
            !queryCollection({ objects: [object] }, { filter: settings.query?.filter }).objects.length) continue;
        const items = [...drawing.canvas.views, ...elementTree(drawing.canvas.elements)];
        const itemSelected = itemId => selection => selection?.componentCanvas?.componentId === id &&
          selection.componentCanvas.canvasId === object.id && selection.canvasItemId === itemId;
        const itemNode = item => ({
          key: JSON.stringify(['canvas', id, object.id, item.id]), label: item.name ?? item.id, glyph: Square,
          select: () => run('component.selectCanvas', id, object.id, item.id),
          open: () => run('component.openCanvas', id, object.id, item.id), selected: itemSelected(item.id),
        });
        canvasNodes.push({
          key: JSON.stringify(['canvas', id, object.id]), label: drawing.canvas.name, glyph: Square,
          children: items.map(itemNode), selected: itemSelected(undefined),
          select: () => run('component.selectCanvas', id, object.id), open: () => run('component.openCanvas', id, object.id),
          menu: [{ label: 'Open Canvas', action: () => run('component.openCanvas', id, object.id) }],
        });
      }
      if (settings.components && !settings.components.includes(id)) continue;
      const queried = queryCollection({ ...collection, objects: collection.objects.filter(object => !object.canvas) }, settings.query);
      if (!queried.objects.length) continue;
      const objects = new Map(queried.objects.map(object => [object.id, object]));
      const ref = id => ({ modelId: owner, id });
      function objectNode(id) {
        const object = objects.get(id);
        if (!object) return;
        const reference = ref(id);
        const values = (queried.properties ?? []).map(path => propertyValue(object, path) ?? '—');
        return { key: objectKey(reference), label: object.name ?? object.id, glyph: Box, note: values.join(' · '),
          refs: [reference], select: event => run('selection.set', reference, event.ctrlKey || event.metaKey || event.shiftKey),
          selected: (selection, keys) => selection?.type === 'objects' && !selection.collection && !selection.browserGroup &&
            !selection.componentCanvas && keys.has(objectKey(reference)) };
      }
      function groupNodes(groups, path = []) {
        return Object.entries(groups ?? {}).map(([label, members]) => {
          const next = [...path, label];
          const key = JSON.stringify(['group', id, next]);
          const refs = collectionGroupIds(members).filter(id => objects.has(id)).map(ref);
          const children = Array.isArray(members) ? members.map(objectNode).filter(Boolean) : groupNodes(members, next);
          return { key, label, glyph: Layers3, children, count: refs.length, refs,
            select: () => run('browser.selectGroup', key, refs), selected: selection => selection?.browserGroup === key };
        }).filter(group => group.count);
      }
      const groupedIds = new Set(collectionGroupIds(queried.groups ?? {}));
      const children = [...groupNodes(queried.groups), ...queried.objects.filter(object => !groupedIds.has(object.id))
        .map(object => objectNode(object.id))];
      modelNodes.push(componentNode(component, children, refs, true));
    }
    for (const { path, definition, sourcePath, hasSource } of state.components.library()) {
      const label = definition?.name ?? path.split('/').at(-2);
      graphNodes.push({ key: 'definition:' + path, label, glyph: Package, note: 'Definition',
        select: () => run('browser.selectDefinition', path),
        open: () => run('browser.inspectDefinition', path),
        selected: selection => selection?.definitionPath === path,
        menu: [{ label: 'Add to Graph', disabled: !definition || app.busy, action: () => run('component.add', path) },
          { label: 'Definition source', action: () => run('editor.open', path) },
          { label: 'Implementation', disabled: !hasSource, action: () => run('editor.open', sourcePath) },
          { label: 'Delete definition', disabled: app.busy || components.some(item => item.definitionPath === path),
            action: () => run('component.delete', { definitionPath: path }) }] });
    }
    for (const { descriptor } of project.resources.canvas) {
      const id = descriptor.id;
      const itemNode = (item, kind) => ({
        key: JSON.stringify([id, kind, item.id]), label: item.name ?? item.id, glyph: Square,
        select: () => run('selection.canvas', id, item.id, kind),
        open: async () => { await run('canvas.open', id); await run('selection.canvas', id, item.id, kind); },
        selected: selection => selection?.canvasId === id && selection.canvasItemId === item.id && selection.canvasKind === kind,
      });
      const views = (descriptor.views ?? []).map(item => itemNode(item, 'view'));
      const scenes = (descriptor.scenes ?? []).map(item => itemNode(item, 'scene'));
      const children = [...views, ...scenes, ...[...elementTree(descriptor.elements ?? [])].map(item => itemNode(item, 'element'))];
      viewNodes.push(...views);
      sceneNodes.push(...scenes);
      canvasNodes.push({ key: 'saved:' + id, label: descriptor.name, glyph: Square, children,
        select: () => run('selection.canvas', id), open: () => run('canvas.open', id),
        selected: selection => selection?.canvasId === id && !selection.canvasItemId });
    }
    for (const { descriptor, path } of project.models) {
      const records = all.filter(record => record.modelId === descriptor.id);
      modelNodes.push({ key: 'model:' + descriptor.id, label: descriptor.name, glyph: Box, refs: records, count: records.length,
        select: () => run('selection.resource', path), open: () => run('model.activate', descriptor.id),
        selected: resourceSelected(path),
        children: records.map(record => ({ key: objectKey(record), label: record.name ?? record.id, glyph: Box,
          refs: [record], select: () => run('selection.set', record),
          selected: (selection, keys) => selection?.type === 'objects' && keys.has(objectKey(record)) })) });
    }
    const sections = [
      section('Model', 'Model', Box, modelNodes), section('Canvases', 'Canvases', Square, canvasNodes),
      section('Components', 'Components', Workflow, graphNodes), section('Views', 'Views', Scan, viewNodes),
      section('Scenes', 'Scenes', Layers3, sceneNodes),
    ];
    function match(node) {
      const children = (node.children ?? []).map(match).filter(Boolean);
      return !term || children.length || (node.label + ' ' + (node.note ?? '')).toLowerCase().includes(term)
        ? { ...node, children } : undefined;
    }
    const roots = (tab === 'All' ? sections.filter(section => section.children.length)
      : sections.find(section => section.key === tab)?.children ?? []).map(match).filter(Boolean);
    rows = [];
    const previous = tree.scrollTop;
    function drawRow(node, depth) {
      const { key, label, refs = [], children = [], expand = false } = node;
      const open = expanded.get(key) ?? (expand || Boolean(term));
      const control = treeRow({ label, glyph: node.glyph, depth, expanded: open,
        onToggle: children.length ? () => toggle(key, expand || Boolean(term)) : undefined,
        onSelect: node.select, onOpen: node.open });
      const { row, entry } = control;
      entry.dataset.entity = key;
      if (node.count !== undefined || node.note) entry.append(el('span', 'muted explorer-kind',
        [node.count, node.note].filter(value => value !== undefined && value !== '').map(value => ' · ' + value).join('')));
      const visible = refs.some(ref => shown(ref));
      const toggleVisibility = () => run('selection.visibility', refs, !visible);
      const isolate = () => run('selection.isolate', refs);
      const actions = [...(node.menu ?? [])];
      if (refs.length) {
        row.append(iconButton(visible ? Eye : EyeOff, (visible ? 'Hide ' : 'Show ') + label, toggleVisibility),
          iconButton(Scan, 'Isolate ' + label, isolate));
        actions.push({ label: visible ? 'Hide' : 'Show', action: toggleVisibility }, { label: 'Isolate', action: isolate },
          { label: 'Frame', disabled: !visible, action: () => app.frameRecords(refs) });
      }
      if (actions.length) {
        const menu = point => showMenu(entry, actions, point);
        row.oncontextmenu = event => { event.preventDefault(); menu({ x: event.clientX, y: event.clientY }); };
        entry.addEventListener('keydown', event => {
          if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
          event.preventDefault();
          menu();
        });
      }
      rows.push({ ...control, node });
      return [row, ...(open ? children.flatMap(child => drawRow(child, depth + 1)) : [])];
    }
    tree.replaceChildren(...roots.flatMap(node => drawRow(node, 0)));
    if (!roots.length) tree.append(el('p', 'empty', term ? 'No matching entities.' : 'No ' + tab.toLowerCase() + ' entries.'));
    tree.scrollTop = previous;
    applySelection();
  }

  return () => {
    const project = state.project;
    const source = browserDescriptor(app);
    if (files !== project?.files) {
      files = project?.files;
      expanded.clear();
      search.value = '';
      active = source?.defaultBrowserPreset ?? '';
      perspective = undefined;
      signature = undefined;
    }
    if (active && !Object.hasOwn(source?.browserPresets ?? {}, active)) active = '';
    const choices = [['', 'All entities'], ...Object.entries(source?.browserPresets ?? {}).map(([id, item]) => [id, item.name])];
    const presentation = representationProject(app);
    const next = JSON.stringify([choices, current(), state.components?.list(), state.components?.library(), app.modelScene(),
      presentation?.views, presentation?.scenes, presentation?.defaultView, presentation?.defaultScene,
      state.objectIsolation, state.modelIsolation, [...(state.workingVisibility ?? [])], state.showAll, app.busy,
      project?.models.map(item => item.descriptor), project?.resources.canvas.map(item => item.descriptor)]);
    presetPicker.disabled = search.disabled = add.disabled = !project;
    edit.disabled = !project || !active;
    updateExport();
    if (JSON.stringify(choices) !== presetPicker.dataset.choices) {
      presetPicker.dataset.choices = JSON.stringify(choices);
      presetPicker.replaceChildren(...choices.map(([id, label]) => new Option(label, id, false, id === active)));
    }
    presetPicker.value = active ?? '';
    if (signature !== next || renderedRecords !== app.records()) {
      signature = next;
      renderedRecords = app.records();
      draw();
    } else applySelection();
  };
}
