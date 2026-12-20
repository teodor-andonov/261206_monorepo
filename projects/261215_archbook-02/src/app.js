import { Eye, Focus, Orbit } from 'lucide';
import { addObject, blankProject, manifestPath, objectTypes, parseProject, removeObject, sourcePath, stackId } from './project.js';
import { download, openExample, packProject, readFolder, readSource, unpackProject, withManifest } from './files.js';
import { createSourceSession } from './source-session.js';
import { browserModules } from './modules.js';
import { getRhino } from './cad.js';
import { createProjectRuntime } from './project-runtime.js';
import { applyStacks, bindObject, createCompute, editConfig, removeParticipation, reorderParticipation } from './relationships.js';
import { byId, button, iconButton, installTooltips, node, select } from './dom.js';
import { createViewport } from './viewport.js';
import { createExplorer } from './explorer.js';
import { createWorkspaceSelection } from './selection.js';
import { createElementsTable } from './elements-table.js';
import { createInspector } from './inspector.js';
import { installSplitters } from './workspace.js';
import { openStackDialog } from './stack-dialog.js';
import { createWorkspaceRepresentations } from './workspace-representations.js';
import { encodeRhino } from './rhino-export.js';

const ui = Object.fromEntries(['project-name','browse','details','elements','status','palette','query','actions',
  'commands','project-file','source-files','viewport','canvas','display-name','viewport-tools','context-menu','stack-dialog','value-dialog','representation-status'].map(id => [id, byId(id)]));
const template = `export const controls = [
  { type: 'object', key: 'model', label: 'Target model', objectType: 'Model', intent: 'write', required: true },
  { type: 'number', key: 'width', label: 'Width', min: 0.01, default: 4 },
];

export function run({ config, cad }) {
  const id = config.model;
  if (!id) return {};
  const width = Number(config.width ?? 4);
  return { [id]: {
    schema: { shape: 'geometry', width: 'number' },
    elements: [{ id: 'solid', values: { shape: [cad.box([0, 0, 0], [width, 2, 1])], width } }],
  } };
}
`;

let project = blankProject();
let files = new Map();
let contents = new Map();
let snapshots = new Map();
let staleObjects = new Set();
let selected, path, preview, activeView, activeCanvas, canvasItem;
let pendingSourceReconciliation = true;
const inspectionHistory = [];
const updateExplorer = createExplorer(ui.browse, ui['context-menu']);
installSplitters(byId('workspace'));
let authoredRevision = 0;
let evaluatedRevision = -1;
let statusRevision = 0;
let activeRun;
const runtime = createProjectRuntime();
let interfaces = new Map();
let stages = new Map();
let order = [];
const expanded = new Map();
const forced = new Set();
const workspaceSelection = createWorkspaceSelection();
const selection = workspaceSelection.elements;
const elementsTable = createElementsTable(ui.elements, ui['value-dialog']);
const hidden = new Set();
let isolated;
let perspective = 'Project';
let dirty = false;
let trusted = true;
let revision = 0;
let frameOnResult = true;
let viewport;
try {
  viewport = createViewport(ui.viewport, (hit, extend) => {
    if (!hit) return;
    const elementId = workspaceSelection.mode === 'Element' ? hit.elementId : undefined;
    pick(hit.objectId, elementId, { extend, fromViewport: true });
  });
}
catch { ui.viewport.textContent = 'WebGL is unavailable. Project files and evaluated data are still accessible.'; }

const modelMode = select([['Object', 'Object'], ['Element', 'Element']], workspaceSelection.mode, value => {
  workspaceSelection.setMode(value);
  renderSelection();
});
modelMode.setAttribute('aria-label', 'Selection mode');
installTooltips();
const renderInspector = createInspector(ui.details);
const freeButton = iconButton(Orbit, 'Free model viewport', () => freeViewport(), undefined, 'Free viewport');
const frameButton = iconButton(Focus, 'Frame visible geometry', () => viewport?.frame(), undefined, 'Frame geometry');
const showAllButton = iconButton(Eye, 'Show all model geometry', () => showAll(), undefined, 'Show all');
ui['viewport-tools'].append(modelMode, freeButton, frameButton, showAllButton);

