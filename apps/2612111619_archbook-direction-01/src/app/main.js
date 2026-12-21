import {
  CircleStop, Copy, Download, Eye, EyeOff, FileText, Focus, FolderOpen,
  FolderPlus, Layers3, ListFilter, Maximize, Monitor, Moon, Move, Play, Plus, RefreshCw, RotateCcw,
  Scan, Shapes, SlidersHorizontal, SquarePlus, Sun, Trash2, WrapText, X, Zap,
} from 'lucide';
import './theme.css';
import './style.css';
import './docking/modular-studio-reference.css';
import { mergeAuthoredProperties, validateAuthoredProperties } from '../core/authored-properties.js';
import { objectRef } from '../core/references.js';
import { createCommands, createContext } from '../core/commands.js';
import { byId, createProject, modelFolder, newModel, openProject, resourceName, saveDraft, sourcePath, transferProjectEntry } from '../tools/project/project.js';
import { addCanvasElement, addCanvasView, canvasElementTypes, copyCanvasItem, newCanvas, validateCanvas } from '../tools/project/canvases.js';
import { canvasDraft } from './canvas-draft.js';
import { copyTree, parentPath, projectPath } from '../tools/project/files.js';
import { memoryProjectFiles } from '../../../../shared/archbook-demo-files.ts';
import { validateDescriptor } from '../tools/project/discover.js';
import { packageSettings } from '../tools/project/package-settings.js';
import { normalizeScene, resolveScene } from '../core/scene-representation.js';
import { requestProjectInspect, requestModelRebuild, requestBuildAll, requestModelInspect,
  requestModelExport, requestCanvasRebuild, requestCanvasExport, requestCanvasPdf } from './project-operations.js';
import { headerToolbar } from './header-toolbar.js';
import { browserProjectFiles } from './browser-files.js';
import { browserRuntime } from './browser-runtime.js';
import { stackContaining } from './docking/layout-core.js';
import { createWorkspace, PANEL_ICONS, PANEL_LABELS } from './docking/layout.js';
import { button, el, field, iconButton, input, select } from './dom.js';
import { commandsPanel, panelDefinitions } from './panels.js';
import { createProjectSession } from './project-session.js';
import { createWorkspacePreferences } from './workspace-preferences.js';
import { projectGuidanceFiles, updateProjectGuidance } from './project-guidance.js';
import { objectKey } from '../core/object-query.js';
import { selectedObjects } from './selection.js';
import { createSourceDrafts, isTextSource, parseSourceJSON as parseJSON, sourceJSON as jsonText } from './source-drafts.js';

const demoBase = './projects/canopy-study/';
const inMemoryDemos = new WeakSet();
const context = createContext();
const { state } = context;
const commands = createCommands();
const outlet = document.querySelector('#workspace');
const status = document.querySelector('#status');
const actionPanel = document.querySelector('#workspace-actions');
const dialog = document.querySelector('#popup');
const panelBody = dialog.querySelector('.popup-body');
const panelTitle = dialog.querySelector('h2');
const panels = {};
const updates = {};
let workspace;
let popup;
let previousFocus;
let updateScheduled = false;
let resolvedScene;
const emptyRecords = Object.freeze([]);
const add = (id, label, icon, execute, available, options = {}) =>
  commands.add({ id, label, icon, execute, available, ...options });

function render() {
  if (updateScheduled) return;
  updateScheduled = true;
  queueMicrotask(() => {
    updateScheduled = false;
    if (popup) updatePopup();
    header.update();
    session.visibleCanvas(panels.canvas?.isConnected ? state.activeCanvas : undefined);
    for (const [id, update] of Object.entries(updates)) {
      if (panels[id].isConnected) Promise.resolve().then(update).catch((error) => {
        status.textContent = error.message;
      });
    }
  });
}

function log(text, type = 'info') {
  const message = String(text);
  status.textContent = message.split('\n', 1)[0];
  status.classList.toggle('error', type === 'error');
  if (state.messages.at(-1)?.text === message && state.messages.at(-1)?.type === type) return;
  context.update({ messages: [...state.messages, { text: message, type }].slice(-120) });
}

function closePopup() {
  if (!dialog.open) return;
  dialog.close();
  popup = undefined;
  previousFocus?.focus({ preventScroll: true });
}

