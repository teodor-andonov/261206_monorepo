import { saveDraft } from '../tools/project/project.js';

export const parseSourceJSON = (text) => JSON.parse(text.replace(/^\uFEFF/, ''));
export const sourceJSON = (value) => JSON.stringify(value, null, 2) + '\n';
export function isTextSource(path) {
  return !/\.(3dm|png|jpe?g|gif|webp|ico|pdf|wasm|zip|glb|bin|woff2?|ttf)$/i.test(path);
}
const missing = error => error.name === 'NotFoundError' || error.code === 'ENOENT';
const fileKey = path => 'file:' + path;
const projectionKey = key => 'projection:' + key;

// One project-scoped owner for file drafts and unfinished JSON projections.
// A projection is not an authored file: retain its literal text until it can
// be validated and applied to the exact source snapshots it was based on.
export function createSourceDrafts({ currentFiles, validate = () => {}, saved = () => {}, changed = () => {}, editable = () => true }) {
  const entries = new Map(), pending = new Map();
  const get = path => entries.get(fileKey(path));
  const projection = key => entries.get(projectionKey(key));
  const current = entry => entry?.files === currentFiles() && entries.get(entry.key) === entry;
  const has = entry => Boolean(entry && current(entry) &&
    (entry.running || entry.draft !== (entry.savedText ?? entry.initialText)));
  const dirty = (predicate = () => true) => [...entries.values()].filter(entry => has(entry) && predicate(entry));
  function ensure(entry) {
    if (!editable() || !current(entry)) throw new Error('This draft is no longer in an editable Project.');
  }
  function fromSnapshot(path, savedText, missingText) {
    if (!get(path)) {
      const key = fileKey(path), initialText = savedText ?? missingText;
      entries.set(key, { key, kind:'file', path, paths:[path], files:currentFiles(), savedText, initialText, draft:initialText, label:path });
    }
    return get(path);
  }
  function load(files, path, missingText) {
    if (currentFiles() !== files) return Promise.resolve();
    const cached = get(path);
    if (cached) return Promise.resolve(cached);
    if (!pending.has(path)) {
      const operation = files.readText(path).catch(error => {
        if (missingText !== undefined && missing(error)) return undefined;
        throw error;
      }).then(savedText => {
        if (currentFiles() !== files || pending.get(path) !== operation) return;
        return fromSnapshot(path, savedText, missingText);
      }).finally(() => { if (pending.get(path) === operation) pending.delete(path); });
      pending.set(path, operation);
    }
    return pending.get(path);
  }
  function edit(entry, text, label = entry.label) {
    ensure(entry);
    if (entry.kind === 'projection' && entry.running) return;
    entry.draft = text;
    entry.label = label;
    entry.error = undefined;
    if (entry.kind === 'projection' && !has(entry)) entries.delete(entry.key);
    changed();
  }
  const snapshot = entry => ({ entry, text:entry.draft, savedText:entry.savedText });
  function stageProjection(target, text) {
    const { key, title, value, entries: sources = [], prepare, write, guard } = target;
    if (!editable() || !currentFiles()) throw new Error('No editable Project.');
    let entry = projection(key);
    if (!entry) {
      const identity = projectionKey(key);
      const dependencies = target.dependencies ?? sources.map(snapshot);
      const initialText = sourceJSON(value);
      if (text === initialText) return;
      if (dependencies.some(dep => !current(dep.entry))) throw new Error('The underlying source is no longer available.');
      const paths = dependencies.length ? [...new Set(dependencies.map(dep => dep.entry.path))] : ['workspace.json'];
      entry = { key:identity, kind:'projection', path:paths[0], paths, label:title, files:currentFiles(),
        initialText, draft:initialText, prepare, write, guard, target, dependencies: dependencies.map(dep => ({ ...dep })) };
      entries.set(identity, entry);
    }
    edit(entry,text);
    return entry;
  }
  function perform(entry, execute) {
    entry.error = undefined;
    const operation = Promise.resolve().then(execute);
    entry.running = operation.catch(error => {
      entry.error = error.message;
      throw error;
    }).finally(() => { entry.running = undefined; changed(); });
    changed();
    return entry.running;
  }
  async function persist(entry, text) {
    const before = entry.draft;
    if (text !== entry.savedText) await saveDraft(entry.files, entry.path, entry.savedText, text);
    if (entry.draft === before) entry.draft = text;
    entry.savedText = entry.initialText = text;
    entry.error = undefined;
  }
  function unchanged({ entry, text, savedText }) {
    return current(entry) && !entry.running && entry.draft === text && entry.savedText === savedText;
  }
  function requireUnchanged(dependencies) {
    if (!dependencies.every(unchanged)) throw new Error('The underlying source changed. Copy or discard this draft before editing the current source.');
  }
  function saveProjection(entry) {
    return perform(entry, async () => {
      requireUnchanged(entry.dependencies);
      if (entry.guard && !entry.guard()) throw new Error('The evaluated data changed. Copy or discard this draft before editing the current data.');
      const value = parseSourceJSON(entry.draft);
      if (entry.prepare) {
        const updates = entry.prepare(value);
        for (const [source, text] of updates) validate(source, text);
        let wrote = false;
        for (const dependency of entry.dependencies) {
          const { entry: source } = dependency;
          const text = updates.get(source);
          if (text === undefined || (text === dependency.text && !has(source))) continue;
          requireUnchanged([dependency]);
          // A successful write becomes the next baseline, even if a later file fails.
          await persist(source, text);
          dependency.savedText = dependency.text = text;
          wrote = true;
        }
        if (wrote) await saved(entry.label, entry.files);
      } else await entry.write(value);
      entries.delete(entry.key);
    });
  }
  async function saveAll(targets) {
    const ordered = [...new Set(targets)];
    for (const entry of [...ordered.filter(entry => entry.kind === 'projection'), ...ordered.filter(entry => entry.kind === 'file')]) {
      if (!has(entry)) continue;
      ensure(entry);
      if (entry.running) await entry.running;
      else if (entry.kind === 'projection') await saveProjection(entry);
      else {
        if (dirty(draft => draft.kind === 'projection' && draft.dependencies.some(dep => dep.entry === entry)).length) {
          throw new Error('Save or discard unfinished JSON edits for ' + entry.path + ' before saving this file.');
        }
        const text = entry.draft;
        await perform(entry, async () => {
          validate(entry, text);
          await persist(entry, text);
          await saved(entry.label, entry.files);
        });
      }
    }
  }
  async function discard(entry) {
    if (!current(entry)) return;
    await entry.running?.catch(() => {});
    if (entry.kind === 'projection') entries.delete(entry.key);
    else { entry.draft = entry.savedText ?? entry.initialText; entry.error = undefined; }
    changed();
  }
  async function refresh(files, paths) {
    for (const entry of [...entries.values()]) {
      if (entry.kind !== 'file' || !current(entry) || has(entry)) continue;
      const before = entry.savedText;
      const raw = paths.has(entry.path) ? await files.readText(entry.path).catch(error => {
        if (missing(error)) return undefined;
        throw error;
      }) : undefined;
      if (currentFiles() !== files || !current(entry) || has(entry) || entry.savedText !== before) continue;
      if (raw !== before) {
        if (raw === undefined) entries.delete(entry.key);
        else entry.savedText = entry.initialText = entry.draft = raw;
      }
    }
  }
  return { get, load, fromSnapshot, edit, snapshot, projection, stageProjection, refresh,
    entries:dirty, has, canSave:entry => has(entry) && !entry.running,
    status:entry => entry?.error ?? (entry?.running ? 'Saving…' : has(entry) ? 'Unsaved' : 'Saved'),
    saveAll, save:entry=>saveAll([entry]), discard,
    clear() {
      if (dirty().length) throw new Error('Resolve unsaved drafts before switching Projects.');
      entries.clear(); pending.clear();
    },
  };
}
