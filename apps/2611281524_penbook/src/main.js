import { installCompositionGestures, paintHandles } from "./composition-gestures.js";
import { arrangeSelection, bindBlockClipboard, insertBlock, transferSelection } from "./composition-actions.js";
import { installWorkspaceChrome } from "./workspace-chrome.js";
import "./app.css";
import "./setup.js";
import { version } from "../package.json";
import { contentBlocks, contentModules, DocumentHistory, validateDocument } from "./document.js";
import { formatForFile, formats } from "./formats.js";
import { FileConflict, fileRevision, listDocuments, pickDocument, rememberedFolder, saveDocument } from "./local-files.js";
import { createPaperRenderer, framePaper, pageBlocks } from "./presentation.js";
import { builtInPresets, configuredDocument, documentFromTemplate, newPage } from "./presets.js";
import { bindPresetControls, bindCommandPalette, createCommands } from "./workspace-controls.js";
import { locate } from "./blocks.js";
import { bindImageTransfer } from "./visual-modules.js";
import { renderComposition } from "./composition-panel.js";

const byId = id => document.getElementById(id);
const workspace = byId("workspace");
const notice = byId("notice");
const viewButtons = [...document.querySelectorAll("[data-view]")];
const moduleTools = byId("module-tools");
const saveOptions = byId("save-options");
const editors = new Map();
const editorSelections = new Map();
const paperRenderer = createPaperRenderer();
const commands = createCommands();
const buildCommit = import.meta.env.VITE_BUILD_COMMIT?.slice(0, 7);
const narrowWorkspace = matchMedia("(max-width: 800px)");
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const panelVisibility = {};
const sidePanels = {
  hierarchy: { panel: "hierarchy-panel", toggle: "toggle-blocks", close: "close-blocks" },
  properties: { panel: "properties", toggle: "toggle-properties", close: "close-properties" },
};
const visualScroll = { x: 0, y: 0 };

let activePreset = structuredClone(builtInPresets.get("Standard"));
let history = new DocumentHistory(configuredDocument(activePreset, "Untitled note"), true);
let currentView = "edit";
let activeId;
let editingMode = "content";
let spatialView = "scroll";
let selectedIds = [];
let placeType;
let panTool = false;
const camera = { x: 0, y: 0, zoom: 1, page: 0 };
let source = null;
let destination;
let busy = false;
let explorerOpen = false;
let directory;
let lastFolder;
let folderHandles = [];
let autosave = readAutosave();
let pendingSave;
let scheduledSnapshot;
let autoTimer;
let autoFailed = false;
let conflict;
let saveTarget;
let visibleModuleControls = [];

function showTheme() {
  let saved;
  try { saved = localStorage.getItem("penbook.theme"); }
  catch { /* Theme still follows the device when settings are unavailable. */ }
  const dark = themeOverride ?? (saved ? saved === "dark" : systemDark.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]').content = dark ? "#252525" : "#f7f7f7";
  byId("theme-toggle").textContent = dark ? "Light theme" : "Dark theme";
}

let themeOverride;
showTheme();
systemDark.addEventListener("change", showTheme);
commands.bind("theme", byId("theme-toggle"), () => {
  themeOverride = document.documentElement.dataset.theme !== "dark";
  try { localStorage.setItem("penbook.theme", themeOverride ? "dark" : "light"); }
  catch { /* The current session still keeps its theme. */ }
  showTheme();
}, { label: "Toggle light or dark theme" });

function showPanels() {
  const composition = currentView === "edit" && editingMode === "composition";
  const filesVisible = explorerOpen && activePreset.panels?.explorer !== false;
  for (const [key, ids] of Object.entries(sidePanels)) {
    const enabled = activePreset.panels?.[key] !== false;
    const covered = filesVisible && (key === "hierarchy" || narrowWorkspace.matches);
    const visible = composition && enabled && !covered && (panelVisibility[key] ?? !narrowWorkspace.matches);
    byId(ids.panel).hidden = !visible;
    byId(ids.toggle).disabled = !enabled;
    byId(ids.toggle).setAttribute("aria-expanded", visible);
  }
  byId("explorer").hidden = !filesVisible;
  byId("files").setAttribute("aria-expanded", filesVisible);
  byId("composition-tools").hidden = !composition;
}

for (const [key, ids] of Object.entries(sidePanels)) {
  commands.bind("panel:" + key, byId(ids.toggle), () => {
    panelVisibility[key] = byId(ids.panel).hidden;
    if (panelVisibility[key] && (key === "hierarchy" || narrowWorkspace.matches)) explorerOpen = false;
    if (panelVisibility[key] && narrowWorkspace.matches) {
      for (const sibling of Object.keys(sidePanels)) if (sibling !== key) panelVisibility[sibling] = false;
    }
    showPanels();
  });
  byId(ids.close).addEventListener("click", () => {
    panelVisibility[key] = false;
    showPanels();
    byId(ids.toggle).focus();
  });
}
narrowWorkspace.addEventListener("change", () => {
  if (narrowWorkspace.matches && Object.values(sidePanels).every(ids => !byId(ids.panel).hidden)) {
    panelVisibility.properties = false;
  }
  showPanels();
});

function sourceBlocks() {
  return contentBlocks(history.current.root).filter(block => contentModules.get(block.type)?.readSource);
}

function report(message = "", error = false) {
  notice.textContent = message;
  notice.dataset.error = error;
  const feedback = document.querySelector("dialog[open] [data-dialog-feedback]");
  if (feedback) {
    feedback.textContent = message;
    feedback.hidden = !message;
    feedback.dataset.error = error;
  }
}

