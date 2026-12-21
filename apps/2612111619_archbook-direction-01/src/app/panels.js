import { Eye, Focus, Trash2, WrapText } from 'lucide';
import { buildCanvasPanel } from './canvas-panel.js';
import { button, el, icon, iconButton, input, toolbar } from './dom.js';
import { selectedObjects, viewerSelectionColor } from './selection.js';
import { createScene } from './scene.js';
import { defaultCamera, viewModelStatus } from '../tools/project/views.js';
import { inspector } from './inspector.js';
import { explorer } from './explorer.js';

function viewer(panel, app) {
  const { state, run, records } = app;
  const frame = el('div', 'viewer-frame model-canvas');
  const overlay = el('canvas', 'viewer-overlay');
  const banner = el('div', 'viewer-caption');
  const summary = el('span', 'muted');
  const editScene = button('Edit Scene', () => run('scene.open'));
  panel.append(toolbar(iconButton(Focus, 'Frame selection or model', () => run('viewer.frame')),
    iconButton(Eye, 'Show all objects', () => run('selection.showAll')), editScene, summary), frame);
  let stage;
  let axis;
  let cameraSignature;
  let displaySignature;
  let displayedRecords;
  let loadedProject;
  let start;
  let selectionColor;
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
    displaySignature = undefined;
    stage.connectControls();
    stage.canvas.tabIndex = 0;
    frame.replaceChildren(stage.canvas, overlay, banner);
    stage.canvas.onpointerdown = (event) => {
      stage.canvas.focus({ preventScroll: true });
      start = event.button === 0 ? [event.clientX, event.clientY] : undefined;
    };
    stage.canvas.onpointermove = (event) => {
      if (start && Math.hypot(event.clientX - start[0], event.clientY - start[1]) > 5) start = undefined;
    };
    stage.canvas.onpointercancel = () => { start = undefined; };
    stage.canvas.onpointerup = (event) => {
      const down = start;
      start = undefined;
      if (event.button || !down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 5) return;
      const append = event.ctrlKey || event.metaKey || event.shiftKey;
      run('selection.set', stage.pick(event), append);
    };
    app.viewport = { frame: (references) => stage.frame(references) };
    stage.onChange(() => {
      overlayNow();
      if (loadedProject !== state.project?.files) return;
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
    editScene.disabled = !state.project;
    if (cameraSignature === undefined || loadedProject !== state.project?.files) {
      loadedProject = state.project?.files;
      stage.setCamera(loadedProject ? app.workingCamera ?? defaultCamera : defaultCamera);
      cameraSignature = JSON.stringify(stage.snapshot());
    }
    const working = { models: state.modelIsolation ? [state.modelIsolation] : 'all',
      legend: state.workingScene?.legend };
    const selection = selectedObjects(state);
    const display = [state.workingScene, state.modelIsolation, state.objectIsolation];
    if (!displaySignature || display.some((value, index) => value !== displaySignature[index]) || displayedRecords !== all) {
      stage.setRecords(all, working, { selection: state.objectIsolation, representation: app.workingRepresentation(all) });
      displaySignature = display;
      displayedRecords = all;
    }
    selectionColor = viewerSelectionColor(overlay);
    stage.setSelection(selection, selectionColor);
    const { ids, message } = viewModelStatus(working, state.project, state.runtime);
    const count = all.reduce((total, record) => total + Number(ids.has(record.modelId)), 0);
    summary.textContent = count ? count + ' objects' : '';
    banner.textContent = state.project ? message : 'Open a project or load the sample from Commands.';
    banner.hidden = !banner.textContent;
    if (app.pendingFrame?.panel === 'viewer') {
      stage.frame(app.pendingFrame.references);
      app.pendingFrame = undefined;
    }
  };
}

function consolePanel(panel, app) {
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
    const entriesToShow = entries().filter(({ label, id }) => (label + ' ' + id).toLowerCase().includes(text)).map((command) => [command, command.available()]);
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
  project: explorer, viewer, inspector,
  canvas: buildCanvasPanel, console: consolePanel, commands: commandsPanel,
};