const run = async (id, ...args) => {
  if (popup && id !== 'panel.commands.popup') {
    if (id.startsWith('panel.') && id.endsWith('.open')) args.unshift(popup.stackId);
    closePopup();
  }
  try { return await commands.run(id, ...args); }
  catch (error) { log(error?.message ?? error, 'error'); }
};
const drafts = createSourceDrafts({
  currentFiles: () => state.project?.files,
  editable: () => !session.switching,
  validate(entry, value) {
    const { path } = entry;
    if (!/\.json$/i.test(path)) return;
    const parsed = parseJSON(value);
    if (path === 'project.json') validateDescriptor(parsed);
    if (path.startsWith('models/') && path.endsWith('/model.json')) packageSettings(validateDescriptor(parsed));
    if (path.endsWith('/canvas.json')) validateCanvas(parsed);
    const model = state.project?.models.find(model => sourcePath(model, 'properties.json') === path);
    if (model) {
      validateAuthoredProperties(parsed);
      mergeAuthoredProperties(state.runtime.model(model.descriptor.id)?.generatedRecords ?? [], parsed);
    }
  },
  async saved(label, files) {
    try { await refresh(files); }
    catch (error) { log('Saved ' + label + '. Refresh failed: ' + error.message, 'error'); return; }
    log('Saved ' + label);
  },
  changed: render,
});
window.addEventListener('beforeunload', (event) => {
  if (drafts.entries().length || inMemoryDemos.has(state.project?.files)) { event.preventDefault(); event.returnValue = true; }
});
const preferences = createWorkspacePreferences({ layout: () => workspace.layout, scene: () => state.workingScene, report: log });
const session = createProjectSession({
  context, commands, drafts, preferences, createRuntime: browserRuntime, locks: navigator.locks,
  report: log, changed: render,
  status: message => { status.textContent = message; status.classList.remove('error'); },
  loadLayout: layout => workspace.load(layout),
  clearPresentation() { app.pendingFrame = undefined; app.sourceLine = undefined; resolvedScene = undefined; },
});
const refresh = session.refresh, runProjectWork = session.work;
const saveWorkspace = layout => { if (!session.switching) return preferences.save(layout); };
const app = {
  state, commands, run, render, log, drafts, discardableEntries,
  restoreSelection(selection) { context.update({ selection, objectIsolation: null }); },
  async replaceWorkingScene(scene) {
    if (session.switching) throw new Error('Archbook is switching project folders.');
    await preferences.save(workspace.layout, scene);
    context.update({ workingScene: scene });
  },
  editSource(entry, text, label = entry.path) { drafts.edit(entry, text, label); },
  editCanvas(target, value) {
    if (!target || target.entry.draft !== target.text || target.error) return;
    validateCanvas(value);
    app.editSource(target.entry, jsonText(value), value.name);
  },
  commitDraft(entries) {
    return Promise.resolve().then(() => session.work(() => drafts.saveAll([entries].flat())))
      .catch(error => log('Save: ' + error.message, 'error'));
  },
  get workingCamera() { return preferences.camera; },
  rememberWorkingCamera(camera) { if (!session.switching) preferences.rememberCamera(camera); },
  workingRepresentation(records) {
    if (resolvedScene && resolvedScene.scene === state.workingScene && (resolvedScene.records === records ||
        (resolvedScene.records.length === records.length && resolvedScene.records.every((record, index) => record === records[index])))) return resolvedScene.value;
    const value = resolveScene(records, state.workingScene);
    resolvedScene = { scene: state.workingScene, records, value };
    return value;
  },
  frameRecords(references) {
    app.pendingFrame = { panel: 'viewer', references };
    openPanel('viewer');
  },
  records: () => state.runtime?.records() ?? emptyRecords,
};
const popupPanel = el('section', 'panel panel-commands');
panelBody.append(popupPanel);
const updatePopup = commandsPanel(popupPanel, app, () => popup?.panelsOnly
  ? commands.list().filter(({ id }) => id.startsWith('panel.') && id.endsWith('.open'))
  : commands.list());
function showPopup(panelsOnly = false, stackId = workspace.focusedGroup) {
  if (popup) { closePopup(); return; }
  popup = { panelsOnly, stackId };
  panelTitle.textContent = panelsOnly ? 'Open Panel' : 'Commands';
  previousFocus = document.activeElement;
  const search = popupPanel.querySelector('input');
  search.value = '';
  search.placeholder = panelsOnly ? 'Search panels' : 'Search commands';
  search.setAttribute('aria-label', search.placeholder);
  updatePopup();
  dialog.showModal();
  search.focus();
}
for (const [id, setup] of Object.entries(panelDefinitions)) {
  panels[id] = el('section', 'panel panel-' + id);
  panels[id].dataset.panel = id;
  updates[id] = setup(panels[id], app);
  add('panel.' + id + '.open', 'Open ' + PANEL_LABELS[id], PANEL_ICONS[id], (stackId) => openPanel(id, stackId));
}
add('panel.commands.popup', 'Open Commands Popup', ListFilter, () => showPopup(), undefined,
  { toolbar:false, headerId:'show-commands', headerLabel:'Commands' });