function hasDraft() {
  return source !== null && source.field.value !== source.original;
}

function updateNavigationStatus() {
  byId("mode-state").textContent = (currentView === "edit" ? editingMode + " · " : "")
    + spatialView + (spatialView === "canvas" ? " · " + Math.round(camera.zoom * 100) + "%" : "")
    + " · v" + version + (buildCommit ? " · " + buildCommit : "");
}

function updateStatus() {
  byId("document-title").textContent = byId("document-title").title = history.current.title;
  byId("file-state").textContent = [
    destination?.filename ?? "No file selected",
    history.dirty ? "Unsaved changes" : destination ? "Saved" : "",
    hasDraft() ? "Unapplied source" : "",
    pendingSave ? "Saving…" : conflict ? "File changed"
      : autosave && destination?.handle && history.dirty && !autoFailed ? "Autosave pending" : "",

  ].filter(Boolean).join(" · ");
  byId("file-state").dataset.dirty = history.dirty || hasDraft();
  updateNavigationStatus();
  byId("undo").disabled = !history.canUndo || hasDraft();
  byId("redo").disabled = !history.canRedo || hasDraft();
  for (const id of ["new", "new-from-file", "open", "save", "save-as", "choose-folder", "refresh-folder", "restore-folder", "forget-folder", "save-to-folder", "import", "download"]) {
    byId(id).disabled = busy;
  }
  for (const button of byId("explorer").querySelectorAll("[data-open-file]")) button.disabled = busy;
  scheduleAutosave();
}

function refreshModuleTools() {
  for (const [button, control] of visibleModuleControls) {
    if (control.selected) button.setAttribute("aria-pressed", control.selected());
  }
}

function activate(id, extend = false, preserve = false) {
  activeId = id;
  if (!preserve) {
    const parent = locate(history.current.root, id)?.parent;
    const previousParent = locate(history.current.root, selectedIds[0])?.parent;
    if (extend && parent && parent === previousParent) {
      selectedIds = selectedIds.includes(id) ? selectedIds.filter(item => item !== id) : [...selectedIds, id];
      if (!selectedIds.length) selectedIds = [id];
      activeId = selectedIds.at(-1);
    } else selectedIds = id ? [id] : [];
  }
  id = activeId;
  const selection = locate(history.current.root, id);
  const module = contentModules.get(selection?.block.type);
  const owner = history;
  const controls = editingMode === "composition" ? [] : [
    ...(editors.get(id)?.controls ?? []),
    ...(module?.tools?.({
      report,
      editSource: () => switchView("source", id),
      update: change => owner === history && changeBlock(id, change),
    }) ?? []),
  ];
  commands.clear("module");
  visibleModuleControls = [];
  const grouped = new Map();
  const nodes = [];
  for (const control of controls) {
    const { label, group, kind } = control;
    if (group) {
      if (!grouped.has(group)) {
        const select = document.createElement("select");
        select.setAttribute("aria-label", group);
        select.append(new Option(group + "…", ""));
        select.addEventListener("mousedown", event => {
          if (event.target !== select) event.preventDefault();
        });
        select.onchange = () => {
          const id = select.value;
          select.value = "";
          commands.run(id);
        };
        grouped.set(group, select);
        nodes.push(select);
      }
      const id = "module:" + label;
      grouped.get(group).append(new Option(label, id));
      commands.register(id, { label, group: "module", run: control.run });
    } else if (kind) {
      const field = document.createElement("input");
      field.type = kind;
      field.value = control.value?.() ?? "";
      field.title = label;
      field.setAttribute("aria-label", label);
      field.placeholder = label;
      field.addEventListener("change", () => control.run(field.value));
      nodes.push(field);
    } else {
      const button = document.createElement("button");
      button.textContent = label;
      button.addEventListener("mousedown", event => event.preventDefault());
      commands.bind("module:" + label, button, control.run, { group: "module" });
      visibleModuleControls.push([button, control]);
      nodes.push(button);
    }
  }
  moduleTools.replaceChildren(...nodes);
  refreshModuleTools();
  workspace.querySelectorAll("[data-handle]").forEach(node => node.remove());
  for (const host of workspace.querySelectorAll("[data-block-id]")) {
    const selecting = currentView === "edit" && editingMode === "composition";
    if (selecting && selectedIds.includes(host.dataset.blockId)) host.dataset.selected = "true";
    else delete host.dataset.selected;
    const movable = selecting && host.dataset.blockId !== history.current.root.id;
    host.toggleAttribute("data-manipulate", movable);
    if (movable && host.dataset.blockId === activeId) paintHandles(host);
  }
  if (editingMode === "composition" && currentView === "edit") renderComposition({
    root: history.current.root, activeId, selectedIds, report, changeDocument, commands,
    insert: addBlock,
    place: type => { placeType = type; workspace.dataset.placing = ""; workspace.focus({ preventScroll: true }); },
    move: (ids, target, before) => transferSelection(workspace, history.current.root, changeDocument, report, ids, target, before),
    arrange: operation => arrangeSelection(history.current.root, changeDocument, activeId, selectedIds, operation,
      ids => { selectedIds = ids; activeId = ids.at(-1); }),
    select(id, extend) {
      const page = spatialView === "paged" ? pageBlocks(history.current.root).findIndex(candidate => locate(candidate, id)) : -1;
      activate(id, extend);
      if (page >= 0 && page !== camera.page) {
        camera.page = page;
        renderView();
      }
    },
    selectNext(ids) {
      selectedIds = ids;
      activeId = ids.at(-1);
    },
  });
  moduleTools.hidden = activePreset.panels?.tools === false;
}

