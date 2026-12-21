import { isMissingFile, saveDraft, type ProjectReader, type ProjectWriter } from '../tools/project/files.ts';

type DraftFiles = ProjectReader & ProjectWriter;

interface SourceDraft {
  key: string;
  path: string;
  files: DraftFiles;
  savedText: string | undefined;
  initialText: string;
  draft: string;
  running?: Promise<void>;
  error?: string;
}

interface DraftOptions {
  currentFiles(): DraftFiles | undefined;
  validate?(entry: SourceDraft, text: string): void;
  changed?(reason: 'edit' | 'save'): void;
}

export const parseSourceJSON = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, ''));
export const sourceJSON = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
export function isTextSource(path: string) {
  return !/\.(3dm|png|jpe?g|gif|webp|ico|pdf|wasm|zip|glb|bin|woff2?|ttf)$/i.test(path);
}

export function createSourceDrafts({ currentFiles, validate = () => {}, changed = () => {} }: DraftOptions) {
  const entries = new Map<string, SourceDraft>();
  const pending = new Map<string, Promise<SourceDraft | undefined>>();
  const get = (path: string) => entries.get(path);
  const current = (entry: SourceDraft | undefined) => entry && entry.files === currentFiles() && get(entry.path) === entry;
  const has = (entry: SourceDraft | undefined) => Boolean(entry && current(entry) &&
    (entry.running || entry.draft !== (entry.savedText ?? entry.initialText)));
  const dirty = () => [...entries.values()].filter(has);
  function ensure(entry: SourceDraft) {
    if (!current(entry)) throw new Error('This draft is no longer in an editable project.');
  }
  function fromSnapshot(path: string, savedText?: string, missingText?: string): SourceDraft {
    const existing = get(path);
    if (existing) return existing;
    const initialText = savedText ?? missingText;
    const files = currentFiles();
    if (!files || initialText === undefined) throw new Error('Source is unavailable · ' + path);
    const entry = { key: path, path, files, savedText, initialText, draft: initialText };
    entries.set(path, entry);
    return entry;
  }
  function load(files: DraftFiles, path: string, missingText?: string) {
    if (currentFiles() !== files) return Promise.resolve();
    if (get(path)) return Promise.resolve(get(path));
    if (!pending.has(path)) {
      const operation = files.readText(path).catch(error => {
        if (missingText !== undefined && isMissingFile(error)) return undefined;
        throw error;
      }).then(savedText => {
        if (currentFiles() !== files || pending.get(path) !== operation) return;
        return fromSnapshot(path, savedText, missingText);
      }).finally(() => { if (pending.get(path) === operation) pending.delete(path); });
      pending.set(path, operation);
    }
    return pending.get(path);
  }
  function edit(entry: SourceDraft, text: string) {
    ensure(entry);
    entry.draft = text;
    entry.error = undefined;
    changed('edit');
  }
  function save(entry: SourceDraft) {
    ensure(entry);
    if (entry.running) return entry.running;
    if (!has(entry)) return Promise.resolve();
    const text = entry.draft;
    entry.error = undefined;
    entry.running = Promise.resolve().then(async () => {
      validate(entry, text);
      await saveDraft(entry.files, entry.path, entry.savedText, text);
      entry.savedText = entry.initialText = text;
    }).catch(error => {
      entry.error = error instanceof Error ? error.message : String(error);
      throw error;
    }).finally(() => { entry.running = undefined; changed('save'); });
    changed('save');
    return entry.running;
  }
  async function saveAll(targets: Iterable<SourceDraft>) {
    for (const entry of new Set(targets)) await save(entry);
  }
  async function discard(entry: SourceDraft) {
    if (!current(entry)) return;
    await entry.running?.catch(() => {});
    entry.draft = entry.savedText ?? entry.initialText;
    entry.error = undefined;
    changed('edit');
  }
  async function refresh(files: DraftFiles, paths: ReadonlySet<string>) {
    for (const entry of [...entries.values()]) {
      if (!current(entry) || has(entry)) continue;
      const before = entry.savedText;
      const text = paths.has(entry.path) ? await files.readText(entry.path).catch(error => {
        if (isMissingFile(error)) return undefined;
        throw error;
      }) : undefined;
      if (currentFiles() !== files || !current(entry) || has(entry) || entry.savedText !== before) continue;
      if (text === before) continue;
      if (text === undefined) entries.delete(entry.path);
      else entry.savedText = entry.initialText = entry.draft = text;
    }
  }
  return { get, load, fromSnapshot, edit, refresh, entries: dirty, has,
    canSave: (entry: SourceDraft | undefined) => has(entry) && !entry?.running,
    status: (entry: SourceDraft | undefined) => entry?.error ?? (entry?.running ? 'Saving…' : has(entry) ? 'Unsaved' : 'Saved'),
    saveAll, save, discard,
    clear() {
      if (dirty().length) throw new Error('Resolve unsaved drafts before switching projects.');
      entries.clear(); pending.clear();
    },
  };
}