let focusedPanel;
workspace = createWorkspace(outlet, panels, (stack) => {
  const panel = stack?.active;
  if (panel === focusedPanel) return;
  focusedPanel = panel;
  if (panel === 'viewer' && state.selection && state.selection.type !== 'objects') {
    context.update({ selection: null, objectIsolation: null });
  }
  render();
}, (stackId) => showPopup(true, stackId), saveWorkspace);

function openPanel(id, stackId) {
  workspace.activate(id, stackId);
  render();
}
context.subscribe(render);
document.addEventListener('workspace:presentation', render);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) preferences.flush();
});
dialog.querySelector('.popup-header').append(iconButton(X, 'Close popup', closePopup));
dialog.addEventListener('cancel', (event) => { event.preventDefault(); closePopup(); });
dialog.addEventListener('click', (event) => { if (event.target === dialog) closePopup(); });
document.addEventListener('keydown', (event) => {
  const modified = event.ctrlKey || event.metaKey;
  const editable = event.target.closest?.('input, select, textarea, [contenteditable=true]');
  if (modified && !event.altKey && event.code === 'KeyP' && (!dialog.open || popup)) {
    event.preventDefault();
    if (popup) closePopup(); else run('panel.commands.popup');
  }
  if (!dialog.open && !event.altKey && !event.repeat) {
    if (modified && !event.shiftKey && event.code === 'Enter' && !editable && modelActive() && !session.build) {
      event.preventDefault();
      run('model.rebuild');
    }
    if (!modified && !editable && event.target.closest?.('[data-panel=viewer]')) {
      if (event.code === 'KeyF') run('viewer.frame');
      if (event.key === 'Escape') run('selection.clear');
    }
  }
  if (modified && !event.shiftKey && event.code === 'KeyS' &&
      !document.querySelector('dialog[open]')) {
    const panel = event.target.closest?.('[data-panel]')?.dataset.panel ?? focusedPanel;
    const save = panels[panel]?.querySelector(':scope > .toolbar > [data-panel-save]');
    if (save) {
      event.preventDefault();
      event.target.closest?.('input, select, textarea')?.blur();
      setTimeout(() => save.click(), 0);
    }
  }
});
add('workspace.toolbar', 'Edit header toolbar', SlidersHorizontal, () => header.edit(), () => Boolean(state.project),
  { toolbar:false });
const header = headerToolbar(actionPanel, { commands, run, read: () => preferences.headerCommands,
  write: ids => { if (!session.switching) preferences.setHeaderCommands(ids); render(); } });

function ask(title, fields, action = 'Continue', alternate) {
  closePopup();
  return new Promise((resolve) => {
    const formDialog = document.createElement('dialog');
    formDialog.className = 'form-dialog';
    const form = document.createElement('form');
    form.method = 'dialog';
    form.append(el('h2', '', title), ...fields.map(([name, control]) => field(name, control)));
    const controls = el('div', 'toolbar');
    controls.append(button('Cancel', () => formDialog.close('cancel')));
    if (alternate) controls.append(button(alternate, () => formDialog.close('alternate')));
    const submit = el('button', 'primary', action);
    submit.type = 'submit';
    controls.append(submit);
    form.append(controls);
    formDialog.append(form);
    document.body.append(formDialog);
    formDialog.onclose = () => {
      resolve(formDialog.returnValue === 'accept' ? fields.map(([, control]) => control.value)
        : formDialog.returnValue === 'alternate' ? alternate : undefined);
      formDialog.remove();
    };
    form.onsubmit = (event) => { event.preventDefault(); formDialog.close('accept'); };
    formDialog.showModal();
  });
}

function chooseFolder() {
  if (typeof window.showDirectoryPicker !== 'function') throw new Error('Use desktop Chromium or Edge over HTTPS or localhost to open folders.');
  return window.showDirectoryPicker({ mode: 'readwrite', id: 'archbook-project' }).catch((error) => {
    if (error.name === 'AbortError') return undefined;
    throw error;
  });
}

const entryWithin = (path) => (entry) => (entry.paths ?? [entry.path]).some(p => p === path || p.startsWith(path + '/'));

async function confirmDrafts(action, predicate, insideOperation = false) {
  const entries = drafts.entries(predicate);
  if (!entries.length) return true;
  const paths = [...new Set(entries.flatMap(entry => entry.paths))];
  const choice = await ask('Unsaved changes before ' + action + ' · ' + paths.join(', '), [], 'Save', 'Discard');
  if (!choice) return false;
  if (choice === 'Discard') {
    for (const entry of entries) await drafts.discard(entry);
    return true;
  }
  if (insideOperation) await drafts.saveAll(entries);
  else await session.work(() => drafts.saveAll(entries));
  return drafts.entries(predicate).length ? confirmDrafts(action, predicate, insideOperation) : true;
}

const ready = () => Boolean(state.project) && !session.switching;
const modelActive = () => ready() && Boolean(state.activeModel);