function changeDocument(change) {
  try {
    if (history.commit(change)) renderView();
    report();
    updateStatus();
    return true;
  } catch (error) {
    report(error.message, true);
    return false;
  }
}

function changeBlock(id, change) {
  return changeDocument(data => {
    const entry = locate(data.root, id);
    if (entry) change(entry.block.data, data);
  });
}

function commitBlock(id, module, markdown, typing = false) {
  try {
    history.commit(data => {
      const block = locate(data.root, id)?.block;
      if (!block) throw new Error("This block is unavailable.");
      module.writeSource(block.data, markdown);
    }, typing ? id : undefined);
    report();
    updateStatus();
    return true;
  } catch (error) {
    report(error.message, true);
    return false;
  }
}

function stepHistory(direction) {
  if (hasDraft()) return;
  const previousPreset = JSON.stringify(history.current.preset);
  if (!history[direction]()) return;
  if (JSON.stringify(history.current.preset) !== previousPreset) syncActivePreset(history.current.preset);
  renderView();
  report(direction === "undo" ? "Undid last change." : "Redid last change.");
}

function renderView() {
  const scroll = { x: workspace.scrollLeft, y: workspace.scrollTop };
  source = null;
  history.endTyping();
  for (const button of viewButtons) button.setAttribute("aria-current", button.dataset.view === currentView);
  byId("command-bar").dataset.screen = currentView;
  byId("command-bar").dataset.mode = editingMode;
  const composition = currentView === "edit" && editingMode === "composition";
  showPanels();
  if (!composition) commands.clear("composition");
  byId("context-bar").hidden = currentView === "source";
  byId("compose").setAttribute("aria-current", editingMode === "composition");
  byId("content").setAttribute("aria-current", editingMode === "content");
  if (!locate(history.current.root, activeId)) {
    activeId = undefined;
    selectedIds = [];
  }
  selectedIds = selectedIds.filter(id => locate(history.current.root, id));
  byId("spatial-view").value = spatialView;
  byId("spatial-view").disabled = currentView === "source";
  workspace.dataset.spatial = currentView === "source" ? "source" : spatialView;
  byId("camera-tools").hidden = currentView === "source" || spatialView !== "canvas";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";

  const pages = pageBlocks(history.current.root);
  camera.page = Math.min(camera.page, Math.max(0, pages.length - 1));
  byId("page-tools").hidden = currentView === "source" || spatialView !== "paged";
  byId("previous-page").disabled = camera.page === 0;
  byId("next-page").disabled = camera.page >= pages.length - 1;
  byId("add-page").hidden = currentView !== "edit";
  byId("capture-page-template").disabled = !pages.length;
  byId("page-number").textContent = pages.length ? (camera.page + 1) + " / " + pages.length : "No fixed pages";
  if (currentView === "source") {
    paperRenderer.destroy();
    renderSource();
  } else {
    const contentMode = currentView === "edit" && editingMode === "content";
    const paper = paperRenderer.render(history.current, contentMode ? (host, block, module) => {
      const editor = module.mountEditor(host, block.data, {
        resources: () => history.current.resources ?? {},
        selection: editorSelections.get(block.id),
        rememberSelection: selection => editorSelections.set(block.id, selection),
        update: change => changeBlock(block.id, change),
        report,
        editSource: () => switchView("source", block.id),
        rebuildTools: () => { if (activeId === block.id) activate(block.id, false, true); },
        commit: (markdown, typing) => commitBlock(block.id, module, markdown, typing),
        activate: () => { if (activeId !== block.id) activate(block.id); },
        undo: () => stepHistory("undo"),
        redo: () => stepHistory("redo"),
        endTyping: () => history.endTyping(),
        refreshTools: () => { if (activeId === block.id) refreshModuleTools(); },
      });
      editors.set(block.id, editor);
      const destroy = editor.destroy;
      editor.destroy = () => { editors.delete(block.id); destroy(); };
      return editor;
    } : undefined);
    framePaper(workspace, paper, history.current, spatialView, camera);
    if (currentView === "edit") {
      const firstVisible = paper.querySelector(":scope.paged-paper > :not(.outside-page) .content-block")?.dataset.blockId;
      activate(activeId ?? (composition ? history.current.root.id : firstVisible ?? editors.keys().next().value),
        false, selectedIds.length > 0);
    } else {
      commands.clear("module");
      visibleModuleControls = [];
      moduleTools.replaceChildren();
      for (const host of workspace.querySelectorAll("[data-selected], [data-manipulate]")) {
        delete host.dataset.selected;
        delete host.dataset.manipulate;
      }
      workspace.querySelectorAll("[data-handle]").forEach(node => node.remove());
    }
  }
  workspace.scrollTo(scroll.x, scroll.y);
  updateStatus();
}

function setPan(active) {
  panTool = active;
  workspace.toggleAttribute("data-pan-tool", active);
  byId("canvas-pan").setAttribute("aria-pressed", active);
}

function updateCamera() {
  const paper = workspace.querySelector(".canvas-frame .paper");
  if (paper) paper.style.transform = "translate(" + camera.x + "px, " + camera.y + "px) scale(" + camera.zoom + ")";
  byId("zoom-level").textContent = Math.round(camera.zoom * 100) + "%";
  updateNavigationStatus();
}

