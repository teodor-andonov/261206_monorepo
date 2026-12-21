import { Ellipsis, Layers3, Scan } from 'lucide';
import { objectKey } from '../core/object-query.js';
import { objectRef } from '../core/references.js';
import { validateRepresentations } from '../tools/project/representations.js';
import { showMenu } from './context-menu.js';
import { el, iconButton, input, select, toolbar } from './dom.js';
import { parseSourceJSON, sourceJSON } from './source-drafts.js';

const keys = { view: ['views', 'defaultView', 'activeView'], scene: ['scenes', 'defaultScene', 'activeScene'] };
const labels = { view: 'View', scene: 'Scene' };
let cachedEntry, cachedText, cachedDescriptor;

export function representationProject(app) {
  const source = app.state.project?.project;
  const entry = app.drafts.get('project.json');
  if (!entry || !app.drafts.has(entry)) return source;
  if (entry !== cachedEntry || entry.draft !== cachedText) {
    cachedEntry = entry;
    cachedText = entry.draft;
    try { cachedDescriptor = validateRepresentations(parseSourceJSON(cachedText)); }
    catch { cachedDescriptor = undefined; }
  }
  return cachedDescriptor ?? source;
}

export function activeRepresentation(app, kind) {
  const project = representationProject(app);
  const [items, fallback, active] = keys[kind];
  const id = app.state[active];
  return Object.hasOwn(project?.[items] ?? {}, id) ? id : project?.[fallback];
}

export function updateRepresentation(app, entry, kind, id, update) {
  const descriptor = parseSourceJSON(entry.draft);
  const [items] = keys[kind];
  const changes = { ...descriptor[items], [id]: update(descriptor[items]?.[id]) };
  const next = validateRepresentations({ ...descriptor, [items]: changes });
  app.editSource(entry, sourceJSON(next), labels[kind] + ' · ' + changes[id].name);
}

export function registerPresentationCommands({ app, add, context, openPanel, ask, ready }) {
  const { state } = app;
  const available = () => ready() && Boolean(state.project.project.defaultView);
  const selectItem = (kind, id = activeRepresentation(app, kind)) => {
    if (id) context.update({ selection: { type: 'representation', kind, id } });
  };
  const resetScene = { workingVisibility: null, showAll: false, objectIsolation: null, modelIsolation: null };
  const activate = (kind, id = activeRepresentation(app, kind)) => {
    const [items, , active] = keys[kind];
    if (!Object.hasOwn(representationProject(app)?.[items] ?? {}, id)) return;
    context.update(kind === 'view'
      ? { [active]: id, temporaryCamera: null, viewActivation: (state.viewActivation ?? 0) + 1 }
      : { [active]: id, ...resetScene });
    openPanel('viewer');
  };
  add('presentation.select', 'Select View or Scene', Scan, selectItem, available, { contextual: true });
  add('presentation.inspect', 'Inspect View or Scene', Scan, (kind, id) => {
    selectItem(kind, id);
    openPanel('inspector');
  }, available, { contextual: true });
  add('presentation.activate', 'Activate View or Scene', Layers3, activate, available, { contextual: true });
  add('presentation.default', 'Set project default', Layers3, async (kind, id) => {
    const entry = await app.drafts.load(state.project.files, 'project.json');
    if (!entry) return;
    const [, fallback] = keys[kind];
    const next = validateRepresentations({ ...parseSourceJSON(entry.draft), [fallback]: id });
    app.editSource(entry, sourceJSON(next), 'Default ' + labels[kind]);
    selectItem(kind, id);
    openPanel('inspector');
  }, available, { contextual: true });

  async function saveWorking(kind, asNew) {
    const files = state.project.files;
    const [items] = keys[kind];
    const originalId = activeRepresentation(app, kind);
    const entry = await app.drafts.load(files, 'project.json');
    if (!entry) return;
    const original = parseSourceJSON(entry.draft)[items]?.[originalId];
    if (!original) throw new Error('The active ' + labels[kind] + ' is unavailable.');
    let id = originalId, name = original.name;
    if (asNew) {
      const control = input(name + ' copy');
      control.required = true;
      name = (await ask('Save ' + labels[kind] + ' as new', [['Name', control]], 'Save'))?.[0]?.trim();
      if (!name || state.project?.files !== files) return;
      const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || kind;
      const current = parseSourceJSON(entry.draft)[items];
      id = base;
      for (let suffix = 2; Object.hasOwn(current, id); suffix++) id = base + '-' + suffix;
    }
    let next = { ...original, name };
    if (kind === 'view') next.camera = state.temporaryCamera ?? original.camera;
    else {
      const lenses = [...(original.lenses ?? [])];
      const visibility = (name, visible, refs) => lenses.push({ name, ...(refs && { query: { refs } }), set: { object: { visible } } });
      if (state.showAll) visibility('Show all', true);
      const records = app.records();
      for (const visible of [false, true]) {
        const refs = records.filter(record => state.workingVisibility?.get(objectKey(record)) === visible)
          .map(record => objectRef(record.modelId, record.id));
        if (refs.length) visibility(visible ? 'Shown objects' : 'Hidden objects', visible, refs);
      }
      if (state.objectIsolation) {
        visibility('Hide outside isolation', false);
        visibility('Isolated objects', true, state.objectIsolation.map(ref => objectRef(ref.modelId, ref.id)));
      }
      next.lenses = lenses;
    }
    updateRepresentation(app, entry, kind, id, () => next);
    await app.commitDraft(entry);
    if (!app.drafts.has(entry)) activate(kind, id);
    else {
      selectItem(kind, id);
      openPanel('inspector');
    }
  }
  for (const [kind, label] of Object.entries(labels)) {
    add('presentation.save.' + kind, 'Update active ' + label, Layers3, () => saveWorking(kind, false), available);
    add('presentation.new.' + kind, 'Save ' + label + ' as new', Layers3, () => saveWorking(kind, true), available);
  }
}