add('draft.review', 'Review unsaved drafts', FileText, async () => {
  const entries = drafts.entries();
  const choice = await ask('Review unsaved drafts', [['Draft', select(entries.map((entry, index) =>
    [String(index), entry.label ?? entry.path]))]], 'Review');
  if (!choice) return;
  const entry = entries[Number(choice[0])];
  if (entry.kind === 'file') return editorOpen(entry.path);
  app.restoreSelection(entry.target.selection);
  openPanel('inspector');
}, () => drafts.entries().length > 0);
const nonempty = (value) => {
  if (!value?.trim()) throw new Error('Enter a name.');
  return value.trim();
};
function setTheme(mode) {
  if (mode === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try { localStorage.setItem('archbook:theme', mode); } catch {}
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
  render();
}
try {
  const saved = localStorage.getItem('archbook:theme');
  setTheme(['light', 'dark'].includes(saved) ? saved : 'system');
} catch { setTheme('system'); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (!document.documentElement.dataset.theme) setTheme('system');
});
for (const [mode, label, glyph] of [['system', 'Use system theme', Monitor], ['light', 'Use light theme', Sun], ['dark', 'Use dark theme', Moon]]) {
  add('theme.' + mode, label, glyph, () => setTheme(mode));
}
add('project.open', 'Open project folder', FolderOpen, async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  if (!await confirmProjectSwitch()) return;
  await session.change(() => openProject(browserProjectFiles(handle)));
}, undefined, { headerId:'open-project' });
add('project.create', 'Create project folder', FolderPlus, async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  const result = await ask('Create project', [['Name', input(handle.name)]], 'Create');
  if (result) {
    if (!await confirmProjectSwitch()) return;
    await session.change(() => createProject(browserProjectFiles(handle), nonempty(result[0]), projectGuidanceFiles));
  }
}, undefined, { headerId:'new-project' });
add('project.sample', 'Copy sample project to an empty folder', Copy, async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  if (!await confirmProjectSwitch()) return;
  await session.change(async () => {
    const files = browserProjectFiles(handle);
    if ((await files.list('.')).length) throw new Error('Choose an empty folder for the sample project.');
    await loadCanopy(files);
    for (const [path, content] of Object.entries(projectGuidanceFiles)) await files.write(path, content);
    return openProject(files);
  });
});
async function loadCanopy(files) {
  const manifest = await fetch(demoBase + 'manifest.json');
  if (!manifest.ok) throw new Error('Could not load the sample project.');
  for (const path of await manifest.json()) {
    const response = await fetch(demoBase + projectPath(path).map(encodeURIComponent).join('/'));
    if (!response.ok) throw new Error('Could not load the sample file ' + path);
    await files.write(path, await response.arrayBuffer());
  }
}
async function confirmProjectSwitch() {
  if (!await confirmDrafts('switching projects')) return false;
  if (!inMemoryDemos.has(state.project?.files)) return true;
  return Boolean(await ask('Leave the in-memory demo?', [], 'Leave demo'));
}