function resetCamera() {
  Object.assign(camera, { x: 0, y: 0, zoom: 1, page: 0 });
  updateCamera();
}

function zoom(factor, point) {
  const frame = workspace.querySelector(".canvas-frame");
  if (!frame) return;
  const bounds = frame.getBoundingClientRect();
  const x = point ? point.clientX - bounds.left : frame.clientWidth / 2;
  const y = point ? point.clientY - bounds.top : frame.clientHeight / 2;
  const next = Math.min(4, Math.max(.15, camera.zoom * factor));
  const ratio = next / camera.zoom;
  camera.x = x - (x - camera.x) * ratio;
  camera.y = y - (y - camera.y) * ratio;
  camera.zoom = next;
  updateCamera();
}

function fitCamera(onlyOverflow = false) {
  const frame = workspace.querySelector(".canvas-frame");
  const paper = frame?.firstElementChild;
  if (!paper?.offsetWidth || !paper.offsetHeight) return;
  const fitted = Math.min(frame.clientWidth / paper.offsetWidth, frame.clientHeight / paper.offsetHeight);
  if (onlyOverflow && fitted >= 1) return;
  camera.zoom = Math.max(.05, Math.min(1, fitted));
  camera.x = (frame.clientWidth - paper.offsetWidth * camera.zoom) / 2;
  camera.y = (frame.clientHeight - paper.offsetHeight * camera.zoom) / 2;
  updateCamera();
}

let sourceSelection;

function switchView(next, selection) {
  clearPlacement();
  if (next === currentView || !discardDraft()) return;
  const sourceBefore = currentView === "source";
  if (!sourceBefore) {
    visualScroll.x = workspace.scrollLeft;
    visualScroll.y = workspace.scrollTop;
  }
  currentView = next;
  sourceSelection = selection;
  renderView();
  if (next === "source") workspace.scrollTo(0, 0);
  else if (sourceBefore) workspace.scrollTo(visualScroll.x, visualScroll.y);
  report();
}

function renderSource() {
  const blocks = sourceBlocks();
  const id = sourceSelection ?? (blocks.some(block => block.id === activeId) ? activeId : blocks[0]?.id);
  const block = blocks.find(candidate => candidate.id === id);
  const module = block && contentModules.get(block.type);
  const panel = document.createElement("section");
  panel.className = "source-panel";
  panel.innerHTML = '<label for="source-block">Source to edit</label><select id="source-block"></select>'
    + '<label for="block-source"></label><textarea id="block-source" spellcheck="false"></textarea>'
    + '<div class="source-actions"><button class="primary">Apply</button><button>Discard</button></div>';

  const selection = panel.querySelector("select");
  selection.add(new Option("Document JSON", "", false, !block));
  for (const candidate of blocks) {
    const candidateModule = contentModules.get(candidate.type);
    const firstLine = candidateModule.readSource(candidate.data).split("\n", 1)[0];
    selection.add(new Option(candidate.label || firstLine.slice(0, 56) || candidateModule.sourceLabel,
      candidate.id, false, candidate.id === block?.id));
  }
  selection.addEventListener("change", () => {
    if (!discardDraft()) { selection.value = block?.id ?? ""; return; }
    sourceSelection = selection.value;
    renderView();
    byId("source-block").focus();
  });

  const field = panel.querySelector("textarea");
  panel.querySelector('label[for="block-source"]').textContent = module?.sourceLabel ?? "Document source (resources omitted)";
  const [apply, discard] = panel.querySelectorAll("button");
  const { resources, ...composition } = history.current;
  field.value = block ? module.readSource(block.data) : JSON.stringify(composition, null, 2);
  source = { field, original: field.value };

  function refreshDraft() {
    apply.disabled = discard.disabled = !hasDraft();
    updateStatus();
  }
  field.addEventListener("input", refreshDraft);
  apply.addEventListener("click", () => {
    if (block) {
      if (!commitBlock(block.id, module, field.value)) return;
      source.original = field.value;
      refreshDraft();
    } else {
      try {
        const next = JSON.parse(field.value);
        if (Object.hasOwn(next, "resources")) throw new Error("Resource bytes are managed through the editor.");
        if (resources) next.resources = resources;
        validateDocument(next);
        const previousPreset = JSON.stringify(history.current.preset);
        history.commit(draft => {
          for (const key of Object.keys(draft)) delete draft[key];
          Object.defineProperties(draft, Object.getOwnPropertyDescriptors(next));
        });
        if (JSON.stringify(next.preset) !== previousPreset) syncActivePreset(next.preset);
        renderView();
      } catch (error) { report(error.message, true); return; }
    }
    report("Source applied.");
  });
  discard.addEventListener("click", () => {
    field.value = source.original;
    report("Source draft discarded.");
    refreshDraft();
    field.focus();
  });
  workspace.replaceChildren(panel);
  refreshDraft();
}

function discardDraft() {
  return !hasDraft() || window.confirm("Discard the unapplied source changes?");
}

async function fileOperation(operation, action) {
  if (busy) return;
  busy = true;
  updateStatus();
  try {
    return await action();
  } catch (error) {
    if (error.name === "AbortError") report(operation + " canceled.");
    else report(operation + " failed. " + error.message, true);
  } finally {
    busy = false;
    updateStatus();
  }
}

function readAutosave() {
  try { return localStorage.getItem("penbook.autosave") === "true"; }
  catch { return false; }
}