const representations = createWorkspaceRepresentations(() => ({
  objects: project.objects, snapshots, staleObjects, files, preview, stages,
}));
const objectFor = id => project.objects.find(object => object.id === id);
const status = text => { statusRevision++; ui.status.textContent = text; };
const report = error => status(error.message);
const sourceSession = createSourceSession({ status, report });
window.addEventListener('focus', sourceSession.check);
const unsaved = () => dirty;
window.addEventListener('beforeunload', event => { if (unsaved()) event.preventDefault(); });

function title() { ui['project-name'].textContent = project.name + (unsaved() ? ' •' : ''); }
function changed({ immediate = true } = {}) {
  authoredRevision++;
  dirty = true;
  if (immediate) render();
  else title();
  schedule();
}

let requested = 0;
function schedule(id) {
  if (id) forced.add(id);
  const ticket = ++revision;
  const atRequest = statusRevision;
  window.clearTimeout(requested);
  if (trusted) requested = window.setTimeout(() => run(ticket, atRequest), 100);
}

async function run(ticket = ++revision, atRequest = statusRevision) {
  if (activeRun) {
    await activeRun;
    if (ticket !== revision) return;
  }
  if (ticket !== revision) return;
  if (!trusted) {
    if (!window.confirm('Run JavaScript from this project? Only run source you trust.')) return;
    trusted = true;
  }
  activeRun = evaluateTicket(ticket, atRequest);
  try { await activeRun; }
  finally { activeRun = undefined; }
}

async function evaluateTicket(ticket, atRequest) {
  const authored = structuredClone(project);
  const force = new Set(forced);
  let prepared;
  try {
    prepared = await runtime.prepare(authored, files);
    if (ticket !== revision) return;
    if (pendingSourceReconciliation) applyStacks(authored, prepared.reconcile(stages));
    const result = await prepared.evaluate(stages, force);
    if (ticket !== revision) return;
    if (pendingSourceReconciliation) {
      applyStacks(project, result.relationships);
      pendingSourceReconciliation = false;
    }
    for (const id of force) forced.delete(id);
    ({ contents, snapshots, stages, staleObjects, ordered: order } = result);
    if (preview && !result.relationships.stages.get(preview.computeId)?.participants.has(preview.objectId)) preview = undefined;
    if (activeView && objectFor(activeView)) workspaceSelection.reconcile(new Map(representations.view(activeView).models));
    else workspaceSelection.reconcile(contents);
    evaluatedRevision = ticket;
    interfaces = prepared.definitions.modules;
    prepared.retain();
    const errors = [...stages.values()].filter(stage => ['error', 'stale', 'blocked', 'incomplete'].includes(stage.state));
    if (errors.length) status(errors.length + ' stale, blocked or failed stages. ' + errors[0].message);
    else if (atRequest === statusRevision) status('Evaluated');
    render();
    if (frameOnResult) {
      frameOnResult = !viewport?.frame();
    }
  } catch (error) {
    if (ticket === revision) status('Evaluation failed. Showing prior results. ' + error.message);
  } finally {
    prepared?.dispose();
    runtime.prune([contents, stages]);
  }
}

function replace(nextFiles, root, allowRun) {
  const next = nextFiles.size ? parseProject(nextFiles) : blankProject();
  ++revision;
  authoredRevision++;
  project = next;
  files = nextFiles;
  sourceSession.attach(root, nextFiles);
  pendingSourceReconciliation = true;
  selected = path = preview = isolated = activeView = activeCanvas = canvasItem = undefined;
  workspaceSelection.reset();
  elementsTable.reset();
  hidden.clear();
  contents = new Map();
  snapshots = new Map();
  staleObjects = new Set();
  stages = new Map();
  order = [];
  interfaces = new Map();
  runtime.reset();
  inspectionHistory.length = 0;
  expanded.clear();
  forced.clear();
  if (!activeRun) runtime.prune([]);
  dirty = false;
  trusted = allowRun;
  frameOnResult = true;
  perspective = 'Project';
  status(allowRun ? 'Project ready' : 'Project opened. Use Run project to evaluate its source.');
  render();
  if (trusted && project.objects.length) schedule();
}