add('project.openDemo', 'Open demo', FolderOpen, async () => {
  const choice = await ask('Open demo', [['Demo', select([
    ['bundled', 'Canopy study'], ['local', 'Choose a local demo folder…'],
  ])]], 'Open in memory');
  if (!choice) return;
  const folder = choice[0] === 'local' ? await chooseFolder() : undefined;
  if (choice[0] === 'local' && !folder) return;
  if (!await confirmProjectSwitch()) return;
  await session.change(async () => {
    const files = memoryProjectFiles(projectPath);
    if (folder) await copyTree(browserProjectFiles(folder), files, '.', '.');
    else {
      await loadCanopy(files);
      for (const [path, content] of Object.entries(projectGuidanceFiles)) await files.write(path, content);
    }
    const project = await openProject(files);
    inMemoryDemos.add(files);
    return project;
  });
  log('Demo is in memory. Use Save demo to folder to keep it.');
});
add('project.saveDemo', 'Save demo to folder', Copy, async () => {
  const source = state.project?.files;
  const folder = await chooseFolder();
  if (!folder || !inMemoryDemos.has(source) || state.project?.files !== source || !await confirmDrafts('saving the demo')) return;
  await session.change(async () => {
    const target = browserProjectFiles(folder);
    if ((await target.list('.')).length) throw new Error('Choose an empty folder for the demo.');
    await copyTree(source, target, '.', '.');
    return openProject(target);
  });
}, () => ready() && inMemoryDemos.has(state.project.files));
commands.add({ id:'project.inspect', label:'Inspect project', request:requestProjectInspect });
add('project.refresh', 'Refresh project from disk', RefreshCw, () => session.work(() => refresh()), ready);
add('project.agentGuidance', 'Update Archbook project guidance', FileText, () => runProjectWork(async () => {
  const { files } = state.project;
  if (!await confirmDrafts('updating agent guidance', ({ path }) =>
    path === 'AGENTS.md' || path === '.gitignore' || path.startsWith('.agents/skills/archbook/'), true)) return;
  const customized = await updateProjectGuidance(files, async (path, previous, content) => {
    if (previous !== undefined) return saveDraft(files, path, previous, content);
    try {
      await files.readText(path);
    } catch (error) {
      if (error.name !== 'NotFoundError') throw error;
      return files.write(path, content);
    }
    throw new Error('The file appeared on disk during the guidance update: ' + path);
  }, async (path, previous) => {
    if (await files.readText(path) !== previous) throw new Error('The file changed on disk: ' + path);
    await files.remove(path);
  });
  await refresh(files);
  log(customized.length ? 'Updated project guidance. Review retained custom instructions: ' + customized.join(', ') : 'Updated Archbook project guidance');
}), ready);
add('project.close', 'Close project', X, async () => {
  if (await confirmDrafts('closing the project')) await session.change(null);
}, ready);
add('project.folder', 'Create a project folder', FolderPlus, async () => {
  const result = await ask('Create folder', [['Project-relative path', input('documents/')]], 'Create');
  if (!result) return;
  await session.work(async () => { await state.project.files.mkdir(nonempty(result[0]).replace(/\/$/, '')); await refresh(); });
}, ready);
for (const [id, duplicate] of [['move', false], ['duplicate', true]]) {
  add('project.' + id, (duplicate ? 'Duplicate' : 'Move or rename') + ' project entry', duplicate ? Copy : Move, async (path) => {
    const choices = state.project.tree.map(({ path }) => path);
    if (!path) path = (await ask('Select a project entry', [['Source', select(choices)]], 'Select'))?.[0];
    if (!path) return;
    const result = await ask(duplicate ? 'Duplicate entry' : 'Move entry', [['Destination', input(path)]]);
    if (!result) return;
    const destination = nonempty(result[0]);
    await session.work(async () => {
      if (!duplicate && !await confirmDrafts('moving ' + path, entryWithin(path), true)) return;
      await transferProjectEntry(state.project, path, destination, duplicate);
      const selection = state.selection;
      if (!duplicate && selection?.type === 'resource' && entryWithin(path)(selection)) {
        context.update({ selection: { ...selection, path: destination + selection.path.slice(path.length) } });
      }
      await refresh();
    });
  }, ready, { toolbar:false });
}
add('project.delete', 'Delete project entry', Trash2, async (path) => {
  if (!path) path = (await ask('Select an entry to delete', [['Source', select(state.project.tree.map(({ path }) => path))]], 'Select'))?.[0];
  if (!path || path === 'project.json') return;
  const confirmed = await ask('Delete ' + path + '?', [], 'Delete');
  if (!confirmed) return;
  await session.work(async () => {
    if (!await confirmDrafts('deleting ' + path, entryWithin(path), true)) return;
    await state.project.files.remove(path);
    await refresh();
  });
}, ready, { toolbar:false });
add('workspace.reset', 'Reset panel layout', RotateCcw, () => workspace.reset());
add('workspace.maximize', 'Maximise or restore panel group', Maximize, () => workspace.toggleMaximize(), () => Boolean(workspace.focusedPanel));
add('model.new', 'Create model package', SquarePlus, async () => {
  const result = await ask('Create model', [['Folder inside models/', input('new-model')],
    ['Engine', select(['smlib', 'replicad'])]], 'Create');
  if (!result) return;
  const id = await session.work(async () => {
    const id = await newModel(state.project, nonempty(result[0]), result[1]);
    await refresh(); return id;
  });
  await commands.run('model.activate', id);
}, ready);
add('model.activate', 'Activate model', SlidersHorizontal, async (id) => {
  if (!id) id = (await ask('Activate model', [['Model', select(state.project.models.map((resource) => [resource.descriptor.id, resourceName(resource)]), state.activeModel)]], 'Activate'))?.[0];
  if (!id) return;
  const model = byId(state.project, 'model', id);
  openPanel('viewer');
  context.update({ activeModel: id, modelIsolation: id, objectIsolation: null,
    selection: { type: 'resource', path: modelFolder(model) } });
  app.pendingFrame = { panel: 'viewer' };
}, modelActive);