function stopAutosaveTimer() {
  clearTimeout(autoTimer);
  autoTimer = undefined;
  scheduledSnapshot = undefined;
}

function scheduleAutosave() {
  if (!autosave || !destination?.handle || !history.dirty || hasDraft() || busy || pendingSave || conflict || autoFailed) {
    stopAutosaveTimer();
    return;
  }
  if (scheduledSnapshot === history.current) return;
  stopAutosaveTimer();
  scheduledSnapshot = history.current;
  autoTimer = setTimeout(async () => {
    stopAutosaveTimer();
    if (busy || !autosave || hasDraft() || !history.dirty) return;
    try { await saveInPlace({ background: true }); }
    catch (error) { handleWriteError(error, destination); }
    updateStatus();
  }, 900);
}

function handleWriteError(error, target) {
  autoFailed = true;
  if (error instanceof FileConflict && target) {
    conflict = { owner: history, target, revision: error.revision };
    byId("conflict-file").textContent = target.filename;
    byId("conflict-reload").disabled = error.revision === null;
    const dialog = byId("file-conflict");
    if (!dialog.open && !document.querySelector("dialog[open]")) dialog.showModal();
    report(target.filename + " changed outside Penbook. Resolve the conflict before saving.", true);
  } else report("Save failed. " + error.message, true);
}

function writeSnapshot(options, beforeWrite) {
  const owner = history;
  const snapshot = owner.current;
  const promise = (async () => {
    if (beforeWrite) await beforeWrite();
    const saved = await saveDocument(snapshot, options);
    if (owner === history && saved) {
      destination = saved;
      owner.markSaved(snapshot);
      renderFolder();
      autoFailed = false;
      conflict = undefined;
      report("Saved " + saved.filename + ".");
    }
    return saved;
  })();
  pendingSave = promise;
  updateStatus();
  return promise.finally(() => {
    if (pendingSave === promise) pendingSave = undefined;
    updateStatus();
  });
}

async function saveInPlace({ background = false, target, expected } = {}) {
  while (pendingSave) await pendingSave;
  target ??= destination;
  if (!target?.handle) return false;
  const { handle } = target;
  if (hasDraft()) throw new Error("Apply or discard the source draft before saving.");
  if (!background) history.endTyping();
  return !!await writeSnapshot({ ...target, expected: expected === undefined ? target.revision : expected }, async () => {
    if (handle.queryPermission && await handle.queryPermission({ mode: "readwrite" }) !== "granted") {
      throw new Error("Write access is unavailable. Use Save As to choose a writable file.");
    }
  });
}

async function prepareSwitch(message) {
  stopAutosaveTimer();
  if (conflict) {
    const dialog = byId("file-conflict");
    if (!dialog.open && !document.querySelector("dialog[open]")) dialog.showModal();
    report("Resolve the file conflict before switching documents.", true);
    return false;
  }
  try {
    if (pendingSave) await pendingSave;
    if (autosave && destination?.handle && !hasDraft()) {
      while (history.dirty) {
        if (!await saveInPlace()) break;
      }
    }
  } catch (error) {
    handleWriteError(error, destination);
    return false;
  }
  return (!history.dirty && !hasDraft()) || window.confirm(message);
}

async function openFile(file, handle, asTemplate = false) {
  const format = formatForFile(file.name);
  const data = format.decode(await file.text());
  const allowed = () => prepareSwitch("Discard your unsaved changes and open this file?");
  function canceled() {
    if (!autoFailed && !conflict) report("Open canceled.");
  }
  if (!await allowed()) { canceled(); return; }
  if (asTemplate) {
    loadDocument(documentFromTemplate(data));
    report("Created a new document from " + file.name + ".");
    return;
  }
  // Flushes can change the selected file. Recheck for edits made while reading that revision.
  if (handle) {
    while (true) {
      const snapshot = history.current;
      const draft = source?.field.value;
      file = await handle.getFile();
      const next = format.decode(await file.text());
      const revision = await fileRevision(file);
      if (snapshot === history.current && draft === source?.field.value) {
        loadDocument(next, { handle, filename: file.name, format, revision });
        break;
      }
      if (!await allowed()) { canceled(); return; }
    }
  } else loadDocument(data, { filename: file.name, format });
  report("Opened " + file.name + ".");
}

function open(importOnly = false, asTemplate = false) {
  return fileOperation("Open", async () => {
    const result = await pickDocument(importOnly);
    if (!result?.file) { report("Open canceled."); return; }
    await openFile(result.file, result.handle, asTemplate);
  });
}