export function representationSelectors(app) {
  const root = toolbar();
  const updates = Object.keys(keys).map(kind => {
    const [items] = keys[kind];
    const label = labels[kind];
    const picker = select([]);
    picker.setAttribute('aria-label', label);
    picker.onchange = () => app.run('presentation.activate', kind, picker.value);
    const menu = iconButton(Ellipsis, label + ' actions', () => showMenu(menu, [
      { label: 'Inspect ' + label, action: () => app.run('presentation.inspect', kind) },
      { label: 'Reset temporary ' + label, action: () => app.run('presentation.activate', kind) },
      { label: 'Update active ' + label, action: () => app.run('presentation.save.' + kind) },
      { label: 'Save ' + label + ' as new', action: () => app.run('presentation.new.' + kind) },
      { label: 'Set as project default', action: () => app.run('presentation.default', kind, picker.value) },
    ]));
    const status = el('span', 'muted');
    root.append(picker, menu, status);
    let previous;
    return project => {
      const active = activeRepresentation(app, kind);
      const choices = Object.entries(project?.[items] ?? {}).map(([id, item]) => [id, item.name]);
      const signature = JSON.stringify(choices);
      if (signature !== previous) {
        previous = signature;
        picker.replaceChildren(...choices.map(([id, name]) => new Option(name, id)));
      }
      picker.value = active ?? '';
      const { temporaryCamera, workingVisibility, showAll, objectIsolation } = app.state;
      const temporary = kind === 'view' ? temporaryCamera : workingVisibility || showAll || objectIsolation;
      const draft = JSON.stringify(project?.[items]?.[active]) !== JSON.stringify(app.state.project?.project[items]?.[active]);
      status.textContent = [temporary && 'Temporary ' + label, draft && 'Unsaved ' + label].filter(Boolean).join(' · ');
    };
  });
  return { root, update() {
    const project = representationProject(app);
    root.hidden = !project?.defaultView;
    for (const update of updates) update(project);
  } };
}