function mayReplace() {
  if (sourceSession.saving) { status('A folder save is in progress.'); return false; }
  return !unsaved() || window.confirm('Discard unsaved project changes?');
}

async function reloadFolder() {
  const directory = sourceSession.root;
  const latest = await sourceSession.reload();
  if (!latest) return;
  if (unsaved() && !confirm('Reload disk source and discard unsaved changes?')) return;
  const candidate = parseProject(latest);
  if (!trusted || !confirm('Run the updated project source from this folder?')) {
    return status('Folder reload deferred. Run trusted source to check updated compute relationships.');
  }
  await validateSource(candidate, latest);
  if (sourceSession.root !== directory || sourceSession.saving) throw new Error('Project source changed during reload. Retry from the current folder.');
  project = candidate;
  files = latest;
  sourceSession.attach(directory, latest);
  pendingSourceReconciliation = false;
  dirty = false;
  authoredRevision++;
  if (selected && !objectFor(selected)) selected = undefined;
  if (activeView && !objectFor(activeView)) activeView = undefined;
  if (activeCanvas && !objectFor(activeCanvas)) activeCanvas = undefined;
  render();
  schedule();
}

function pick(id, element, options = {}) {
  const switched = id !== selected || !!path;
  if (options.remember !== false && switched) rememberInspection();
  path = undefined;
  selected = id;
  if (objectFor(id)?.type === 'Model') {
    if (element !== undefined || options.fromViewport) workspaceSelection.pick(id, element, options);
    else workspaceSelection.useModel(id);
  }
  renderSelection(switched);
}

function renderSelection(switched = false) {
  explorer();
  if (switched) inspector();
  table();
  updateViewport(true);
}

const selectionFor = id => id === workspaceSelection.modelId ? selection : new Set();

function rememberInspection() {
  if (selected || path) inspectionHistory.push({ selected, path, elements: [...selectionFor(selected)] });
  if (inspectionHistory.length > 30) inspectionHistory.shift();
}

function back() {
  const previous = inspectionHistory.pop();
  if (!previous) return;
  if (previous.path) return pickFile(previous.path, false);
  if (!objectFor(previous.selected)) return back();
  if (objectFor(previous.selected)?.type === 'Model' && previous.elements.length) {
    workspaceSelection.useModel(previous.selected);
    for (const id of previous.elements) {
      if (contents.get(previous.selected)?.elements.some(item => item.id === id)) selection.add(id);
    }
  }
  pick(previous.selected, undefined, { remember: false });
}

function pickFile(filename, remember = true) {
  if (remember && path !== filename) rememberInspection();
  selected = undefined;
  path = filename;
  perspective = 'Files';
  render();
}

function openFile(filename) {
  const content = withManifest(project, files).get(filename);
  if (content === undefined) throw new Error('Missing source file ' + filename);
  download(filename.split('/').at(-1), content, typeof content === 'string' ? 'text/plain' : 'application/octet-stream');
}

function toggleVisibility(id) {
  const key = visibilityKey(id);
  if (!hidden.delete(key)) hidden.add(key);
  render();
}

function freeViewport() {
  if (preview && objectFor(preview.objectId)?.type !== 'Model') preview = undefined;
  activeView = activeCanvas = undefined;
  render();
}

