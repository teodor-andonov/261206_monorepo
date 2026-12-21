import { Eye, Focus, Scan, Trash2, WrapText, X } from 'lucide';
import { buildCanvasPanel } from './canvas-panel.js';
import { button, el, icon, iconButton, input, select, toolbar } from './dom.js';
import { selectedObjects, viewerSelectionColor } from './selection.js';
import { createScene } from './scene.js';
import { defaultCamera, viewModelStatus } from '../tools/project/views.js';
import { inspector } from './inspector.js';
import { explorer } from './explorer.js';
import { projectBrowser } from './project-browser.js';
import { definitionEditor } from './definition-editor.js';
import { componentOwner } from '../tools/project/components.js';
import { defaultComponentView } from '../tools/project/component-views.js';
import { activeRepresentation, representationProject, representationSelectors } from './representation-controls.js';
import { representationLegend } from '../tools/project/representations.js';
import { showMenu } from './context-menu.js';

function viewer(panel, app) {
  const { state, run, records } = app;
  const frame = el('div', 'viewer-frame model-canvas');
  const overlay = el('canvas', 'viewer-overlay');
  const banner = el('div', 'viewer-caption');
  const summary = el('span', 'muted viewer-object-count');
  const editScene = button('Edit Scene', () => run('scene.open'));
  const isolate = iconButton(Scan, 'Isolate selection', () => run('selection.isolate'));
  const exitIsolation = iconButton(X, 'Exit isolation', () => run('selection.exitIsolation'));
  const projection = select([['3d', '3D'], ['plan', 'Plan (2D)']], '3d');
  const representations = representationSelectors(app);
  projection.setAttribute('aria-label', 'Viewer projection');
  panel.append(toolbar(iconButton(Focus, 'Frame selection or visible Objects (F)', () => run('viewer.frame')),
    isolate, exitIsolation, iconButton(Eye, 'Show all objects', () => run('selection.showAll')),
    editScene, projection, summary), representations.root, frame);
  let stage;
  let axis;
  let cameraSignature, appliedView;
  let displaySignature;
  let displayedRecords;
  let visibleRecords = [];
  let loadedProject;
  let start, contextStart, contextDragged;
  let selectionColor;
  let spatialCamera, framed;
  projection.onchange = () => {
    if (!stage || !loadedProject) return;
    const plan = projection.value === 'plan';
    stage.setRotationEnabled(!plan);
    if (plan) {
      spatialCamera = stage.snapshot();
      const { target, verticalSize } = spatialCamera;
      const upIndex = axis === 'Y' ? 1 : 2;
      const position = target.map((coordinate, index) => coordinate + (index === upIndex ? verticalSize * 2 : 0));
      stage.setCamera({ projection: 'orthographic', position, target, verticalSize, up: axis === 'Y' ? [0, 0, -1] : [0, 1, 0] });
      stage.frame(selectedObjects(state));
    } else if (spatialCamera) stage.setCamera(spatialCamera);
  };
  function overlayNow() {
    if (!stage || !overlay.width) return;
    const ctx = overlay.getContext('2d');
    ctx.clearRect(0, 0, overlay.width, overlay.height);
    stage.overlay(ctx);
  }
  function resize() {
    if (!stage || !frame.clientWidth || !frame.clientHeight) return;
    if (overlay.width === frame.clientWidth && overlay.height === frame.clientHeight && overlay.dataset.sized) return;
    overlay.width = frame.clientWidth;
    overlay.height = frame.clientHeight;
    overlay.dataset.sized = 'true';
    stage.resize(overlay.width, overlay.height);
    overlayNow();
  }
  function ensureStage() {
    const up = state.project?.project.upAxis ?? 'Z';
    if (stage && axis === up) return;
    stage?.dispose();
    stage = createScene(up);
    delete overlay.dataset.sized;
    axis = up;
    cameraSignature = undefined;
    appliedView = undefined;
    displaySignature = undefined;
    stage.connectControls();
    stage.canvas.tabIndex = 0;
    frame.replaceChildren(stage.canvas, overlay, banner);
    stage.canvas.onpointerdown = (event) => {
      stage.canvas.focus({ preventScroll: true });
      start = event.button === 0 ? [event.clientX, event.clientY] : undefined;
      if (event.button === 2) {
        contextStart = [event.clientX, event.clientY];
        contextDragged = false;
      }
    };
    stage.canvas.onpointermove = (event) => {
      if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) start = undefined;
      if (contextStart && Math.hypot(event.clientX - contextStart[0], event.clientY - contextStart[1]) > 5) contextDragged = true;
    };
    stage.canvas.onpointercancel = () => { start = contextStart = undefined; };
    stage.canvas.onpointerup = (event) => {
      const down = start;
      start = undefined;
      contextStart = undefined;
      if (event.button || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
      const append = event.ctrlKey || event.metaKey || event.shiftKey;
      run('selection.set', stage.pick(event), append);
    };
    stage.canvas.oncontextmenu = event => {
      if (!state.activeScene) return;
      event.preventDefault();
      if (contextDragged) return;
      const record = stage.pick(event);
      const refs = record ? [record] : selectedObjects(state);
      showMenu(stage.canvas, [
        { label: 'Hide', disabled: !refs.length, action: () => run('selection.visibility', refs, false) },
        { label: 'Isolate', disabled: !refs.length, action: () => run('selection.isolate', refs) },
        { label: 'Exit isolation', disabled: !state.objectIsolation, action: () => run('selection.exitIsolation') },
        { label: 'Show all', action: () => run('selection.showAll') },
        { label: 'Frame', action: () => app.frameRecords(refs) },
      ], { x: event.clientX, y: event.clientY });
    };
    app.viewport = { frame: (references) => stage.frame(references) };
    stage.onChange(() => {
      overlayNow();
      if (loadedProject !== state.project?.files || projection.value === 'plan') return;
      const camera = stage.snapshot();
      const signature = JSON.stringify(camera);
      if (signature === cameraSignature) return;
      cameraSignature = signature;
      app.rememberWorkingCamera(camera);
    });
    resize();
  }
  new ResizeObserver(resize).observe(frame);
  return () => {
    if (!panel.isConnected && !stage) return;
    try { ensureStage(); }
    catch (error) { frame.replaceChildren(el('p', 'empty', 'WebGL unavailable: ' + error.message)); return; }
    const all = records();
    const source = representationProject(app);
    const view = source?.views?.[activeRepresentation(app, 'view')];
    const viewSignature = view && JSON.stringify([state.viewActivation, view.camera]);
    representations.update();
    const components = state.components?.list() ?? [];
    const byOwner = new Map(components.map(component => [componentOwner(component.id), component]));
    const selection = selectedObjects(state);
    isolate.disabled = !selection.length;
    exitIsolation.disabled = !state.objectIsolation;
    projection.hidden = Boolean(view) || !components.length;
    editScene.hidden = Boolean(source?.defaultScene);
    editScene.disabled = !state.project;
    if (cameraSignature === undefined || loadedProject !== state.project?.files || appliedView !== viewSignature) {
      loadedProject = state.project?.files;
      projection.value = '3d';
      stage.setRotationEnabled(true);
      framed = false;
      stage.setCamera(view ? view.camera : loadedProject ? app.workingCamera ?? defaultCamera : defaultCamera);
      appliedView = viewSignature;
      if (view && state.temporaryCamera) stage.setCamera(state.temporaryCamera);
      cameraSignature = JSON.stringify(stage.snapshot());
    }
    const scene = app.modelScene();
    const working = { models: state.modelIsolation ? [state.modelIsolation] : 'all', legend: scene?.legend };
    const descriptor = state.project?.project;
    const initialView = defaultComponentView(descriptor);
    const initialInclusion = JSON.stringify([initialView, descriptor?.objectViews?.[initialView],
      initialView === ':outputs' && components.map(({ id, inputs }) => [id, inputs])]);
    const display = [scene, state.modelIsolation, state.objectIsolation, state.workingVisibility,
      state.showAll, initialInclusion, loadedProject];
    if (!displaySignature || display.some((value, index) => value !== displaySignature[index]) || displayedRecords !== all) {
      const visible = app.modelVisibility(all);
      visibleRecords = all.filter(record => visible(record));
      const representation = app.workingRepresentation(all);
      if (state.activeScene) working.legend = representationLegend(representation, visible);
      stage.setRecords(all, working, { visible, representation });
      displaySignature = display;
      displayedRecords = all;
    }
    selectionColor = viewerSelectionColor(overlay);
    stage.setSelection(selection, selectionColor);
    const { ids, message } = byOwner.has(state.modelIsolation) ? { ids: new Set(), message: '' }
      : viewModelStatus(working, state.project, state.runtime);
    const owners = new Set(visibleRecords.map(record => record.modelId));
    const visible = state.modelIsolation ? [byOwner.get(state.modelIsolation)].filter(Boolean)
      : components.filter(component => owners.has(componentOwner(component.id)));
    for (const { id } of visible) ids.add(componentOwner(id));
    const retained = visible.filter(({ status, count }) => status !== 'ready' && count !== undefined)
      .map(({ name, status }) => name + ' (' + status + ')');
    const count = visibleRecords.reduce((total, record) => total + Number(record.parts.length > 0 && ids.has(record.modelId)), 0);
    summary.textContent = count ? count + ' objects' : '';
    const retainedMessage = retained.length ? 'Retained component results: ' + retained.join(', ') : '';
    banner.textContent = state.project ? [message, retainedMessage].filter(Boolean).join(' · ')
      : 'Open a project or load the sample from Commands.';
    banner.hidden = !banner.textContent;
    if (app.pendingFrame?.panel === 'viewer') {
      stage.frame(app.pendingFrame.references);
      app.pendingFrame = undefined;
      framed = true;
    } else if (!view && !framed && visible.length && all.some(record => byOwner.has(record.modelId) && record.parts.length)) {
      if (app.workingCamera === defaultCamera) stage.frame();
      framed = true;
    }
  };
}