add('model.rebuild', 'Rebuild active model', Play, (id = state.activeModel) => session.rebuild(id), () => modelActive() && !session.busy, { request:requestModelRebuild });
add('model.buildAll', 'Build All', Layers3, () => session.rebuild(null), () => Boolean(state.project?.models.length) && !session.busy, { request:requestBuildAll });
commands.add({ id:'model.inspect', label:'Inspect Model Objects', request:requestModelInspect });
add('model.force', 'Force rebuild active model', Zap, () => session.rebuild(state.activeModel, {force:true}), () => modelActive() && !session.busy);
add('model.cancel', 'Cancel build', CircleStop, session.cancelBuild, () => Boolean(session.build?.started));
add('model.export', 'Export active model', Download, async (id = state.activeModel, format) => {
  if (!format) format = (await ask('Export model', [['Format', select(['step', '3dm'])]], 'Export'))?.[0];
  if (format) return session.exportModel(id, format);
}, modelActive, { request:requestModelExport });
add('selection.set', 'Select object', Focus, (record, append = false) => {
  const reference = record && { modelId: record.modelId, id: record.id };
  const refs = append ? [...selectedObjects(state)] : [];
  if (reference) {
    const existing = refs.findIndex((candidate) => objectKey(candidate) === objectKey(reference));
    if (existing === -1) refs.push(reference);
    else refs.splice(existing, 1);
  }
  context.update({ selection: refs.length ? { type: 'objects', refs } : null, objectIsolation: refs.length && state.objectIsolation ? refs : null });
}, ready, { contextual:true });
add('selection.group', 'Select objects', Focus, (records, append = false) => {
  const refs = new Map((append ? selectedObjects(state) : []).map((reference) => [objectKey(reference), reference]));
  const remove = append && records.every((record) => refs.has(objectKey(record)));
  for (const { modelId, id } of records) {
    const key = objectKey({ modelId, id });
    if (remove) refs.delete(key);
    else refs.set(key, { modelId, id });
  }
  const selected = [...refs.values()];
  context.update({ selection: selected.length ? { type: 'objects', refs: selected } : null,
    objectIsolation: selected.length && state.objectIsolation ? selected : null });
}, ready, { contextual:true });
add('selection.resource', 'Select project entry', Focus, (path) => {
  if (!path) return;
  const canvas = state.project.resources.canvas.find((resource) => parentPath(resource.path) === path);
  if (canvas && state.project.resources.canvas.filter(({ descriptor }) => descriptor.id === canvas.descriptor.id).length === 1) {
    return commands.run('selection.canvas', canvas.descriptor.id);
  }
  context.update({ selection: { type: 'resource', path } });
}, ready, { contextual:true });
add('selection.clear', 'Clear selection', X, () => {
  const canvasId = focusedPanel === 'canvas' ? state.activeCanvas : null;
  const selection = canvasId ? { type: 'canvas', canvasId } : null;
  context.update({ selection, objectIsolation: null });
}, ready);
add('selection.isolate', 'Isolate selected objects', Scan, () => {
  const refs = selectedObjects(state);
  context.update({ objectIsolation: refs.length ? refs : null });
}, ready);
add('selection.hide', 'Hide selected objects', EyeOff, () => {
  const records = selectedObjects(state);
  if (!records.length) return;
  overrideWorkingObjects(records, undefined, 'visible', false);
  context.update({ selection: null, objectIsolation: null });
}, ready);
add('selection.showAll', 'Show all working Model objects', Eye, () => {
  context.update({ modelIsolation: null, objectIsolation: null });
  const { byObject } = app.workingRepresentation(app.records());
  if ([...byObject.values()].some(({ object }) => !object.visible)) return overrideWorkingObjects([], undefined, 'visible', true);
}, ready);
add('viewer.frame', 'Frame selection or model', Focus, () => app.viewport?.frame(selectedObjects(state)), ready);
add('scene.open', 'Edit working Scene', FileText, () => {
  openPanel('viewer');
  context.update({ selection: { type: 'working-scene' } });
  openPanel('inspector');
}, ready);
async function reloadSources(entries) {
  const files = state.project.files;
  await session.work(async () => {
    if (!await confirmDrafts('reloading the editor', entry => entries.includes(entry), true)) return;
    await refresh(files);
  });
}

async function editorOpen(path, line) {
  if (!path) path = (await ask('Open source file', [['File', select(state.project.tree
    .filter(({ path, kind }) => kind === 'file' && isTextSource(path)).map(({ path }) => path))]], 'Open'))?.[0];
  if (!path) return;
  if (!isTextSource(path)) throw new Error('Choose a text source file.');
  app.sourceLine = Number.isInteger(line) ? { path, line } : undefined;
  context.update({ selection: { type: 'resource', path }, objectIsolation: null });
  openPanel('inspector');
}
add('editor.open', 'Open source file', FolderOpen, editorOpen, ready);
const editorEntries = () => app.editorEntries?.() ?? [];
add('editor.save', 'Save editor changes', FileText, () => app.commitDraft(editorEntries()),
  () => ready() && editorEntries().some(drafts.canSave));
add('editor.reload', 'Reload', RefreshCw, () => reloadSources(editorEntries()),
  () => ready() && editorEntries().length > 0 && !editorEntries().some(entry => entry.running));