function activate(id) {
  const object = objectFor(id);
  if (object.type === 'Model') {
    freeViewport();
    viewport?.frame(({ objectId }) => objectId === id);
  } else if (object.type === 'View' || object.type === 'Canvas') {
    if (preview?.objectId !== id) preview = undefined;
    activeView = object.type === 'View' ? id : undefined;
    activeCanvas = object.type === 'Canvas' ? id : undefined;
    canvasItem = undefined;
    render();
  } else pick(id);
}

function showAll() {
  hidden.clear();
  isolated = undefined;
  freeViewport();
  viewport?.frame();
}

function isolate(id, elements = []) {
  isolated = { id, elements: new Set(elements) };
  hidden.delete(visibilityKey(id));
  for (const element of elements) hidden.delete(visibilityKey(id, element));
  freeViewport();
  viewport?.frame();
}

async function execute(action) {
  try { await action(); }
  catch (error) { if (error.name !== 'AbortError') report(error); }
}

function contextActions(id) {
  const object = objectFor(id);
  return [
    ...(object.type === 'Model' ? [['Frame', () => activate(id)], ['Isolate', () => isolate(id)],
      [hidden.has(visibilityKey(id)) ? 'Show' : 'Hide', () => toggleVisibility(id)]] :
      object.type === 'Compute' ? [['Inspect', () => pick(id)]] :
        [[activeView === id || activeCanvas === id ? 'Deactivate' : 'Activate',
          () => activeView === id || activeCanvas === id ? freeViewport() : activate(id)]]),
    ...(object.stack ? [['Add compute', () => showStackDialog(object)]] : []),
    ['Rename', () => renameObject(object)], ['Delete', () => deleteObject(object)],
  ];
}

function explorer() {
  updateExplorer({
    perspective, objects: project.objects, paths: [manifestPath, ...[...files.keys()].filter(name => name !== manifestPath)],
    path, selected, active: activeCanvas ?? activeView, hidden: id => hidden.has(visibilityKey(id)),
    stages, staleObjects, pick, pickFile, openFile, toggleVisibility, activate, contextActions, execute,
    toggleActivation: id => activeCanvas === id || activeView === id ? freeViewport() : activate(id),
    setPerspective: value => { perspective = value; explorer(); },
  });
}

function computeContext(object) {
  const stage = stages.get(object.id);
  const currentObject = () => objectFor(object.id);
  function commit(value, immediate = true) {
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('The action must return a parameter object.');
    project = editConfig(project, interfaces, files, object.id, value);
    changed({ immediate });
  }
  const commitParameter = (key, value, definition) => {
    try { commit({ ...currentObject().config, [key]: value }, !!definition.intent || definition.type === 'selection'); }
    catch (error) { report(error); inspector(); }
  };
  function workingSelection(definition) {
    const current = currentObject();
    const target = definition.target && (Object.hasOwn(current.config, definition.target) ? current.config[definition.target] :
      order.find(entry => entry.object.id === current.id)?.config?.[definition.target]);
    if (definition.target && !target) return [];
    return workspaceSelection.references().filter(ref => (!target || ref.objectId === target) &&
      (stages.get(current.id)?.good?.inputs.get(ref.objectId) ?? contents.get(ref.objectId))?.elements
        ?.some(element => element.id === ref.elementId));
  }
  const action = key => execute(async () => {
    await requireEvaluation();
    const current = currentObject();
    const evaluated = stages.get(object.id);
    if (!current || !evaluated?.good || !['current', 'paused'].includes(evaluated.state)) {
      throw new Error(evaluated?.message || 'Evaluate this compute before applying an action.');
    }
    const module = interfaces.get(object.id);
    if (typeof module?.actions?.[key] !== 'function') throw new Error('Action is missing from the compute source.');
    const start = revision;
    const result = await module.actions[key]({
      config: structuredClone(order.find(entry => entry.object.id === object.id)?.config ?? current.config),
      selection: workingSelection({}), input: Object.freeze(Object.fromEntries(evaluated.good.inputs)),
    });
    if (start !== revision || currentObject() !== current) throw new Error('Project changed before the action finished.');
    if (result?.kind === 'action-result') {
      commit(result.parameters);
      if (typeof result.feedback === 'string') status(result.feedback);
    } else commit(result);
  });
  return {
    expanded, stage, module: interfaces.get(object.id), objects: project.objects, files, action, commitParameter, report,
    selection: workingSelection, contents,
    requestElementMode: () => { workspaceSelection.setMode('Element'); render(); },
    navigate: pick, inspect: () => pick(object.id), locateSource: () => pickFile(object.source),
    toggleEnabled: () => { currentObject().enabled = currentObject().enabled === false; changed(); },
    togglePaused: () => { currentObject().paused = !currentObject().paused; changed(); },
    recompute: () => { if (trusted) schedule(object.id); else run(); },
  };
}