function save(formatName, target) {
  if (hasDraft()) {
    report("Apply or discard the source draft before saving.", true);
    return;
  }
  if (!formatName && conflict) {
    byId("file-conflict").showModal();
    return;
  }
  if (!formatName && !destination?.handle) { chooseSaveFormat(); return; }
  return fileOperation("Save", async () => {
    stopAutosaveTimer();
    if (!formatName) {
      try { await saveInPlace(); }
      catch (error) { handleWriteError(error, destination); }
      return;
    }
    try { if (pendingSave) await pendingSave; }
    catch { /* A manual copy can still save the current revision. */ }
    history.endTyping();
    const format = formats.get(formatName);
    const stem = history.current.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").trim().replace(/[. ]+$/, "") || "note";
    const filename = stem + format.extension;
    let file;
    if (target === "folder") {
      let handle;
      try { handle = await directory.getFileHandle(filename); }
      catch (error) { if (error.name !== "NotFoundError") throw error; }
      if (handle) {
        const revision = await fileRevision(await handle.getFile());
        if (!window.confirm("Replace " + filename + " in the workspace folder?")) {
          report("Save canceled.");
          return;
        }
        file = { handle, revision };
      } else {
        handle = await directory.getFileHandle(filename, { create: true });
        const created = await handle.getFile();
        if (created.size) throw new Error("A file with that name appeared. Try Save As or choose a different name.");
        file = { handle, revision: await fileRevision(created) };
      }
    }
    try {
      const saved = await writeSnapshot({
        handle: file?.handle, expected: file?.revision, format, filename, downloadOnly: target === "download",
      });
      if (!saved) report("Requested a download of " + filename + ".");
      else if (target === "folder") {
        try { await refreshFolder(); }
        catch { report("Saved " + saved.filename + ". The folder listing could not refresh."); }
      }
    } catch (error) {
      if (error instanceof FileConflict && file) handleWriteError(error, { ...file, format, filename });
      else throw error;
    }
  });
}

byId("autosave").checked = autosave;
byId("autosave").addEventListener("change", event => {
  autosave = event.target.checked;
  autoFailed = false;
  try { localStorage.setItem("penbook.autosave", String(autosave)); } catch { /* Keep the session setting. */ }
  updateStatus();
});

byId("conflict-copy").onclick = () => {
  byId("file-conflict").close();
  chooseSaveFormat();
};
byId("conflict-overwrite").onclick = () => fileOperation("Overwrite", async () => {
  if (conflict?.owner !== history) return;
  const { target, revision } = conflict;
  try {
    await saveInPlace({ target, expected: revision });
    byId("file-conflict").close();
  } catch (error) { handleWriteError(error, target); }
});
byId("conflict-reload").onclick = () => fileOperation("Reload", async () => {
  if (conflict?.owner !== history || !window.confirm("Discard unsaved changes and reload the changed file?")) return;
  const { target } = conflict;
  const file = await target.handle.getFile();
  const data = target.format.decode(await file.text());
  const revision = await fileRevision(file);
  byId("file-conflict").close();
  loadDocument(data, { ...target, revision });
  report("Reloaded " + target.filename + ".");
});

workspace.addEventListener("click", event => {
  if (currentView !== "edit" || workspace.hasAttribute("data-gesture-click")) return;
  const hit = event.target.closest("[data-block-id]");
  if (!hit) return;
  if (event.target.closest("a")) event.preventDefault();
  if (editingMode === "composition" && hit.dataset.blockId === activeId && !event.shiftKey) return;
  activate(hit.dataset.blockId, event.shiftKey);
});

function syncActivePreset(preset) {
  activePreset = structuredClone(preset);
  spatialView = preset.view;
  editingMode = preset.mode ?? "content";
}

function loadDocument(data, file) {
  const next = new DocumentHistory(data, !!file);
  paperRenderer.destroy();
  editorSelections.clear();
  history = next;
  stopAutosaveTimer();
  setPan(false);
  autoFailed = false;
  conflict = undefined;
  clearPlacement();
  destination = file;
  renderFolder();
  syncActivePreset(data.preset);
  currentView = "edit";
  visualScroll.x = visualScroll.y = 0;
  resetCamera();
  activeId = sourceSelection = undefined;
  selectedIds = [];
  workspace.scrollTo(0, 0);
  renderView();
  if (spatialView === "canvas") fitCamera(true);
  if (!file && editingMode === "content") requestAnimationFrame(() => { if (history === next) editors.get(activeId)?.focus?.(); });
}

function changePage(delta) {
  camera.page = Math.max(0, camera.page + delta);
  activeId = undefined;
  selectedIds = [];
  renderView();
  workspace.scrollTo(0, 0);
}
commands.bind("previous-page", byId("previous-page"), () => changePage(-1), { label: "Previous page" });
commands.bind("next-page", byId("next-page"), () => changePage(1), { label: "Next page" });
commands.bind("add-page", byId("add-page"), () => {
  changeDocument(data => {
    newPage(data.root, activePreset);
    camera.page = pageBlocks(data.root).length - 1;
    activeId = undefined;
    selectedIds = [];
  });
}, { available: () => currentView === "edit" && spatialView === "paged" });

bindPresetControls({
  current: () => activePreset,
  replace(preset) {
    if (!discardDraft()) return false;
    syncActivePreset(preset);
    renderView();
    return true;
  },
  create: (preset, title) => fileOperation("New document", async () => {
    if (!await prepareSwitch("Discard unsaved changes and create a new document?")) return false;
    loadDocument(configuredDocument(preset, title));
    return true;
  }),
  capturePage() {
    if (hasDraft()) { report("Apply or discard the source draft first.", true); return; }
    const page = pageBlocks(history.current.root)[camera.page];
    if (!page) { report("Choose a fixed-size page first.", true); return; }
    const template = structuredClone(page);
    if (changeDocument(data => { data.preset.pageTemplate = template; })) {
      activePreset = { ...activePreset, pageTemplate: template };
      report("Page template saved to this document.");
    }
  },
  save() {
    if (hasDraft()) { report("Apply or discard the source draft first.", true); return; }
    if (changeDocument(data => { data.preset = structuredClone(activePreset); })) report("Document preset updated. Save the file to keep it.");
  },
  report,
  commands,
});
bindCommandPalette(commands);