function discardableEntries(panel = focusedPanel) {
  if (!ready() || session.busy) return [];
  if (panel !== 'canvas') return editorEntries().filter(drafts.canSave);
  const path = canvasDraft(app, state.activeCanvas)?.entry.path;
  return path ? drafts.entries(entry => entry.path === path).filter(drafts.canSave) : [];
}
add('editor.discard', 'Discard changes', RotateCcw, async (panel) => {
  const entries = discardableEntries(panel);
  if (!entries.length) return;
  await session.work(async () => {
    if (!await ask('Discard changes to ' + entries.map(({ label }) => label).join(', ') + '?', [], 'Discard')) return;
    for (const entry of entries) await drafts.discard(entry);
    await refresh();
  });
}, panel => discardableEntries(panel).length > 0);
add('console.clear', 'Clear diagnostic console', Trash2, () => context.update({ messages: [] }));
add('console.wrap', 'Word wrap', WrapText, () => context.update({ consoleWrap: !state.consoleWrap }),
  undefined, { toolbar:false });

add('selection.canvas', 'Select Canvas item', Focus, (canvasId, canvasItemId, canvasKind) => {
  context.update({ selection: { type: 'canvas', canvasId, canvasItemId, ...(canvasKind && { canvasKind }) }, objectIsolation: null });
}, ready, { contextual:true });
add('canvas.open', 'Open saved Canvas', FolderOpen, async (id) => {
  if (!id) {
    id = (await ask('Open Canvas', [['Canvas', select(state.project.resources.canvas.map(({ path, descriptor }) =>
      [descriptor.id, resourceName({ path })]))]], 'Open'))?.[0];
  }
  if (!id) return;
  byId(state.project, 'canvas', id);
  context.update({ activeCanvas: id });
  await commands.run('selection.canvas', id);
  openPanel('canvas', stackContaining(workspace.layout, 'viewer')?.id);
}, () => ready() && state.project.resources.canvas.length > 0, { toolbar:false });
add('canvas.rebuild', 'Rebuild Canvas', Play, (id = state.selection?.canvasId ?? state.activeCanvas) =>
  session.rebuild(id, { canvas: true }), (id = state.selection?.canvasId ?? state.activeCanvas) =>
  !session.busy && Boolean(canvasDraft(app, id)?.resource),
  { toolbar:false, request:requestCanvasRebuild });
add('canvas.new', 'Create Canvas', Plus, async () => {
  const modeControl = select([['unbounded', 'Unbounded'], ['bounded', 'Bounded']]);
  const widthControl = input('297', 'number');
  const heightControl = input('210', 'number');
  const sizeControls = [widthControl, heightControl];
  function showSize() {
    for (const control of sizeControls) control.closest('label').hidden = modeControl.value !== 'bounded';
  }
  for (const control of sizeControls) control.step = 'any';
  modeControl.onchange = showSize;
  const choice = ask('Create Canvas', [
    ['Name', input('Untitled Canvas')], ['Bounds', modeControl],
    ['Width (mm)', widthControl], ['Height (mm)', heightControl],
    ['Contents', select([['view', 'View and Scene'], ['empty', 'Empty']])],
  ], 'Create');
  showSize();
  const result = await choice;
  if (!result) return;
  const [name, mode, width, height, contents] = result;
  const bounds = mode === 'bounded' ? { width: Number(width), height: Number(height) } : null;
  const id = await runProjectWork(async () => {
    const project = await refresh();
    const canvasId = await newCanvas(project, nonempty(name), bounds, contents === 'view');
    await refresh();
    return canvasId;
  });
  await commands.run('canvas.open', id);
}, ready, { toolbar:false });
const editableCanvas = () => {
  const target = canvasDraft(app, state.activeCanvas);
  return target && !target.error;
};
add('canvas.addView', 'Add Canvas View', Plus, () => {
  const target = canvasDraft(app, state.activeCanvas);
  const canvas = addCanvasView(target.canvas);
  app.editCanvas(target, canvas);
  return commands.run('selection.canvas', state.activeCanvas, canvas.views.at(-1).id);
}, editableCanvas, { toolbar:false });

add('canvas.addElement', 'Add Canvas element', Shapes, async () => {
  const id = state.activeCanvas;
  const files = state.project.files;
  const images = state.project.tree.filter(({ kind, path }) => kind === 'file' && /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(path));
  const types = canvasElementTypes.filter((type) => type !== 'image' || images.length);
  const [type] = await ask('Add Canvas element', [['Type', select(types)]], 'Add') ?? [];
  if (!type) return;
  const path = type === 'image'
    ? (await ask('Choose project image', [['Image', select(images.map(({ path }) => path))]], 'Add'))?.[0]
    : undefined;
  if ((type === 'image' && !path) || state.project?.files !== files || state.activeCanvas !== id) return;
  const target = canvasDraft(app, id);
  if (!target || target.error) return;
  const canvas = addCanvasElement(target.canvas, type, path);
  app.editCanvas(target, canvas);
  return commands.run('selection.canvas', id, canvas.elements.at(-1).id);
}, editableCanvas, { toolbar:false });

