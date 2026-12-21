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
import { normalizeScene } from '../core/scene-representation.js';
import { resolveRepresentation, validateRepresentations } from '../tools/project/representations.js';
import { registerPresentationCommands, representationProject } from './representation-controls.js';
import { requestProjectInspect, requestModelRebuild, requestBuildAll, requestModelInspect,
  requestModelExport, requestCanvasRebuild, requestCanvasExport, requestCanvasPdf } from './project-operations.js';
import { headerToolbar } from './header-toolbar.js';
import { browserProjectFiles } from './browser-files.js';
import { browserComponents, browserRuntime } from './browser-runtime.js';
import { requestBrowserPresetExport, requestComponentCanvasExport, requestComponentEvaluate, requestComponentExport, requestComponentInspect,
  requestComponentViewExport } from './component-operations.js';
import { compatibleComponentInput, componentOwner, componentPaths, validateComponent, validateDefinition } from '../tools/project/components.js';
import { defaultBrowserPreset, validateBrowserPresets } from '../tools/project/browser-presets.js';
import { collectionRefs, defaultComponentView, resolveCollectionSelection, resolveComponentView,
  validateComponentViews } from '../tools/project/component-views.js';
import { addComponent, addPlannedDefinition, copyComponent, removeComponentSource } from '../tools/project/component-authoring.js';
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