byId("spatial-view").addEventListener("change", event => {
  spatialView = event.target.value;
  if (currentView !== "source") renderView();
});
commands.bind("pan-canvas", byId("canvas-pan"), () => setPan(!panTool), {
  label: "Pan canvas", available: () => spatialView === "canvas" && currentView !== "source",
});
commands.bind("zoom-in", byId("zoom-in"), () => zoom(1.25), { label: "Zoom in", available: () => spatialView === "canvas" && currentView !== "source" });
commands.bind("zoom-out", byId("zoom-out"), () => zoom(.8), { label: "Zoom out", available: () => spatialView === "canvas" && currentView !== "source" });
commands.bind("fit-camera", byId("fit-camera"), () => fitCamera(), { label: "Fit board to view", available: () => spatialView === "canvas" && currentView !== "source" });
commands.bind("reset-camera", byId("reset-camera"), resetCamera, { available: () => spatialView === "canvas" && currentView !== "source" });
workspace.addEventListener("wheel", event => {
  if (spatialView !== "canvas" || currentView === "source" || !event.ctrlKey) return;
  event.preventDefault();
  zoom(event.deltaY > 0 ? .9 : 1.1, event);
}, { passive: false });

installCompositionGestures({
  workspace, camera, updateCamera, changeDocument, activate, report,
  root: () => history.current.root, selected: () => selectedIds,
  state: () => ({ currentView, editingMode, spatialView, placeType, panTool }),
  place(point) { const type = placeType; clearPlacement(); addBlock(type, point); },
  select(ids) { selectedIds = ids; activate(ids.at(-1), false, true); },
});

for (const [id, mode] of [["compose", "composition"], ["content", "content"]]) {
  commands.bind(id, byId(id), () => {
    if (currentView !== "edit" || editingMode === mode) return;
    editingMode = mode;
    clearPlacement();
    renderView();
    if (mode === "content") editors.get(activeId)?.focus?.();
  });
}

commands.bind("open", byId("open"), () => open());
commands.bind("new-from-file", byId("new-from-file"), () => open(false, true), { available: () => !busy });
commands.bind("save", byId("save"), () => save(), { shortcut: "Ctrl S" });
function chooseSaveFormat(target) {
  saveTarget = target;
  byId("save-title").textContent = target === "folder" ? "Save a copy to folder" : target === "download" ? "Download" : "Save as";
  saveOptions.returnValue = "";
  saveOptions.showModal();
}
commands.bind("save-as", byId("save-as"), () => chooseSaveFormat(), { shortcut: "Ctrl Shift S" });
commands.bind("save-to-folder", byId("save-to-folder"), () => chooseSaveFormat("folder"));
commands.bind("download", byId("download"), () => chooseSaveFormat("download"));
commands.bind("import", byId("import"), () => open(true));
saveOptions.addEventListener("close", () => {
  if (!formats.has(saveOptions.returnValue)) {
    report("Save canceled.");
  }
});
for (const button of saveOptions.querySelectorAll("button")) {
  button.addEventListener("click", event => {
    if (!formats.has(button.value)) return;
    event.preventDefault();
    saveOptions.close(button.value);
    save(button.value, saveTarget);
  });
}
commands.bind("undo", byId("undo"), () => stepHistory("undo"), { shortcut: "Ctrl Z" });
commands.bind("redo", byId("redo"), () => stepHistory("redo"), { shortcut: "Ctrl Shift Z" });

for (const button of viewButtons) {
  commands.bind("view:" + button.dataset.view, button, () => switchView(button.dataset.view));
}

byId("hierarchy").addEventListener("keydown", event => {
  const row = event.target.closest("[data-tree-id]");
  if (!row) return;
  const next = {
    ArrowUp: row.previousElementSibling,
    ArrowDown: row.nextElementSibling,
    Home: row.parentElement.firstElementChild,
    End: row.parentElement.lastElementChild,
  }[event.key];
  if (next) {
    event.preventDefault();
    next.focus();
  }
});

workspace.addEventListener("keydown", event => {
  if (event.target !== workspace || spatialView !== "paged" || !["PageUp", "PageDown"].includes(event.key)) return;
  event.preventDefault();
  commands.run(event.key === "PageUp" ? "previous-page" : "next-page");
});

document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing || document.querySelector("dialog[open]")) return;
  if (event.key === "Escape" && placeType) { clearPlacement(); return; }
  if (event.key === "Escape" && panTool) { setPan(false); return; }
  if (event.key === "Escape" && explorerOpen && !event.target.closest(".ProseMirror, textarea, input, select")) {
    byId("close-files").click();
    return;
  }
  if (!(event.ctrlKey || event.metaKey)) return;
  const key = event.key.toLowerCase();
  if (key === "k") {
    event.preventDefault();
    byId("commands").click();
  } else if (key === "s") {
    event.preventDefault();
    commands.run(event.shiftKey ? "save-as" : "save");
  } else if ((key === "z" || key === "y") && !event.target.matches("textarea, input, select")) {
    event.preventDefault();
    commands.run(key === "y" || event.shiftKey ? "redo" : "undo");
  }
});
window.addEventListener("beforeunload", event => {
  if (!history.dirty && !hasDraft()) return;
  event.preventDefault();
});

commands.bind("files", byId("files"), () => {
  if (activePreset.panels?.explorer === false) {
    report("Enable the Files panel in Presets to open it.");
    return;
  }
  explorerOpen = !explorerOpen;
  showPanels();
  if (explorerOpen) byId("close-files").focus();
});
byId("close-files").addEventListener("click", () => {
  explorerOpen = false;
  showPanels();
  byId("files").focus();
});