function inspector() {
  renderInspector({
    object: objectFor(selected), file: path ? { path, content: withManifest(project, files).get(path) } : undefined,
    data: visibleContents(selected), objects: project.objects, objectFor, pick, openFile, back,
    canGoBack: inspectionHistory.length > 0, add: showStackDialog, role: (computeId, id) => stages.get(computeId)?.roles.get(id) ?? 'pending',
    composition: () => representations.canvas(selected), viewIssues: () => representations.view(selected).issues, canvasItem,
    selectCanvasItem: id => { canvasItem = id; inspector(); markCanvas(); },
    computeContext, move,
    detach: (target, compute) => {
      if (confirm('Clear all references in ' + compute.name + ' that participate in ' + target.name + '?')) detach(target.id, compute.id);
    },
    isPreview: (objectId, computeId) => preview?.objectId === objectId && preview.computeId === computeId,
    togglePreview: (objectId, computeId) => {
      preview = preview?.objectId === objectId && preview.computeId === computeId ? undefined : { objectId, computeId };
      if (!preview) render();
      else if (objectFor(objectId)?.type === 'Model') freeViewport();
      else activate(objectId);
    },
  });
}

function move(object, index, offset) {
  try {
    project = reorderParticipation(project, interfaces, files, object.id, index, offset);
    changed();
  } catch (error) { report(error); }
}

function detach(objectId, computeId) {
  try {
    project = removeParticipation(project, interfaces, files, computeId, objectId);
    if (preview?.computeId === computeId && preview.objectId === objectId) preview = undefined;
    changed();
  } catch (error) { report(error); }
}

function visibleContents(id) {
  return preview && preview.objectId === id ?
    stages.get(preview.computeId)?.values.get(id) ?? contents.get(id) : contents.get(id);
}

function table() {
  elementsTable.update({ id: selected, data: visibleContents(selected), selection: selectionFor(selected),
    objects: new Map(project.objects.map(object => [object.id, object])), contents, pick });
}

async function validateSource(candidate, source) {
  if (!trusted && candidate.objects.some(object => object.type === 'Compute')) {
    throw new Error('Run the project before validating compute source.');
  }
  const start = revision;
  const prepared = await runtime.prepare(candidate, source);
  try {
    if (start !== revision) throw new Error('Project changed during source validation.');
    applyStacks(candidate, prepared.reconcile(stages));
  } finally { prepared.dispose(); }
}

function render() {
  title(); explorer(); inspector(); table();
  updateViewport();
}

