import { Copy, Download, FolderOpen, Orbit, Play, ScanLine, Shapes, Square, Undo2 } from 'lucide';
import { canvasElementContains, canvasModelIds, elementTree } from '../tools/project/canvases.js';
import { viewModelStatus } from '../tools/project/views.js';
import { canvasDraft } from './canvas-draft.js';
import { createCanvasComposition } from './canvas-composition.js';
import { button, el, iconButton, toolbar } from './dom.js';
import { panelSave } from './panel-save.js';
import { drawCanvasElement, loadElementImages, releaseElementImages } from './canvas-artwork.js';
import { createScene } from './scene.js';
import { selectedObjects, viewerSelectionColor } from './selection.js';

export function buildCanvasPanel(panel, app) {
  const { state, run } = app;
  const current = () => state.activeComponentCanvas ? undefined : canvasDraft(app, state.activeCanvas);
  const drawing = () => {
    const target = state.activeComponentCanvas;
    return target && state.components?.canvas(target.componentId, target.canvasId);
  };
  const selectedKind = () => state.selection?.canvasId === state.activeCanvas ? state.selection?.canvasKind : undefined;
  const selected = () => {
    const { selection, activeComponentCanvas } = state;
    if (activeComponentCanvas) {
      const target = selection?.componentCanvas;
      return target?.componentId === activeComponentCanvas.componentId && target?.canvasId === activeComponentCanvas.canvasId
        ? selection.canvasItemId : undefined;
    }
    if (selection?.canvasId === state.activeCanvas && !['record','generated','scene'].includes(selectedKind())) return selection?.canvasItemId;
  };
  const selectItem = (id, kind) => state.activeComponentCanvas
    ? run('component.selectCanvas', state.activeComponentCanvas.componentId, state.activeComponentCanvas.canvasId, id)
    : run('selection.canvas', state.activeCanvas, id, kind);
  const save = panelSave(app, () => current()?.entry);
  const discard = iconButton(Undo2, 'Discard changes', () => run('editor.discard', 'canvas'));
  const open = iconButton(FolderOpen, 'Open saved Canvas', () => run('canvas.open'));
  const create = iconButton(Square, 'Create Canvas', () => run('canvas.new'));
  const rebuild = iconButton(Play, 'Rebuild Canvas', () => run('canvas.rebuild', state.activeCanvas));
  const addView = iconButton(ScanLine, 'Add View', () => run('canvas.addView'));
  const addElement = iconButton(Shapes, 'Add Canvas element', () => run('canvas.addElement'));
  const navigate = iconButton(Orbit, 'Navigate View', () => {
    const id = selected() ?? current()?.canvas.views[0]?.id;
    setNavigation(id === navigating ? undefined : id);
    stages.get(navigating)?.stage.canvas.focus();
  });
  const exportButton = iconButton(Download, 'Export Canvas', () => state.activeComponentCanvas
    ? run('component.exportCanvas', state.activeComponentCanvas) : run('canvas.export'));
  const producer = button('Component source', () => run('editor.open', drawing()?.sourcePath));
  const copy = iconButton(Copy, 'Copy View or Scene to Canvas', () =>
    run('canvas.copy', state.activeCanvas, selectedKind() === 'scene' ? 'scene' : 'view', state.selection.canvasItemId));
  const name = button('', () => selectItem(), 'reference-link');
  name.title = 'Inspect Canvas';
  const space = el('div', 'canvas-space');
  const sheet = el('div', 'viewer-frame canvas-sheet');
  const caption = el('div', 'viewer-caption');
  const empty = el('p', '', 'Open or create a Canvas.');
  const browse = button('Browse Canvases', () => run('browser.openCanvases'));
  const emptyState = el('div', 'canvas-empty empty');
  emptyState.append(empty, browse);
  space.append(sheet, caption, emptyState);
  sheet.addEventListener('click', (event) => { if (event.target === sheet) selectItem(); });
  panel.append(toolbar(open, create, save.button, discard, rebuild, addView, addElement, copy,
    navigate, exportButton, name, producer, save.status), space);

  const stages = new Map();
  const elements = new Map();
  let loadedEntry, upAxis, navigating;
  let extent;
  let compose = createCanvasComposition();

  function setNavigation(id) {
    if (id && (!stages.has(id) || state.activeComponentCanvas || current()?.error)) return;
    navigating = id;
    for (const [key, item] of stages) {
      item.stage.setNavigationEnabled(key === id);
      item.frame.classList.toggle('navigating', key === id);
    }
    navigate.setAttribute('aria-pressed', String(Boolean(id)));
    if (id) selectItem(id);
  }

  function redrawElement(item) {
    const { surface, rect, images } = item;
    if (!surface.width || !surface.height) return;
    const context = surface.getContext('2d');
    context.setTransform(surface.width / rect.width, 0, 0, surface.height / rect.height, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    drawCanvasElement(context, { ...rect, x: 0, y: 0 }, images);
  }

  function resize() {
    if (!extent || !space.clientWidth || !space.clientHeight) return;
    const scale = Math.min(Math.max(1, space.clientWidth - 24) / extent.width, Math.max(1, space.clientHeight - 24) / extent.height);
    sheet.style.width = extent.width * scale + 'px';
    sheet.style.height = extent.height * scale + 'px';
    for (const item of [...stages.values(), ...elements.values()]) {
      const { rect, frame, surface, stage } = item;
      const width = rect.width * scale;
      const height = rect.height * scale;
      frame.style.left = (rect.x - extent.x) * scale + 'px';
      frame.style.top = (rect.y - extent.y) * scale + 'px';
      frame.style.width = width + 'px';
      frame.style.height = height + 'px';
      const backingScale = Math.min(1, 4096 / Math.max(width, height));
      const w = Math.max(1, Math.round(width * backingScale));
      const h = Math.max(1, Math.round(height * backingScale));
      if (surface.width === w && surface.height === h && item.sized) continue;
      surface.width = w;
      surface.height = h;
      item.sized = true;
      if (stage) stage.resize(w, h);
      else redrawElement(item);
    }
  }
  new ResizeObserver(resize).observe(space);

  function createStage(id) {
    const frame = el('div', 'canvas-item canvas-view');
    const surface = el('canvas', 'viewer-overlay');
    const stage = createScene(upAxis);
    const item = { stage, frame, surface };
    frame.append(stage.canvas, surface);
    sheet.append(frame);
    stage.setNavigationEnabled(false);
    stage.connectControls();
    stage.canvas.tabIndex = 0;
    stage.canvas.addEventListener('click', () => {
      if (navigating !== id) {
        setNavigation();
        selectItem(id);
      }
    });
    stage.canvas.addEventListener('dblclick', () => {
      setNavigation(id);
      stage.canvas.focus();
    });
    stage.canvas.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') setNavigation();
        else setNavigation(id);
      }
    });
    stage.onChange(() => {
      const context = surface.getContext('2d');
      context.clearRect(0, 0, surface.width, surface.height);
      stage.overlay(context, { paperScale: item.annotationUnits === 'viewport' ? undefined : surface.height / item.rect.height });
    });
    stage.onNavigation((camera) => {
      const target = current();
      const view = target?.canvas.views.find((view) => view.id === id);
      if (navigating !== id || !view || target.error || loadedEntry !== target.entry) return;
      const updated = { ...view.camera, ...camera };
      const signature = JSON.stringify(updated);
      if (signature === item.camera) return;
      item.camera = signature;
      app.editCanvas(target, { ...target.canvas, views: target.canvas.views.map((view) =>
        view.id === id ? { ...view, camera: updated } : view) });
    });
    stages.set(id, item);
    return item;
  }

  function assetSignature(rect) {
    return [...elementTree([rect])].flatMap(item => item.type === 'image' ? [item.id, item.file]
      : item.type === 'svg' ? [item.id, item.svg] : []);
  }
  function showElement(layer) {
    const { source:rect, key, kind } = layer;
    const generated = kind === 'generated';
    let item = elements.get(key);
    if (!item) {
      const frame = button('', () => {
        setNavigation();
        selectItem(rect.id, generated ? 'generated' : 'element');
      }, 'canvas-item canvas-element' + (generated ? ' canvas-generated' : ''));
      const surface = el('canvas');
      item = { frame, surface };
      frame.append(surface);
      sheet.append(frame);
      elements.set(key, item);
    }
    item.frame.setAttribute('aria-label', rect.name);
    const changed = item.rect !== rect;
    item.rect = rect;
    const signature = JSON.stringify(assetSignature(rect));
    if (signature !== item.signature || (signature !== '[]' && item.project !== state.project)) {
      const project = state.project;
      releaseElementImages(item.images);
      item.images = undefined;
      item.signature = signature;
      item.project = project;
      const ticket = item.ticket = {};
      loadElementImages(project, rect).then(images => {
        if (elements.get(key) !== item || item.ticket !== ticket) return releaseElementImages(images);
        item.images = images;
        redrawElement(item);
      });
    }
    if (changed) redrawElement(item);
  }

  function removeMissing(views, graphics) {
    for (const [id, item] of stages) {
      if (views.some((view) => view.id === id)) continue;
      item.stage.dispose();
      item.frame.remove();
      stages.delete(id);
    }
    for (const [id, item] of elements) {
      if (graphics.some(layer => layer.key === id)) continue;
      releaseElementImages(item.images);
      item.frame.remove();
      elements.delete(id);
    }
  }

  return () => {
    const target = current();
    const component = state.activeComponentCanvas;
    const output = drawing();
    const canvas = component ? output?.canvas : target?.canvas;
    const generated = target?.resource.descriptor.computation && state.runtime.canvas(state.activeCanvas);
    const axis = state.project?.project.upAxis ?? 'Z';
    const entry = component ? JSON.stringify(component) : target?.entry;
    if (loadedEntry !== entry || upAxis !== axis) {
      setNavigation();
      removeMissing([], []);
      loadedEntry = entry;
      upAxis = axis;
      compose = createCanvasComposition();
    }
    const composition = canvas && compose(state.project, canvas, component ? undefined : app.records(),
      generated?.graphics, generated?.records, output?.viewRecords);
    const views = composition?.views ?? [];
    const graphics = composition?.elements ?? [];
    if (target?.error || (navigating && (navigating !== selected() || !views.some(({ id }) => id === navigating)))) setNavigation();
    removeMissing(views, graphics);
    save.update();
    name.textContent = canvas?.name ?? '';
    name.hidden = !canvas;
    const createCanvas = app.commands.get('canvas.new');
    const openCanvas = app.commands.get('canvas.open');
    create.hidden = !createCanvas.visible();
    create.disabled = !createCanvas.available();
    open.hidden = !openCanvas.visible();
    open.disabled = !openCanvas.available();
    save.button.hidden = !target;
    producer.hidden = !output;
    discard.hidden = rebuild.hidden = addView.hidden = addElement.hidden = !canvas || Boolean(component);
    exportButton.hidden = !canvas;
    discard.disabled = !app.discardableEntries('canvas').length;
    rebuild.disabled = !app.commands.get('canvas.rebuild').available(state.activeCanvas);
    copy.hidden = !canvas || Boolean(component) || !(selectedKind() === 'scene' || views.some(({ id }) => id === selected()));
    copy.disabled = Boolean(target?.error);
    addView.disabled = addElement.disabled = Boolean(target?.error);
    exportButton.disabled = Boolean(composition?.issues.length) ||
      (component ? app.busy || output?.status !== 'ready' || !canvas?.bounds : !target?.resource.descriptor.bounds);
    navigate.hidden = !views.length || Boolean(component);
    navigate.disabled = Boolean(target?.error || (selected() && !views.some(({ id }) => id === selected())));
    sheet.hidden = !canvas;
    sheet.classList.toggle('bounded', Boolean(canvas?.bounds));
    sheet.style.background = canvas?.background ?? '';
    emptyState.hidden = views.length > 0 || graphics.length > 0;
    browse.hidden = Boolean(canvas) || !app.commands.get('browser.openCanvases').available();
    empty.textContent = canvas ? 'Empty Canvas' : component ? 'Canvas result is unavailable.'
      : !state.project ? 'Open a project.' : createCanvas.visible() ? 'Open or create a Canvas.'
        : 'Open a generated Canvas from Browser after evaluating its component.';
    const modelMessage = !component && views.length ? viewModelStatus({ models: canvasModelIds(canvas, state.project) }, state.project, state.runtime).message : '';
    const computation = target?.resource.descriptor.computation;
    const evaluation = !component && state.runtime?.canvas(state.activeCanvas);
    const status = evaluation?.status ?? 'unbuilt';
    const computationMessage = (computation || evaluation) && status !== 'ready'
      ? 'Canvas evaluation: ' + status + (evaluation?.error ? ' · ' + evaluation.error : '') : '';
    caption.textContent = target?.error ?? [modelMessage, computationMessage,
      output && output.status !== 'ready' && ('Canvas result: ' + output.status),
      ...(composition?.issues ?? [])].filter(Boolean).join(' · ');
    caption.hidden = !caption.textContent;
    if (!canvas) return;

    extent = composition.extent;
    for (const layer of composition.views) {
      const view = layer.source;
      const item = stages.get(view.id) ?? createStage(view.id);
      const placementChanged = item.rect?.height !== layer.rect.height || item.annotationUnits !== view.annotationUnits;
      item.rect = layer.rect;
      item.annotationUnits = view.annotationUnits;
      // Use resolved ordinal ranks, not raw CSS z-index ties. No DOM
      // reparenting is needed, so active controls retain focus.
      item.frame.style.zIndex = layer.order;
      item.frame.dataset.layerKey = layer.key;
      item.frame.classList.toggle('selected', selected() === view.id && selectedKind() !== 'element');
      item.stage.canvas.setAttribute('aria-label', view.name);
      const camera = JSON.stringify(view.camera);
      if (item.camera !== camera) {
        item.stage.setCamera(view.camera);
        item.camera = camera;
      }
      if (item.presentation !== layer.presentation) {
        const { presentation } = layer;
        item.stage.setRecords(presentation.records, presentation.view, { representation: presentation.representation });
        item.presentation = presentation;
      }
      if (placementChanged && item.surface.width && item.surface.height) {
        const context = item.surface.getContext('2d');
        context.clearRect(0, 0, item.surface.width, item.surface.height);
        item.stage.overlay(context, {paperScale: view.annotationUnits === 'viewport' ? undefined : item.surface.height / item.rect.height});
      }
      const local = selectedKind() === 'record' ? generated?.records?.find(({ id }) => id === state.selection.canvasItemId) : undefined;
      item.stage.setSelection(local ? [local] : selectedObjects(state), viewerSelectionColor(item.stage.canvas));
    }
    for (const layer of graphics) {
      const { source:rect, key } = layer;
      const generated = layer.kind === 'generated';
      showElement(layer);
      const { frame } = elements.get(key);
      frame.style.zIndex = layer.order;
      frame.dataset.layerKey = key;
      const kind = selectedKind();
      const selection = state.selection;
      frame.classList.toggle('selected', component ? canvasElementContains(rect, selected()) : selection?.canvasId === state.activeCanvas &&
        (generated ? kind === 'generated' : !kind || kind === 'element') &&
        canvasElementContains(rect, selection.canvasItemId));
    }
    resize();
  };
}