add('canvas.copy', 'Copy View or Scene to Canvas', Copy, async (sourceId = state.selection?.canvasId, kind = 'view', itemId = state.selection?.canvasItemId) => {
  if (!itemId) throw new Error('Select a View or Scene to copy.');
  if (!['view', 'scene'].includes(kind)) return;
  const files = state.project.files;
  const targets = state.project.resources.canvas.filter(({ descriptor }) =>
        descriptor.id !== sourceId && canvasDraft(app, descriptor.id)?.error === undefined &&
    state.project.resources.canvas.filter((entry) => entry.descriptor.id === descriptor.id).length === 1);
  if (!targets.length) throw new Error('Create another editable Canvas to receive the copy.');
  const [id] = await ask('Copy ' + (kind === 'view' ? 'View' : 'Scene'), [['Destination Canvas',
    select(targets.map(({ descriptor, path }) => [descriptor.id, descriptor.name + ' (' + parentPath(path) + ')']))]], 'Copy') ?? [];
  if (!id || state.project?.files !== files) return;
  const source = canvasDraft(app, sourceId);
  const target = canvasDraft(app, id);
  if (!source || source.error || !target || target.error) throw new Error('Open valid Canvas sources before copying.');
  const collection = kind === 'view' ? source.canvas.views : source.canvas.scenes;
  if (!collection.some(({ id }) => id === itemId)) throw new Error('The Canvas item has changed.');
  const canvas = copyCanvasItem(source.canvas, target.canvas, kind, itemId);
  app.editCanvas(target, canvas);
  await commands.run('canvas.open', id);
  if (kind === 'view') await commands.run('selection.canvas', id, canvas.views.at(-1).id);
}, ready, { toolbar:false });

function overrideWorkingObjects(records, modelId, property, value) {
  const scope = modelId ? { filter: [{ path: ['modelId'], value: modelId }] }
    : records.length ? { refs: records.map(({ modelId, id }) => objectRef(modelId, id)) } : undefined;
  const scene = normalizeScene(state.workingScene);
  return app.replaceWorkingScene({ ...scene, rules: [...(scene.rules ?? []),
    { ...(scope && { query: scope }), set: { object: { [property]: value } } }] });
}

add('scene.visibility', 'Set working Scene visibility', EyeOff, (records, visible, modelId) => {
  if (!records?.length) return;
  context.update({
    objectIsolation: null,
    modelIsolation: visible && state.modelIsolation && records.some((record) => record.modelId !== state.modelIsolation)
      ? null : state.modelIsolation,
  });
  return overrideWorkingObjects(records, modelId, 'visible', visible);
}, ready, { contextual:true });
add('scene.lock', 'Set working Scene lock', FileText, (records, locked, modelId) =>
  records?.length && overrideWorkingObjects(records, modelId, 'locked', locked), ready, { contextual:true });

add('canvas.export', 'Export saved Canvas', Download, async (id = state.activeCanvas, format) => {
  if (!format) format = (await ask('Export Canvas', [['Format', select(['pdf', 'png'])]], 'Export'))?.[0];
  if (!format) return;
  return session.exportCanvas(id, { format });
}, () => Boolean(canvasDraft(app, state.activeCanvas)?.resource.descriptor.bounds),
  { toolbar:false, request:requestCanvasExport });

add('canvas.exportPdf', 'Export Canvases to one PDF', Download, async () => {
  const files = state.project.files;
  const canvases = state.project.resources.canvas.filter(({ descriptor }) => descriptor.bounds)
    .sort((a, b) => a.descriptor.name.localeCompare(b.descriptor.name, undefined, { numeric: true }));
  const options = canvases.map(({ descriptor }) => [descriptor.id, descriptor.name]);
  const pages = select(options, state.activeCanvas);
  pages.multiple = true;
  pages.required = true;
  pages.size = Math.min(10, pages.length);
  const accepted = await ask('Export Canvases to one PDF', [['Pages in export order', pages]], 'Export PDF');
  if (!accepted || state.project?.files !== files) return;
  return session.exportCanvasPdf(Array.from(pages.selectedOptions, option => option.value), { dpi: 150 });
}, () => ready() && state.project.resources.canvas.some(({ descriptor }) => descriptor.bounds),
  { toolbar:false, request:requestCanvasPdf });

document.querySelector('#version').textContent = 'v' + __ARCHBOOK_VERSION__ + ' · ' + __ARCHBOOK_COMMIT__;
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => log('Offline setup: ' + error.message, 'warning'));
}
render();