export function consolePanel(panel, app) {
  const clear = iconButton(Trash2, 'Clear console', () => app.run('console.clear'));
  const wrap = iconButton(WrapText, 'Word wrap', () => app.run('console.wrap'));
  const output = el('div', 'console-output');
  panel.append(toolbar(clear, wrap), output);
  let previous;
  return () => {
    const { messages, consoleWrap } = app.state;
    wrap.setAttribute('aria-pressed', String(consoleWrap));
    output.classList.toggle('wrap', consoleWrap);
    if (messages === previous) return;
    previous = messages;
    output.replaceChildren(...messages.map(({ text, type }) => el('div', 'log ' + type, text)));
  };
}

export function commandsPanel(panel, app, entries = () => app.commands.list()) {
  const search = input('', 'search');
  search.placeholder = 'Search commands';
  search.setAttribute('aria-label', 'Search commands');
  const list = el('div', 'command-list');
  panel.append(toolbar(search), list);
  let signature;
  const update = () => {
    const text = search.value.toLowerCase();
    const entriesToShow = entries().filter(({ label, id, visible }) =>
      visible() && (label + ' ' + id).toLowerCase().includes(text)).map((command) => [command, command.available()]);
    const next = JSON.stringify(entriesToShow.map(([{ id }, available]) => [id, available]));
    if (signature === next) return;
    signature = next;
    list.replaceChildren(...entriesToShow.map(([command, available]) => {
      const entry = button(command.label, () => app.run(command.id), 'command-entry');
      entry.prepend(icon(command.icon));
      entry.disabled = !available;
      return entry;
    }));
  };
  search.oninput = update;
  search.onkeydown = (event) => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); list.querySelector('button:not(:disabled)')?.click(); }
  };
  return update;
}

export const panelDefinitions = {
  project(panel, app) {
    const entities = el('section', 'panel');
    const legacy = el('section', 'panel');
    panel.append(entities, legacy);
    const renderEntities = projectBrowser(entities, app);
    const renderLegacy = explorer(legacy, app);
    return () => {
      const project = app.state.project;
      const legacyOnly = Boolean(project?.models.length && !project.components.length && !app.state.components?.library().length);
      entities.hidden = legacyOnly;
      legacy.hidden = !legacyOnly;
      if (legacyOnly) renderLegacy();
      else renderEntities();
    };
  },
  viewer, inspector,
  definition: definitionEditor, canvas: buildCanvasPanel, commands: commandsPanel, console: consolePanel,
};