const facadeBase = './projects/curved-facade/';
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
    session.visibleCanvas(panels.canvas?.isConnected && !state.activeComponentCanvas ? state.activeCanvas : undefined);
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
    if (path === 'project.json') validateRepresentations(validateBrowserPresets(validateComponentViews(validateDescriptor(parsed))));
    if (componentPaths([{ path, kind: 'file' }]).length) validateComponent(parsed);
    if (path.startsWith('library/') && path.endsWith('/definition.json')) validateDefinition(parsed);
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
  context, commands, drafts, preferences, createRuntime: browserRuntime, createComponents: browserComponents, locks: navigator.locks,
  report: log, changed: render,
  status: message => { status.textContent = message; status.classList.remove('error'); },
  loadLayout: layout => workspace.load(layout),
  clearPresentation() { app.pendingFrame = undefined; app.sourceLine = undefined; resolvedScene = undefined; },
});
const refresh = session.refresh, runProjectWork = session.work;
const saveWorkspace = layout => { if (!session.switching) return preferences.save(layout); };
let recordSources, combinedRecords;
const app = {
  state, commands, run, render, log, drafts, discardableEntries,
  restoreSelection(selection) {
    context.update({ selection });
  },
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
  clearTemporaryCamera() { context.update({ temporaryCamera: null }); },
  rememberWorkingCamera(camera) {
    if (session.switching) return;
    if (state.activeView) context.update({ temporaryCamera: camera });
    else preferences.rememberCamera(camera);
  },
  modelScene() {
    const source = representationProject(app);
    return source?.scenes?.[state.activeScene] ?? source?.scenes?.[source.defaultScene] ?? state.workingScene;
  },
  workingRepresentation(records) {
    const scene = app.modelScene();
    if (resolvedScene && resolvedScene.scene === scene && (resolvedScene.records === records ||
        (resolvedScene.records.length === records.length && resolvedScene.records.every((record, index) => record === records[index])))) return resolvedScene.value;
    const value = resolveRepresentation(records, scene);
    resolvedScene = { scene, records, value };
    return value;
  },
  modelVisibility(records) {
    const { modelIsolation, objectIsolation, workingVisibility, showAll, project, components } = state;
    if (objectIsolation) {
      const keys = new Set(objectIsolation.map(objectKey));
      return record => keys.has(objectKey(record));
    }
    const defaultOutputs = !state.activeScene && components?.list().length && !showAll && !modelIsolation
      ? new Set(resolveComponentView(project.project, components, defaultComponentView(project.project))
        .flatMap(({ collection }) => collection ? collectionRefs(collection).map(objectKey) : [])) : null;
    const representation = app.workingRepresentation(records);
    return record => {
      const key = objectKey(record);
      const explicit = workingVisibility?.get(key);
      if (explicit !== undefined) return explicit;
      if (modelIsolation && record.modelId !== modelIsolation) return false;
      if (showAll) return true;
      return (!defaultOutputs || !record.modelId.startsWith('component:') || defaultOutputs.has(key)) &&
        representation.byObject.get(key)?.object.visible !== false;
    };
  },
  frameRecords(references) {
    if (app.viewport) app.viewport.frame(references);
    else app.pendingFrame = { panel: 'viewer', references };
  },
  get busy() { return session.busy; },
  get autoComponents() { return session.autoComponents; },
  setAutoComponents(enabled) { session.setAutoComponents(enabled); },
  componentDraft(component) {
    const raw = state.components.configurationSource(component.id);
    return raw === undefined ? undefined : drafts.fromSnapshot(component.path, raw);
  },
  editComponent(component, update) {
    const entry = app.componentDraft(component);
    if (!entry) throw new Error('Component configuration is unavailable.');
    const before = validateComponent(parseJSON(entry.draft));
    const after = validateComponent(update(before));
    if (JSON.stringify(before) !== JSON.stringify(after)) app.editSource(entry, jsonText(after), component.name);
  },
  editBrowserPreset(entry, update) {
    const before = parseJSON(entry.draft);
    const after = validateBrowserPresets(update(before));
    if (JSON.stringify(before) !== JSON.stringify(after)) app.editSource(entry, jsonText(after), after.name);
  },
  records() {
    const models = state.runtime?.records() ?? emptyRecords;
    const components = state.components?.records() ?? emptyRecords;
    if (!models.length || !components.length) return components.length ? components : models;
    if (recordSources?.models !== models || recordSources.components !== components) {
      recordSources = { models, components };
      combinedRecords = models.concat(components);
    }
    return combinedRecords;
  },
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
async function sampleFiles(base, include = () => true) {
  const manifest = await fetch(base + 'manifest.json');
  if (!manifest.ok) throw new Error('Could not load the sample project.');
  return Object.fromEntries(await Promise.all((await manifest.json()).filter(include).map(async path => {
    const response = await fetch(base + path);
    if (!response.ok) throw new Error('Could not copy the sample file ' + path);
    return [path, await response.arrayBuffer()];
  })));
}
add('project.create', 'Create project folder', FolderPlus, async () => {
  const handle = await chooseFolder();
  if (!handle) return;
  const result = await ask('Create project', [['Name', input(handle.name)]], 'Create');
  if (result) {
    if (!await confirmProjectSwitch()) return;
    await session.change(async () => createProject(browserProjectFiles(handle), nonempty(result[0]), projectGuidanceFiles,
      await sampleFiles(facadeBase, path => path === 'project.json' || path.startsWith('library/') || path.startsWith('references/'))));
  }
}, undefined, { headerId:'new-project' });
async function copySample(base) {
  const handle = await chooseFolder();
  if (!handle) return;
  if (!await confirmProjectSwitch()) return;
  await session.change(async () => {
    const files = browserProjectFiles(handle);
    if ((await files.list('.')).length) throw new Error('Choose an empty folder for the sample project.');
    for (const [path, content] of Object.entries({ ...await sampleFiles(base), ...projectGuidanceFiles })) {
      await files.write(path, content);
    }
    return openProject(files);
  });
}
add('project.facadeSample', 'Copy curved facade to an empty folder', Copy, () => copySample(facadeBase));
async function confirmProjectSwitch() {
  if (!await confirmDrafts('switching projects')) return false;
  if (!inMemoryDemos.has(state.project?.files)) return true;
  return Boolean(await ask('Leave the in-memory demo?', [], 'Leave demo'));
}

add('project.openDemo', 'Open demo', FolderOpen, async () => {
  const choice = await ask('Open demo', [['Demo', select([
    ['bundled', 'Curved facade'], ['local', 'Choose a local demo folder…'],
  ])]], 'Open in memory');
  if (!choice) return;
  const folder = choice[0] === 'local' ? await chooseFolder() : undefined;
  if (choice[0] === 'local' && !folder) return;
  if (!await confirmProjectSwitch()) return;
  await session.change(async () => {
    const files = memoryProjectFiles(projectPath);
    if (folder) await copyTree(browserProjectFiles(folder), files, '.', '.');
    else {
      for (const [path, content] of Object.entries(await sampleFiles(facadeBase))) {
        await files.write(path, content);
      }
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
const hasLegacyModels = () => Boolean(state.project?.models.length);
const hasSavedCanvases = () => Boolean(state.project?.resources.canvas.length);
const legacyAuthoring = () => ready() && (hasLegacyModels() || hasSavedCanvases());
add('model.new', 'Create model package', SquarePlus, async () => {
  const result = await ask('Create model', [['Folder inside models/', input('new-model')],
    ['Engine', select(['smlib', 'replicad'])]], 'Create');
  if (!result) return;
  const id = await session.work(async () => {
    const id = await newModel(state.project, nonempty(result[0]), result[1]);
    await refresh(); return id;
  });
  await commands.run('model.activate', id);
}, legacyAuthoring, { visible: legacyAuthoring });
add('model.activate', 'Activate model', SlidersHorizontal, async (id) => {
  if (!id) id = (await ask('Activate model', [['Model', select(state.project.models.map((resource) => [resource.descriptor.id, resourceName(resource)]), state.activeModel)]], 'Activate'))?.[0];
  if (!id) return;
  const model = byId(state.project, 'model', id);
  openPanel('viewer');
  context.update({ activeModel: id, modelIsolation: id, objectIsolation: null,
    selection: { type: 'resource', path: modelFolder(model) } });
  app.pendingFrame = { panel: 'viewer' };
}, modelActive, { visible: hasLegacyModels });

add('model.rebuild', 'Rebuild active model', Play, (id = state.activeModel) => session.rebuild(id), () => modelActive() && !session.busy,
  { visible: hasLegacyModels, request: requestModelRebuild });
add('model.buildAll', 'Build All', Layers3, () => session.rebuild(null), () => hasLegacyModels() && !session.busy,
  { visible: hasLegacyModels, request: requestBuildAll });
commands.add({ id:'model.inspect', label:'Inspect Model Objects', request:requestModelInspect });
add('model.force', 'Force rebuild active model', Zap, () => session.rebuild(state.activeModel, {force:true}),
  () => modelActive() && !session.busy, { visible: hasLegacyModels });
const componentsReady = () => ready() && Boolean(state.project.components.length) && !session.busy;
const authorComponents = () => ready() && !session.busy;
const selectComponent = id => commands.run('selection.resource', 'components/' + id + '.json');
async function componentChange(change) {
  return session.work(async () => {
    await refresh();
    try { return await change(state.project); }
    finally { await refresh(); }
  });
}
add('component.reveal', 'Show component in Graph', Focus, path => {
  openPanel('definition', stackContaining(workspace.layout, 'viewer')?.id);
  if (path) {
    app.revealComponent(path);
    return commands.run('selection.resource', path);
  }
}, ready, { contextual: true });
add('component.configure', 'Inspect component', Focus, id => {
  selectComponent(id);
  openPanel('inspector');
}, ready, { contextual: true });
add('component.connect', 'Change component connection', Layers3, (id, role, sourceId) => {
  const entries = state.components.list();
  const byId = new Map(entries.map(component => [component.id, component]));
  const target = byId.get(id);
  if (!target || !Object.hasOwn(target.definition?.inputs ?? {}, role)) throw new Error('Input role is unavailable.');
  if (sourceId) {
    const source = byId.get(sourceId);
    if (source && !compatibleComponentInput(target.definition, role, source.definition)) {
      throw new Error(source.name + ' does not produce a compatible collection for ' + role + '.');
    }
    const pending = new Set([sourceId]);
    for (const upstreamId of pending) {
      if (upstreamId === id) throw new Error('This connection would create a dependency cycle.');
      const upstream = byId.get(upstreamId);
      if (!upstream) throw new Error('Missing component ' + upstreamId + '.');
      const draft = app.componentDraft(upstream);
      const inputs = draft ? validateComponent(parseJSON(draft.draft)).inputs : upstream.inputs;
      for (const input of Object.values(inputs ?? {})) pending.add(input);
    }
  }
  app.editComponent(target, before => {
    const inputs = { ...before.inputs };
    if (sourceId) inputs[role] = sourceId;
    else delete inputs[role];
    return { ...before, inputs };
  });
  selectComponent(id);
  openPanel('inspector');
}, authorComponents, { contextual: true });
add('component.add', 'Add linked component', Plus, async path => {
  const id = await componentChange(project => addComponent(project, path));
  return selectComponent(id);
}, authorComponents, { contextual: true });
function declaration(text, typed = false) {
  return Object.fromEntries(text.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const split = line.indexOf(':');
    const name = line.slice(0, split).trim(), description = line.slice(split + 1).trim();
    if (split < 1 || !name || !description) throw new Error('Enter one name: description per line.');
    const match = typed && /^(number|string|boolean)(?:\s*\|\s*(.+))?$/.exec(description);
    return [name, match ? { type: match[1], ...(match[2] && { description: match[2] }) } : description];
  }));
}
add('component.plan', 'Create planned component', Plus, async (libraryOnly = false) => {
  const result = await ask(libraryOnly ? 'Create planned definition' : 'Create planned component', [
    ['Name', input()], ['Intended behaviour', el('textarea')],
    ['Input roles (one name: description per line)', el('textarea')],
    ['Parameters (one name: type | description per line)', el('textarea')],
    ['Expected output', el('textarea')],
  ], 'Create');
  if (!result) return;
  const [name, behaviour, roles, parameters, output] = result;
  const specification = { name: nonempty(name), behaviour: nonempty(behaviour), output: nonempty(output),
    inputs: declaration(roles), parameters: declaration(parameters, true) };
  const created = await componentChange(async project => {
    const definitionPath = await addPlannedDefinition(project, specification);
    return libraryOnly ? definitionPath : addComponent(project, definitionPath);
  });
  return libraryOnly ? commands.run('selection.resource', created)
    : commands.run('component.reveal', 'components/' + created + '.json');
}, authorComponents);
add('component.copy', 'Copy component', Copy, async (id, mode) => {
  const copy = await componentChange(async project => {
    const current = state.components.inspect(id);
    const affected = entry => entryWithin(current.path)(entry) ||
      (mode !== 'linked' && entryWithin(parentPath(current.definitionPath))(entry));
    if (!await confirmDrafts('copying ' + current.name, affected, true)) return;
    return copyComponent(state.project, id, mode);
  });
  if (copy) return selectComponent(copy);
}, componentsReady, { contextual: true });
add('component.delete', 'Delete component or definition', Trash2, async ({ id, definitionPath }) => {
  const path = definitionPath ?? 'components/' + id + '.json';
  const message = id ? 'Delete ' + path + '?' : 'Remove ' + path + ' from the library? Implementation files will stay in the project.';
  if (!await ask(message, [], 'Delete')) return;
  return componentChange(async () => {
    if (!await confirmDrafts('deleting ' + path, entryWithin(path), true)) return;
    await removeComponentSource(state.project, { id, definitionPath });
  });
}, authorComponents, { contextual: true });
add('component.selectCollection', 'Select component collection', Focus, (collection, group) => {
  const target = { ...collection, group };
  const { refs = [] } = resolveCollectionSelection(state.project.project, state.components, target);
  context.update({ selection: { type: 'objects', refs, collection: target } });
}, ready, { contextual: true });
add('browser.openCanvases', 'Browse Canvases', Layers3, () => {
  openPanel('project');
  app.revealBrowser?.('Canvases');
}, () => ready() && Boolean(state.project.components.length));
add('browser.selectGroup', 'Select Browser group', Layers3, (browserGroup, records) => {
  const refs = records.map(({ modelId, id }) => ({ modelId, id }));
  context.update({ selection: { type: 'objects', refs, browserGroup } });
}, ready, { contextual: true });
add('browser.selectDefinition', 'Select definition', Layers3, definitionPath => {
  context.update({ selection: { type: 'resource', path: definitionPath, definitionPath } });
}, ready, { contextual: true });
add('browser.inspectDefinition', 'Inspect definition', Layers3, path => {
  commands.run('browser.selectDefinition', path);
  openPanel('inspector');
}, ready, { contextual: true });
add('browser.inspectPreset', 'Inspect Browser preset', Layers3, presetId => {
  if (!presetId) return;
  context.update({ selection: { type: 'browser-preset', presetId } });
  openPanel('inspector');
}, ready, { contextual: true });
add('browser.newPreset', 'New Browser preset', Plus, async (preset = defaultBrowserPreset) => {
  const entry = await drafts.load(state.project.files, 'project.json');
  if (!entry) return;
  const previous = parseJSON(entry.draft).browserPresets ?? {};
  const base = preset.name === defaultBrowserPreset.name ? 'New preset' : preset.name + ' copy';
  let id = 'preset';
  for (let suffix = 2; Object.hasOwn(previous, id); suffix++) id = 'preset-' + suffix;
  app.editBrowserPreset(entry, project => ({ ...project, browserPresets: { ...previous, [id]: { ...preset, name: base } } }));
  app.revealBrowser?.(undefined, id);
  return commands.run('browser.inspectPreset', id);
}, ready, { contextual: true });
add('browser.exportPreset', 'Export Browser preset', Download, async id => {
  const format = (await ask('Export Browser preset', [['Format', select(['3dm', 'step'])]], 'Export'))?.[0];
  if (format) return session.exportComponentView(id, format, { browserPreset: true });
}, componentsReady, { contextual: true, request: requestBrowserPresetExport });
add('component.evaluateAll', 'Evaluate All', Layers3, () => session.evaluateComponents(null), componentsReady,
  { request: requestComponentEvaluate(true) });
add('component.evaluate', 'Evaluate component', Play, id => session.evaluateComponents(id), componentsReady,
  { contextual: true, request: requestComponentEvaluate(false) });
add('component.force', 'Force evaluate component', Zap, id => session.evaluateComponents(id, { force: true }), componentsReady,
  { contextual: true });
add('component.export', 'Export component collection', Download, id => session.exportCollection(id), componentsReady,
  { contextual: true, request: requestComponentExport });
add('component.exportView', 'Export Object view', Download, (id, format) => session.exportComponentView(id, format), componentsReady,
  { contextual: true, request: requestComponentViewExport });
commands.add({ id: 'component.inspect', label: 'Inspect component', request: requestComponentInspect });
add('component.selectCanvas', 'Select generated Canvas item', Focus, (componentId, canvasId, itemId) => {
  const componentCanvas = { componentId, canvasId };
  context.update({ selection: {
    type: 'objects', refs: [{ modelId: componentOwner(componentId), id: canvasId }], componentCanvas, canvasItemId: itemId,
  } });
}, ready, { contextual: true });
add('component.openCanvas', 'Open generated Canvas', Focus, (componentId, canvasId, itemId) => {
  context.update({ activeComponentCanvas: { componentId, canvasId } });
  commands.run('component.selectCanvas', componentId, canvasId, itemId);
  openPanel('canvas', stackContaining(workspace.layout, 'viewer')?.id);
}, ready, { toolbar: false });
add('component.exportCanvas', 'Export generated Canvas', Download, async ({ componentId, canvasId }, format) => {
  const files = state.project.files;
  if (!format) format = (await ask('Export Canvas', [['Format', select(['pdf', 'png'])]], 'Export'))?.[0];
  if (format && files === state.project?.files) return session.exportComponentCanvas({ componentId, canvasId, format });
}, componentsReady, { toolbar: false, request: requestComponentCanvasExport });
add('model.cancel', 'Cancel build', CircleStop, session.cancelBuild, () => Boolean(session.build?.started),
  { visible: legacyAuthoring });
add('model.export', 'Export active model', Download, async (id = state.activeModel, format) => {
  if (!format) format = (await ask('Export model', [['Format', select(['step', '3dm'])]], 'Export'))?.[0];
  if (format) return session.exportModel(id, format);
}, modelActive, { visible: hasLegacyModels, request: requestModelExport });
add('selection.set', 'Select object', Focus, (record, append = false) => {
  const reference = record && { modelId: record.modelId, id: record.id };
  const refs = append && state.selection?.type === 'objects' && !state.selection.collection &&
    !state.selection.browserGroup && !state.selection.componentCanvas
    ? [...selectedObjects(state)] : [];
  if (reference) {
    const existing = refs.findIndex((candidate) => objectKey(candidate) === objectKey(reference));
    if (existing === -1) refs.push(reference);
    else refs.splice(existing, 1);
  }
  context.update({ selection: refs.length ? { type: 'objects', refs } : null });
}, ready, { contextual:true });
add('selection.group', 'Select objects', Focus, (records, append = false) => {
  const previous = append && state.selection?.type === 'objects' && !state.selection.collection &&
    !state.selection.browserGroup && !state.selection.componentCanvas ? selectedObjects(state) : [];
  const refs = new Map(previous.map((reference) => [objectKey(reference), reference]));
  const remove = append && records.every((record) => refs.has(objectKey(record)));
  for (const { modelId, id } of records) {
    const key = objectKey({ modelId, id });
    if (remove) refs.delete(key);
    else refs.set(key, { modelId, id });
  }
  const selected = [...refs.values()];
  context.update({ selection: selected.length ? { type: 'objects', refs: selected } : null });
}, ready, { contextual:true });
add('selection.resource', 'Select project entry', Focus, (path) => {
  if (!path) return;
  const canvas = state.project.resources.canvas.find((resource) => parentPath(resource.path) === path);
  if (canvas && state.project.resources.canvas.filter(({ descriptor }) => descriptor.id === canvas.descriptor.id).length === 1) {
    return commands.run('selection.canvas', canvas.descriptor.id);
  }
  const component = state.components?.list().find(item => item.path === path);
  context.update({ selection: { type: 'resource', path, ...(component && { componentId: component.id }) } });
}, ready, { contextual:true });
add('selection.clear', 'Clear selection', X, () => {
  context.update({ selection: null });
}, ready);
add('selection.isolate', 'Isolate objects', Scan, (refs = selectedObjects(state)) => {
  if (refs.length) context.update({ objectIsolation: refs });
}, ready);
add('selection.exitIsolation', 'Exit isolation', X, () => context.update({ objectIsolation: null }),
  () => Boolean(state.objectIsolation));
add('selection.visibility', 'Set model visibility', Eye, (refs, visible) => {
  if (state.objectIsolation) {
    const isolated = new Map(state.objectIsolation.map(ref => [objectKey(ref), ref]));
    for (const ref of refs) {
      if (visible) isolated.set(objectKey(ref), ref);
      else isolated.delete(objectKey(ref));
    }
    context.update({ objectIsolation: [...isolated.values()] });
    return;
  }
  const workingVisibility = new Map(state.workingVisibility);
  for (const ref of refs) workingVisibility.set(objectKey(ref), visible);
  context.update({ workingVisibility });
}, ready, { contextual: true });
add('selection.hide', 'Hide selected objects', EyeOff, () => {
  const records = selectedObjects(state);
  if (!records.length) return;
  return commands.run('selection.visibility', records, false);
}, ready);
add('selection.showAll', 'Show all Objects', Eye, () => {
  context.update({ modelIsolation: null, objectIsolation: null, workingVisibility: null, showAll: true });
}, ready);
add('viewer.frame', 'Frame selection or visible Objects', Focus, () => app.viewport?.frame(selectedObjects(state)), ready);
add('scene.open', 'Edit working Scene', FileText, () => {
  openPanel('viewer');
  context.update({ selection: { type: 'working-scene' } });
  openPanel('inspector');
}, () => ready() && !state.project.project.defaultScene);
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
  context.update({ selection: { type: 'resource', path } });
  openPanel('inspector');
}
add('editor.open', 'Open source file', FolderOpen, editorOpen, ready);
const editorEntries = () => app.editorEntries?.() ?? [];
add('editor.save', 'Save editor changes', FileText, () => app.commitDraft(editorEntries()),
  () => ready() && !session.busy && editorEntries().some(drafts.canSave));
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
  context.update({ selection: { type: 'canvas', canvasId, canvasItemId, ...(canvasKind && { canvasKind }) } });
}, ready, { contextual:true });
add('canvas.open', 'Open saved Canvas', FolderOpen, async (id) => {
  if (!id) {
    id = (await ask('Open Canvas', [['Canvas', select(state.project.resources.canvas.map(({ path, descriptor }) =>
      [descriptor.id, resourceName({ path })]))]], 'Open'))?.[0];
  }
  if (!id) return;
  byId(state.project, 'canvas', id);
  context.update({ activeCanvas: id, activeComponentCanvas: null });
  await commands.run('selection.canvas', id);
  openPanel('canvas', stackContaining(workspace.layout, 'viewer')?.id);
}, () => ready() && hasSavedCanvases(), { visible: hasSavedCanvases, toolbar: false });
add('canvas.rebuild', 'Rebuild Canvas', Play, (id = state.selection?.canvasId ?? state.activeCanvas) =>
  session.rebuild(id, { canvas: true }), (id = state.selection?.canvasId ?? state.activeCanvas) =>
  !session.busy && Boolean(canvasDraft(app, id)?.resource),
  { visible: hasSavedCanvases, toolbar: false, request: requestCanvasRebuild });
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
}, legacyAuthoring, { visible: legacyAuthoring, toolbar: false });
const editableCanvas = () => {
  const target = canvasDraft(app, state.activeCanvas);
  return target && !target.error;
};
add('canvas.addView', 'Add Canvas View', Plus, () => {
  const target = canvasDraft(app, state.activeCanvas);
  const canvas = addCanvasView(target.canvas);
  app.editCanvas(target, canvas);
  return commands.run('selection.canvas', state.activeCanvas, canvas.views.at(-1).id);
}, editableCanvas, { visible: hasSavedCanvases, toolbar: false });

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
}, editableCanvas, { visible: hasSavedCanvases, toolbar: false });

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
  { visible: hasSavedCanvases, toolbar: false, request: requestCanvasExport });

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
  { visible: hasSavedCanvases, toolbar: false, request: requestCanvasPdf });

document.querySelector('#version').textContent = 'v' + __ARCHBOOK_VERSION__ + ' · ' + __ARCHBOOK_COMMIT__;
registerPresentationCommands({ app, add, context, openPanel, ask, ready });
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((error) => log('Offline setup: ' + error.message, 'warning'));
}
render();