function fileButton(host, name, run) {
  const button = document.createElement("button");
  button.textContent = name;
  button.dataset.openFile = "";
  button.addEventListener("click", run);
  host.append(button);
  return button;
}

function renderFolder() {
  const listing = byId("folder-files");
  listing.replaceChildren();
  const query = byId("folder-search").value.trim().toLocaleLowerCase();
  const filtered = folderHandles.filter(handle => handle.name.toLocaleLowerCase().includes(query));
  if (byId("folder-sort").value === "desc") filtered.reverse();
  for (const handle of filtered) {
    const button = fileButton(listing, handle.name, () => fileOperation("Open", async () => {
      await openFile(await handle.getFile(), handle);
      renderFolder();
    }));
    button.disabled = busy;
    if (destination?.filename === handle.name && destination.handle?.isSameEntry) {
      destination.handle.isSameEntry(handle).then(same => button.setAttribute("aria-current", same)).catch(() => {});
    }
  }
  byId("folder-name").textContent = directory ? directory.name + (!folderHandles.length ? " · No Penbook files"
    : !filtered.length ? " · No matches" : "") : lastFolder?.name ?? "";
  byId("folder-filters").hidden = !directory;
  byId("refresh-folder").hidden = !directory;
  byId("save-to-folder").hidden = !directory;
  byId("restore-folder").hidden = !lastFolder || !!directory;
  byId("forget-folder").hidden = !lastFolder;
}

async function refreshFolder(selected = directory) {
  folderHandles = await listDocuments(selected);
  directory = selected;
  renderFolder();
}

commands.bind("choose-folder", byId("choose-folder"), () => fileOperation("Choose folder", async () => {
  if (!window.showDirectoryPicker) throw new Error("Folder access is unavailable. Use Import or Download.");
  const selected = await window.showDirectoryPicker({ mode: "readwrite" });
  await refreshFolder(selected);
  lastFolder = selected;
  renderFolder();
  try { await rememberedFolder(selected); report("Opened workspace " + selected.name + "."); }
  catch { report("Opened " + selected.name + ". This browser could not remember its permission.", true); }
}));
commands.bind("refresh-folder", byId("refresh-folder"), () => fileOperation("Refresh folder", async () => {
  await refreshFolder();
  report("Folder listing refreshed.");
}), { available: () => !busy && !!directory });
commands.bind("restore-folder", byId("restore-folder"), () => fileOperation("Restore folder access", async () => {
  if (await lastFolder.requestPermission({ mode: "readwrite" }) !== "granted") {
    throw new Error("Folder permission was denied.");
  }
  await refreshFolder(lastFolder);
}), { available: () => !busy && !!lastFolder && !directory });
commands.bind("forget-folder", byId("forget-folder"), () => fileOperation("Forget folder", async () => {
  await rememberedFolder(null);
  lastFolder = directory = undefined;
  folderHandles = [];
  renderFolder();
}), { available: () => !busy && !!lastFolder });
for (const id of ["folder-search", "folder-sort"]) byId(id).addEventListener("input", renderFolder);
rememberedFolder().then(async handle => {
  if (!handle || lastFolder || busy) return;
  lastFolder = handle;
  renderFolder();
  if (await handle.queryPermission({ mode: "readwrite" }) === "granted" && lastFolder === handle && !busy) {
    await refreshFolder(handle);
  }
}).catch(() => { /* Users can still grant access again from Files. */ });

for (const [stem, name] of [
  ["research-note", "Research note"],
  ["workshop-note", "Workshop follow-up"],
  ["architectural-sheet", "Architectural sheet"],
  ["moodboard", "Moodboard"],
  ["thinking-board", "Visual thinking board"],
  ["paged-notebook", "Paged notebook"],
  ["mixed-composition", "Mixed composition"],
]) {
  fileButton(byId("demo-files"), name, () => fileOperation("Open", async () => {
    const filename = stem + ".html";
    const response = await fetch(import.meta.env.BASE_URL + "demos/" + filename);
    if (!response.ok) throw new Error("The demo could not be loaded.");
    await openFile(new File([await response.blob()], filename, { type: "text/html" }));
  }));
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => { byId("offline-state").textContent = "Ready offline"; })
    .catch(() => { byId("offline-state").textContent = "Offline setup unavailable"; });
}

function clearPlacement() {
  placeType = undefined;
  workspace.removeAttribute("data-placing");
}

function addBlock(type, point, prepare) {
  const inserted = insertBlock({
    workspace, root: history.current.root, changeDocument, activeId, type, point, prepare,
    defaults: activePreset.newContainer, select: ids => { selectedIds = ids; activeId = ids.at(-1); },
  });
  if (inserted) workspace.focus({ preventScroll: true });
}

bindBlockClipboard({
  workspace, current: () => history.current, composition: () => currentView === "edit" && editingMode === "composition",
  active: () => activeId, selected: () => selectedIds, changeDocument, report,
  select: ids => { selectedIds = ids; activeId = ids.at(-1); },
});

bindImageTransfer({
  workspace, state: () => ({ enabled: currentView === "edit" && !hasDraft(),
    content: editingMode === "content", owner: history, root: history.current.root, activeId }),
  insert: (point, prepare) => addBlock("image", point, prepare),
  replace: changeBlock, report,
});

installWorkspaceChrome(commands);
renderView();
editors.get(activeId)?.focus?.();
