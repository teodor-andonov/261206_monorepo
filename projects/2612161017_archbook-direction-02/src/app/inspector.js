import { ArrowLeft, ArrowRight, FolderOpen, RefreshCw, Undo2 } from 'lucide';
import { validateAuthoredProperties } from '../core/authored-properties.js';
import { objectKey, objectReferenceKey } from '../core/object-query.js';
import { jsonEqual, objectInspection, selectionHistory } from '../core/inspector-data.js';
import { validateScene } from '../core/scene-representation.js';
import { modelFolder, sourcePath } from '../tools/project/project.js';
import { parentPath } from '../tools/project/files.js';
import { findCanvasElement, replaceCanvasElement } from '../tools/project/canvases.js';
import { projectReferenceResolver } from '../tools/project/reference-resolution.js';
import { componentOwner } from '../tools/project/components.js';
import { componentCanvasItem } from '../tools/project/component-canvases.js';
import { resolveCollectionSelection } from '../tools/project/component-views.js';
import { canvasDraft } from './canvas-draft.js';
import { canvasItemProperties, componentConfiguration, inspectedCollection, propertyList, resultPropertyControls } from './component-inspector.js';
import { button, el, iconButton, toolbar } from './dom.js';
import { jsonEditor } from './json-editor.js';
import { panelSave } from './panel-save.js';
import { presetControls } from './preset-inspector.js';
import { representationControls } from './representation-inspector.js';
import { selectedObjects } from './selection.js';
import { sourceEditor } from './source-editor.js';
import { isTextSource, parseSourceJSON, sourceJSON } from './source-drafts.js';

const canvasGroups = { view: 'views', scene: 'scenes', element: 'elements' };