function updateViewport(selectionOnly = false) {
  const canvas = objectFor(activeCanvas);
  const view = objectFor(activeView);
  const representation = view && representations.view(view.id);
  const label = ui['representation-status'];
  const displayed = canvas?.id ?? view?.id ?? preview?.objectId;
  const showingPreview = preview && displayed === preview.objectId;
  const previewLabel = showingPreview ? 'Stage preview · ' + (objectFor(preview.computeId)?.name ?? '') : '';
  const drawing = canvas && representations.canvas(canvas.id);
  const note = (drawing?.issues ?? representation?.issues)?.[0];
  label.textContent = [previewLabel, note].filter(Boolean).join(' · ');
  label.hidden = !label.textContent;
  ui.viewport.hidden = !!canvas;
  ui.canvas.hidden = !canvas;
  ui['display-name'].textContent = canvas?.name ?? view?.name ?? 'Model';
  modelMode.value = workspaceSelection.mode;
  modelMode.hidden = !!canvas;
  frameButton.hidden = !!canvas;
  showAllButton.hidden = !hidden.size && !isolated;
  freeButton.setAttribute('aria-pressed', String(!canvas && !view));
  if (drawing) {
    if (selectionOnly) return;
    if (drawing.svg) {
      if (ui.canvas.renderedDrawing !== drawing) {
        ui.canvas.innerHTML = drawing.svg;
        for (const item of ui.canvas.querySelectorAll('[data-item]')) {
          item.onclick = () => {
            canvasItem = item.dataset.item;
            pick(canvas.id);
            inspector();
            markCanvas();
          };
        }
      }
      markCanvas();
    } else if (ui.canvas.renderedDrawing !== drawing) ui.canvas.replaceChildren(node('p', drawing.issues[0]));
    ui.canvas.renderedDrawing = drawing;
    return;
  }
  const models = representation ? representation.models : project.objects
    .filter(object => object.type === 'Model' && contents.has(object.id))
    .map(({ id }) => [id, visibleContents(id)]);
  viewport?.update(models, ({ objectId, elementId }) =>
    workspaceSelection.mode === 'Element' && selection.size ?
      workspaceSelection.modelId === objectId && selection.has(elementId) : selected === objectId, ({ objectId, elementId }) =>
    !!representation || (!hidden.has(visibilityKey(objectId)) && !hidden.has(visibilityKey(objectId, elementId)) &&
    (!isolated || isolated.id === objectId && (!isolated.elements.size || isolated.elements.has(elementId)))),
    representation?.settings, view?.id);
}

function markCanvas() {
  for (const item of ui.canvas.querySelectorAll('[data-item]')) {
    item.toggleAttribute('data-selected', item.dataset.item === canvasItem);
  }
}

const visibilityKey = (id, element) => JSON.stringify([id, element]);

function create(type) {
  if (type === 'Compute') return showStackDialog();
  const name = prompt(type + ' name', type);
  if (!name?.trim()) return;
  const object = addObject(project, type, name.trim());
  perspective = 'Project';
  pick(object.id);
  changed();
}

function renameObject(object) {
  const name = prompt('Object name', object.name);
  if (!name?.trim()) return;
  object.name = name.trim();
  changed();
}

function deleteObject(object) {
  if (!confirm('Delete ' + object.name + '?')) return;
  removeObject(project, object.id);
  if (selected === object.id) {
    selected = undefined;
  }
  if (workspaceSelection.modelId === object.id) workspaceSelection.useModel(undefined);
  if (activeView === object.id) activeView = undefined;
  if (activeCanvas === object.id) activeCanvas = undefined;
  if (preview?.objectId === object.id || preview?.computeId === object.id) preview = undefined;
  changed();
}

function showStackDialog(target) {
  openStackDialog(ui['stack-dialog'], {
    target,
    computes: target ? project.objects.filter(item => item.type === 'Compute') : [],
    scripts: [...files.keys()].filter(path => path.endsWith('.js')).sort(),
    execute: async ({ mode, source, name }) => {
      if (target && !objectFor(target.id)) throw new Error('The target was removed.');
      if (mode === 'attach') {
        const compute = objectFor(source);
        if (!target || !compute) throw new Error('Choose a registered compute.');
        attach(target, compute);
        return;
      }
      if (!name) throw new Error('Enter a compute name.');
      sourcePath(source);
      if (!source.endsWith('.js')) throw new Error('Use a .js source file.');
      const nextFiles = new Map(files);
      if (mode === 'new') {
        if (nextFiles.has(source)) throw new Error('That source already exists. Choose Create from existing script.');
        nextFiles.set(source, template);
      }
      const start = revision;
      const resolver = browserModules(nextFiles);
      try {
        if (!trusted) throw new Error('Run the project before registering a compute.');
        const module = await resolver.load(source);
        if (revision !== start) throw new Error('The project changed while loading the script.');
        const created = createCompute(project, interfaces, nextFiles, { name, source, module, target: target?.id });
        project = created.project;
        files = nextFiles;
        interfaces = created.definitions;
        if (target && objectFor(target.id).stack.includes(created.computeId)) {
          expanded.set(target.id + '/' + created.computeId, true);
          if (selected !== target.id) pick(target.id);
        } else {
          perspective = 'Compute';
          pick(created.computeId);
        }
        changed();
      } finally { resolver.dispose(); }
    },
  });
}