export function inspector(root, app) {
  const heading = el('p', 'source-heading muted');
  const problem = el('p', 'error inspector-error');
  const note = el('p', 'muted inspector-note');
  const empty = el('p', 'empty');
  const typed = el('div', 'typed-inspector');
  const history = selectionHistory();
  let projectFiles, previousSelection, request = 0, target;
  let referenceContext, editorContext, typedKey, typedVersion;

  function error(message = '') { problem.textContent = message; problem.hidden = !message; }
  const back = iconButton(ArrowLeft, 'Previous selection', () => {
    const selection = history.back();
    if (selection) app.restoreSelection(selection);
  });
  const forward = iconButton(ArrowRight, 'Next selection', () => {
    const selection = history.forward();
    if (selection) app.restoreSelection(selection);
  });
  const open = iconButton(FolderOpen, 'Open file', () => app.run('editor.open'));
  const openCanvas = iconButton(FolderOpen, 'Open generated Canvas', () => app.run('component.openCanvas', ...target.canvasTarget));
  const reload = iconButton(RefreshCw, 'Reload', () => app.run('editor.reload'));
  const discard = iconButton(Undo2, 'Discard changes', () => app.run('editor.discard', 'inspector'));
  const pending = () => target && app.drafts.projection(target.key);
  const activeEntries = () => {
    if (!target || projectFiles !== app.state.project?.files || target.selection !== app.state.selection) return [];
    const draft = pending();
    return draft ? [draft] : target.entries ?? [];
  };
  app.editorEntries = activeEntries;
  const save = panelSave(app, activeEntries, () => typed.querySelector(':invalid')?.reportValidity() ?? true);
  const source = sourceEditor(text => {
    if (!target || target.selection !== app.state.selection) return;
    error();
    if (target.entry) app.editSource(target.entry, text);
    else app.drafts.stageProjection(target, text);
    save.update();
    discard.disabled = !app.discardableEntries('inspector').length;
  });
  root.append(toolbar(save.button, reload, discard, back, forward, open, openCanvas, ...source.actions, save.status),
    heading, problem, note, empty, typed, source.host);
  error();

  function follow(ref, code) {
    if (!target || target.selection !== app.state.selection) return;
    const result = code ? { code } : editorContext.resolve(ref);
    if (result.code) return error(result.code + ': ' + ref.$ref);
    if (result.path) return app.run('selection.resource', result.path);
    if (result.item) return app.run('selection.canvas', result.canvasId, result.item.id, result.target.kind);
    const { modelId, id } = result.record;
    return modelId.startsWith('canvas:') ? app.run('selection.canvas', modelId.slice(7), id, 'record') :
      app.run('selection.set', result.record);
  }

  function jsonExtensions({ ownerPath: path, locked }) {
    const { project, runtime } = app.state;
    const canvases = project.resources.canvas;
    const records = app.records();
    const canvasResults = canvases.map(({ descriptor }) => runtime.canvas(descriptor.id)?.records);
    if (referenceContext?.project !== project || referenceContext.records !== records ||
        canvasResults.some((value, index) => value !== referenceContext.canvasResults[index])) {
      const components = new Set(project.components?.map(({ id }) => componentOwner(id)));
      const resolve = projectReferenceResolver(project, id => id.startsWith('canvas:')
        ? runtime.canvas(id.slice(7))?.records : components.has(id)
          ? records.filter(record => record.modelId === id) : runtime.model(id)?.records);
      referenceContext = { project, records, canvasResults, resolve };
    }
    const resource = path && canvases.find(resource => path === resource.path || path.startsWith(parentPath(resource.path) + '/'));
    const descriptor = resource && canvasDraft(app, resource.descriptor.id)?.canvas;
    if (editorContext?.referenceContext !== referenceContext || editorContext.path !== path ||
        editorContext.descriptor !== descriptor || !jsonEqual(editorContext.locked, locked)) {
      const resolver = referenceContext.resolve;
      const resolve = ref => resolver(ref, { path, descriptor });
      const lockedKeys = locked && new Set(locked);
      editorContext = { referenceContext, path, descriptor, locked, resolve,
        extensions: jsonEditor({ resolve, follow, locked: lockedKeys && (key => lockedKeys.has(key)) }) };
    }
    return editorContext.extensions;
  }

  function present(next) {
    if (target?.key !== next.key) error();
    target = { ...next, selection: app.state.selection };
    const projected = pending();
    const document = next.entry || next.json;
    heading.textContent = next.title ?? '';
    heading.hidden = !next.title;
    openCanvas.hidden = !next.canvasTarget;
    note.textContent = next.note ?? '';
    note.hidden = !next.note;
    empty.textContent = document || next.controls ? '' : next.message ?? 'Select a project entity.';
    empty.hidden = Boolean(document || next.controls);
    if (next.controls && (typedKey !== next.key || (typedVersion !== next.version && !typed.contains(window.document.activeElement)))) {
      const open = new Set(typedKey === next.key ? [...typed.querySelectorAll('details[data-disclosure][open]')]
        .map(detail => detail.dataset.disclosure) : []);
      typed.replaceChildren(...next.controls());
      for (const detail of typed.querySelectorAll('details[data-disclosure]')) {
        if (open.has(detail.dataset.disclosure)) detail.open = true;
      }
      typedKey = next.key;
      typedVersion = next.version;
    } else if (!next.controls && typedKey !== undefined) {
      typed.replaceChildren();
      typedKey = typedVersion = undefined;
    }
    typed.hidden = !next.controls;
    source.host.hidden = !document;
    source.update(document ? { key: next.key, path: next.entry?.path, json: next.json, line: next.line,
      text: next.entry?.draft ?? projected?.draft ?? sourceJSON(next.value),
      readOnly: Boolean(projected?.running) || !(next.entry || next.prepare || next.write),
      extensions: next.json ? jsonExtensions(next) : [] } : undefined);
    reload.disabled = !activeEntries().length || activeEntries().some(entry => entry.running);
    discard.disabled = !app.discardableEntries('inspector').length;
    save.update();
  }

  async function update() {
    const { state } = app;
    const { project, selection } = state;
    const ticket = ++request;
    const current = () => ticket === request && project === state.project && selection === state.selection;
    if (projectFiles !== project?.files) {
      projectFiles = project?.files;
      previousSelection = target = referenceContext = editorContext = undefined;
      typedKey = typedVersion = undefined;
      history.reset();
      source.update();
    }
    if (!jsonEqual(previousSelection, selection)) {
      history.remember(selection);
      previousSelection = selection && structuredClone(selection);
      error();
    }
    back.disabled = !history.canBack();
    forward.disabled = !history.canForward();
    open.disabled = !project;
    if (!project || !selection) return present({ key: 'empty' });
    let key;
    try {
      let path, line;
      if (selection.type === 'representation') {
        const { kind, id } = selection;
        const entry = await app.drafts.load(project.files, 'project.json');
        if (!entry || !current()) return;
        const descriptor = parseSourceJSON(entry.draft);
        const item = (kind === 'view' ? descriptor.views : descriptor.scenes)?.[id];
        if (!item) return present({ key: 'missing-representation', message: 'This definition is unavailable.' });
        return present({ key: kind + ':' + id, title: kind === 'view' ? 'View' : 'Scene', entries: [entry],
          version: JSON.stringify([item, descriptor.defaultView, descriptor.defaultScene]) + app.records().length,
          controls: () => representationControls(app, entry, kind, id, item,
            id === (kind === 'view' ? descriptor.defaultView : descriptor.defaultScene)) });
      }
      if (selection.type === 'browser-preset') {
        const entry = await app.drafts.load(project.files, 'project.json');
        if (!entry || !current()) return;
        const descriptor = parseSourceJSON(entry.draft);
        const preset = descriptor.browserPresets?.[selection.presetId];
        if (!preset) return present({ key: 'removed-preset', entries: [entry], message: 'Preset removed. Save to commit the change.' });
        return present({ key: 'preset:' + selection.presetId, title: 'Browser preset', entries: [entry],
          version: entry.draft, controls: () => presetControls(app, entry, selection.presetId, preset,
            descriptor.defaultBrowserPreset === selection.presetId) });
      }
      if (selection.definitionPath) {
        const item = state.components.library().find(item => item.path === selection.definitionPath);
        if (!item) return present({ key: 'missing-definition', message: 'Definition is unavailable.' });
        const { definition, path, sourcePath, hasSource } = item;
        return present({ key: path, title: definition?.name ?? path, version: JSON.stringify(item), controls: () => [
          toolbar(button('Add to Graph', () => app.run('component.add', path)),
            button('Definition source', () => app.run('editor.open', path)),
            ...(hasSource ? [button('Implementation', () => app.run('editor.open', sourcePath))] : [])),
          propertyList('Definition', { behaviour: definition?.behaviour, output: definition?.output, error: item.error,
            instances: state.components.list().filter(component => component.definitionPath === path).length }),
        ] });
      }
      if (selection.componentId && selection.type === 'resource') {
        const component = state.components.inspect(selection.componentId);
        const entry = app.componentDraft(component);
        if (entry) return present({ key: component.path, title: component.name, entries: [entry],
          version: JSON.stringify([entry.draft, component.status, component.error, component.count]),
          controls: () => componentConfiguration(app, component, entry) });
      }
      if (selection.type === 'resource') {
        const model = project.models.find(item => modelFolder(item) === selection.path);
        const canvas = project.resources.canvas.find(item => parentPath(item.path) === selection.path);
        path = model?.path ?? canvas?.path ?? selection.path;
        if ((!app.drafts.get(path) && !project.tree.some(item => item.path === path && item.kind === 'file')) || !isTextSource(path)) {
          return present({ key: path, title: path, message: 'Select a text file or resource descriptor.' });
        }
        line = app.sourceLine?.path === path ? app.sourceLine.line : undefined;
        if (line !== undefined) app.sourceLine = undefined;
      }
      if (selection.type === 'canvas') {
        const draft = canvasDraft(app, selection.canvasId);
        if (!draft) {
          const pending = app.drafts.entries(entry => jsonEqual(entry.target?.selection, selection))[0];
          return present(pending?.target ?? { key: 'missing-canvas', message: 'Canvas is not available.' });
        }
        path = draft.entry.path;
        const { canvasItemId: id, canvasKind: kind } = selection;
        if (kind === 'record' || kind === 'generated') {
          const evaluated = state.runtime.canvas(selection.canvasId);
          const value = kind === 'record' ? evaluated?.records?.find(item => item.id === id) : findCanvasElement(evaluated?.graphics, id);
          if (!value) return present({ key: 'missing-canvas-result', message: 'Generated Canvas result is not available.' });
          const { parts, ...data } = value;
          return present({ key: path + '#' + kind + ':' + id, title: value.name ?? id, ownerPath: path,
            note: 'Generated Canvas result · read-only', json: true, value: data });
        }
        const groups = kind ? [canvasGroups[kind]].filter(Boolean) : Object.values(canvasGroups);
        for (const group of id ? groups : []) {
          key = path + '#' + group + ':' + id;
          const pending = app.drafts.projection(key);
          if (pending) return present(pending.target);
          if (draft.error) continue;
          const value = group === 'elements' ? findCanvasElement(draft.canvas.elements, id) : draft.canvas[group]?.find(item => item.id === id);
          if (!value) continue;
          return present({ key, title: path + ' · ' + (value.name ?? id), ownerPath: path,
            entries: [draft.entry], json: true, value, locked: ['id'], prepare(next) {
              if (next?.id !== id) throw new Error('Canvas item identity is read-only.');
              const canvas = { ...draft.canvas, [group]: group === 'elements'
                ? replaceCanvasElement(draft.canvas[group], id, next)
                : draft.canvas[group].map(item => item.id === id ? next : item) };
              return new Map([[draft.entry, jsonEqual(next, value) ? draft.text : sourceJSON(canvas)]]);
            } });
        }
      }
      if (path) {
        const entry = await app.drafts.load(project.files, path);
        if (!entry || !current()) return;
        return present({ key: entry.key, title: path, entry, entries: [entry], json: /\.json$/i.test(path), ownerPath: path, line });
      }
      if (selection.type === 'working-scene') {
        const value = state.workingScene ?? {};
        return present({ key: 'working-scene', title: 'Working Scene', json: true, value,
          guard: () => state.workingScene === value,
          write: next => app.replaceWorkingScene(validateScene(next)) });
      }
      if (selection.type === 'objects') {
        if (selection.collection && state.components) {
          const { source, collection, refs = [] } = resolveCollectionSelection(project.project, state.components, selection.collection);
          const { role, group } = selection.collection;
          return present({ key: JSON.stringify(selection.collection), title: group?.at(-1) ?? role ?? 'Output',
            version: collection, controls: () => inspectedCollection(app, source, collection, refs) });
        }
        key = JSON.stringify([selection.refs, selection.canvasItemId]);
        const pending = app.drafts.projection(key);
        if (pending) return present(pending.target);
        const all = app.records(), resolve = objectReferenceKey(all);
        const records = new Map(all.map(record => [objectKey(record), record]));
        const chosen = selectedObjects(state).map(ref => records.get(resolve(ref))).filter(Boolean);
        if (!chosen.length) return present({ key: 'missing-object', message: 'Selected Object is not currently available.' });
        const owners = new Set(project.components?.map(({ id }) => componentOwner(id)));
        if (chosen.some(record => owners.has(record.modelId))) {
          const components = new Map(state.components.list().map(component => [componentOwner(component.id), component]));
          const values = chosen.map(({ parts, modelId, canvas, id, name, ...properties }) => properties);
          const [object] = chosen;
          const owner = chosen.length === 1 && components.get(object.modelId);
          const drawing = owner && state.components.canvas(owner.id, object.id);
          const canvasTarget = drawing && [owner.id, object.id];
          const itemId = selection.canvasItemId;
          const item = itemId && drawing && componentCanvasItem(drawing.canvas, itemId);
          if (itemId && !item) return present({ key, canvasTarget, message: 'Canvas item is no longer available.' });
          const title = item?.name ?? object.name ?? object.id;
          const declared = owner?.definition?.exposedProperties ?? {};
          const fieldsForItem = item && (Object.hasOwn(drawing.canvas.edits ?? {}, itemId) ? drawing.canvas.edits[itemId] : []);
          const exposed = (fieldsForItem || Object.keys(declared)).filter(name => Object.hasOwn(declared, name) && Object.hasOwn(object, name));
          const raw = owner && state.components.configurationSource(owner.id);
          const entry = exposed.length && raw !== undefined && !owner.error ? app.componentDraft(owner) : undefined;
          const properties = item ? canvasItemProperties(item, entry ? exposed : [])
            : Object.fromEntries(Object.entries(values[0]).filter(([name]) => !entry || !exposed.includes(name)));
          return present({ key, title: chosen.length === 1 ? title : chosen.length + ' Objects', canvasTarget,
            entries: entry && [entry],
            version: chosen.length === 1 ? JSON.stringify([entry?.draft, entry?.savedText, owner?.status,
              item, properties, exposed.map(name => object[name])]) : all,
            controls: () => chosen.length > 1
              ? values.map((value, index) => propertyList(chosen[index].name ?? chosen[index].id, value, app))
              : [
              resultPropertyControls(app, owner, object, exposed, entry, properties),
              ...(item?.representation ? [toolbar(
                button('Inspect referenced View', () => app.run('presentation.inspect', 'view', item.representation.viewId)),
                button('Inspect referenced Scene', () => app.run('presentation.inspect', 'scene', item.representation.sceneId)),
              )] : []),
              ...(owner ? [toolbar(button('Produced by ' + owner.name, () => app.run('component.configure', owner.id)),
                el('span', 'muted', owner.status))] : []),
            ] });
        }
        const models = new Map(project.models.map(model => [model.descriptor.id, model]));
        const sources = new Map();
        for (const id of new Set(chosen.map(record => record.modelId))) {
          const model = models.get(id);
          if (!model) throw new Error('Selected Model is missing: ' + id);
          const entry = await app.drafts.load(project.files, sourcePath(model, 'properties.json'), '{}\n');
          if (!entry || !current()) return;
          const text = entry.draft;
          const properties = validateAuthoredProperties(parseSourceJSON(text));
          const generated = state.runtime.model(id)?.generatedRecords;
          sources.set(id, { entry, text, properties, generated, dependency: app.drafts.snapshot(entry),
            byId: new Map((generated ?? []).map(record => [record.id, record])) });
        }
        const projection = objectInspection(chosen.map(record => {
          const { byId, properties } = sources.get(record.modelId);
          const { parts, ...generated } = byId.get(record.id) ?? record;
          return { modelId: record.modelId, record: generated, properties };
        }));
        return present({ key, title: chosen.length === 1 ? chosen[0].id : chosen.length + ' Objects',
          ownerPath: sources.size === 1 ? models.get(chosen[0].modelId)?.path : undefined,
          note: chosen.length === 1 ? 'Generated fields are read-only. Authored properties are saved in properties.json.' : 'Common values only. Authored edits apply to all selected Objects.',
          entries: [...sources.values()].map(({ entry }) => entry), json: true, value: projection.value,
          dependencies: [...sources.values()].map(({ dependency }) => dependency),
          guard: () => [...sources].every(([id, { generated }]) => state.runtime?.model(id)?.generatedRecords === generated),
          locked: Object.keys(projection.value).filter(projection.locked),
          prepare: next => new Map([...projection.apply(next)].map(([id, value]) => {
            const { entry, text, properties } = sources.get(id);
            return [entry, jsonEqual(value, properties) ? text : sourceJSON(value)];
          })) });
      }
      present({ key: 'unknown' });
    } catch (e) {
      if (current()) { present({ key: JSON.stringify(selection), message: 'Cannot inspect this selection.' }); error(e.message); }
    }
  }
  return update;
}