function attach(target, compute) {
  const next = bindObject(project, interfaces, files, compute.id, target.id);
  if (!next) {
    pick(compute.id);
    status('Choose a compatible reference in ' + compute.name + '.');
  } else {
    expanded.set(target.id + '/' + compute.id, true);
    if (next === project) {
      if (selected !== target.id) pick(target.id);
      else inspector();
    } else {
      project = next;
      if (selected !== target.id) pick(target.id);
      changed();
    }
  }
}

async function saveFolder(copy = false) {
  const saved = await sourceSession.save(copy, async () => {
    const snapshot = { project: structuredClone(project), files: new Map(files), authoredRevision };
    if (dirty) await validateSource(snapshot.project, snapshot.files);
    return snapshot;
  });
  if (saved) {
    dirty = authoredRevision !== saved.authoredRevision;
    title();
  }
}

const outputName = name => name.trim().replace(/[/\\:*?"<>|\x00-\x1f]/g, '-') || 'archbook';

async function requireEvaluation() {
  if (evaluatedRevision !== revision) await run();
  if (evaluatedRevision !== revision) throw new Error('Evaluate the current project before export.');
}

function hasStale(ids) {
  return [...ids].some(id => staleObjects.has(id));
}

async function exportRhino() {
  await requireEvaluation();
  const models = new Set(project.objects.filter(object => object.type === 'Model').map(object => object.id));
  if (hasStale(models)) {
    throw new Error('Recompute stale Model Objects before Rhino export.');
  }
  const output = encodeRhino(await getRhino(), project.objects, contents);
  await sourceSession.deliver(outputName(project.name) + '.3dm', output.bytes, 'application/octet-stream');
}

function commands() {
  const object = objectFor(selected);
  return [
    ['Open example project', async () => { if (mayReplace()) replace(await openExample('study'), undefined, true); }],
    ['Open facade example', async () => { if (mayReplace()) replace(await openExample('facade'), undefined, true); }],
    ['New blank project', () => { if (mayReplace()) replace(new Map(), undefined, true); }],
    ['Open project file', () => { if (mayReplace()) ui['project-file'].click(); }],
    ['Open project folder', async () => {
      if (!window.showDirectoryPicker) throw new Error('Folder access is unavailable in this browser. Open a project file instead.');
      if (mayReplace()) {
        const root = await window.showDirectoryPicker();
        replace(await readFolder(root), root, false);
      }
    }],
    ['Save source folder', () => saveFolder()],
    ['Save source to another folder', () => saveFolder(true)],
    ...(sourceSession.root ? [['Reload project folder', reloadFolder]] : []),
    ['Download project', async () => {

      const authored = structuredClone(project);
      if (dirty) await validateSource(authored, files);
      download(outputName(project.name) + '.archbook', packProject(authored, files));
      if (!sourceSession.root) dirty = false;
      title();
      status('Project downloaded');
    }],
    ['Rename project', () => { const name = prompt('Project name', project.name); if (name?.trim()) { project.name = name.trim(); changed(); } }],
    ...objectTypes.map(type => ['Create ' + type + ' Object', () => create(type)]),
    ...(object ? [
      ['Rename selected object', () => renameObject(object)],
      ['Delete selected object', () => deleteObject(object)],
    ] : []),
    ...(object?.type === 'Model' ? [
      ['Hide selection', () => {
        for (const id of selectionFor(object.id).size ? selection : [undefined]) hidden.add(visibilityKey(object.id, id));
        render();
      }],
      ['Isolate selection', () => isolate(object.id, selectionFor(object.id))],
    ] : []),
    ['Show all geometry', showAll],
    ['Open free model viewport', freeViewport],
    ...(activeCanvas ? [['Export canvas SVG', async () => {
      await requireEvaluation();
      const drawing = representations.canvas(activeCanvas, false);
      if (!drawing.svg) throw new Error(drawing.issues[0]);
      if (drawing.issues.length) throw new Error('Resolve canvas references before export. ' + drawing.issues[0]);
      await sourceSession.deliver(outputName(objectFor(activeCanvas).name) + '.svg', drawing.svg, 'image/svg+xml');
    }]] : []),
    ['Export Rhino 3DM', exportRhino],
    ['Import source files', () => ui['source-files'].click()],
    ...(object?.stack ? [['Add compute to ' + object.name, () => showStackDialog(object)]] : []),
    ['Create source file', () => {
      const name = prompt('Source path', 'src/helper.js');
      if (!name) return;
      sourcePath(name);
      if (withManifest(project, files).has(name)) throw new Error('That source file already exists.');
      files.set(name, '');
      pickFile(name);
      changed();
    }],
    ['Run project', () => run()],
    ['Inspect compute dependencies', () => {
      ui.details.replaceChildren(node('h3', 'Compute dependencies'));
      for (const { object, participants, before } of order) {
        ui.details.append(button(object.name, () => pick(object.id)), node('p',
          [...participants.values()].map(part => part.object.name + ' (' + part.role + ')').join(', ') || 'Unattached'));
        if (before.size) ui.details.append(node('p', 'After ' + [...before].map(id => objectFor(id)?.name).join(', ')));
      }
    }],
    ['Frame geometry', () => viewport?.frame()],
  ];
}

function filterCommands() {
  const query = ui.query.value.trim().toLowerCase();
  ui.actions.replaceChildren(...commands().filter(([label]) => label.toLowerCase().includes(query)).map(([label, action]) =>
    button(label, () => { ui.palette.close(); return execute(action); })));
}
function openCommands() {
  if (ui.palette.open) return;
  ui.query.value = '';
  filterCommands();
  ui.palette.showModal();
  ui.query.focus();
}
ui.commands.onclick = openCommands;
ui.query.oninput = filterCommands;
ui.query.onkeydown = event => {
  if (event.key === 'Enter') ui.actions.firstElementChild?.click();
  if (event.key === 'ArrowDown') ui.actions.firstElementChild?.focus();
};
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openCommands();
  }
});
ui['project-file'].onchange = async event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  const start = authoredRevision;
  try {
    const archive = unpackProject(await file.text());
    if (start !== authoredRevision || sourceSession.saving) throw new Error('The project changed while reading the archive. Open it again.');
    replace(archive, undefined, false);
  }
  catch (error) { report(error); }
};
ui['source-files'].onchange = async event => {
  const chosen = [...event.target.files];
  event.target.value = '';
  const current = project;
  try {
    const updates = new Map();
    for (const file of chosen) {
      const name = sourcePath('src/' + file.name);
      if (name === manifestPath) throw new Error('Open the project to replace its manifest.');
      if (files.has(name) && !confirm('Replace ' + name + '?')) continue;
      updates.set(name, await readSource(file));
    }
    if (!updates.size || current !== project) return;
    const updated = new Map([...files, ...updates]);
    const candidate = structuredClone(project);
    await validateSource(candidate, updated);
    project = candidate;
    files = updated;
    pickFile([...updates.keys()].at(-1));
    changed();
  } catch (error) { report(error); }
};
replace(new Map(), undefined, true);
status('Use Commands to create objects or open the example project.');
