import { isMissingFile, listTree, parentPath, type ProjectFiles } from '../tools/project/files.ts';
import { addObject, isComputeSource, manifestPath, readObjectProject, requireProject, sourcePath, validateProject, type ObjectType, type Project } from '../tools/project/objects/project.ts';
import type { createObjectSession, RuntimeNotice } from '../tools/project/objects/session.ts';
import { createSourceDrafts, isTextSource, parseSourceJSON, sourceJSON } from './source-drafts.ts';

const computeStarter = `import type { ComputeContext, ComputeControls, ComputeResult } from "archbook";

export const controls = [
  { key: "target", label: "Model", type: "object", objectType: "Model", intent: "write" },
] satisfies ComputeControls;

export function run({ config }: ComputeContext<{ target: string }>): ComputeResult {
  return { [config.target]: { schema: {}, elements: [] } };
}
`;

type Runtime = ReturnType<typeof createObjectSession>;
type Source = string | Uint8Array;
type Draft = NonNullable<ReturnType<ReturnType<typeof createSourceDrafts>['get']>>;
interface ProjectHost {
  change: (kind: 'progress' | 'runtime' | 'draft' | 'source' | 'results', detail?: string) => void;
  report: (message: string, level: 'error') => void;
  createRuntime: (notify: (event: RuntimeNotice) => void) => Runtime;
}

export async function openProjectSession(files: ProjectFiles, { change, report, createRuntime }: ProjectHost) {
  let project = await readObjectProject(files).catch(error => {
    if (isMissingFile(error)) throw new Error('Choose a project folder containing src/project.json.');
    throw error;
  });
  let tree: Awaited<ReturnType<typeof listTree>> = [];
  let diskFiles = new Map<string, Source>();
  let diskVersions = new Map<string, string>();
  let submitted: ReadonlyMap<string, Source> | undefined;
  let latest: Runtime['latest'];
  let runtimeState: RuntimeNotice['state'] = 'evaluating';
  let progress: string | undefined;
  let failure: string | undefined;
  let revision = 0;
  let evaluatedRevision: number | undefined;
  let refreshTail: Promise<unknown> = Promise.resolve();
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let suppressDraftEvent = false;
  const runtime = createRuntime(event => {
    if (closed) return;
    runtimeState = event.state;
    progress = event.state === 'evaluating' ? event.progress?.computeId : undefined;
    failure = event.state === 'error' ? event.error.message : undefined;
    if (event.state === 'error') report(event.error.message, 'error');
    if (progress) {
      change('progress', project.objects.find(object => object.id === progress)?.name);
    } else change('runtime');
  });
  const drafts = createSourceDrafts({
    currentFiles: () => closed ? undefined : files,
    validate(entry, text) {
      if (!entry.path.endsWith('.json')) return;
      const parsed = parseSourceJSON(text);
      if (entry.path === manifestPath) validateProject(parsed);
    },
    changed(kind) {
      change('draft');
      if (!suppressDraftEvent && kind === 'edit') schedule();
    },
  });

  async function scan() {
    const entries = await listTree(files, 'src');
    const reads = await Promise.all(entries.filter(entry => entry.kind === 'file').map(async ({ path }) => {
      const stamp = JSON.stringify(await files.stat(path));
      const cached = diskVersions.get(path) === stamp ? diskFiles.get(path) : undefined;
      const content = cached ?? await (isTextSource(path) ? files.readText(path) : files.readBytes(path));
      return [path, stamp, content] as const;
    }));
    if (closed) return;
    const changed = reads.length !== diskFiles.size || reads.some(([path, stamp]) => stamp !== diskVersions.get(path));
    diskFiles = new Map(reads.map(([path, , value]) => [path, value]));
    diskVersions = new Map(reads.map(([path, stamp]) => [path, stamp]));
    tree = entries;
    suppressDraftEvent = true;
    try { await drafts.refresh(files, new Set(diskFiles.keys())); }
    finally { suppressDraftEvent = false; }
    if (changed) {
      change('source');
      const effective = authoredSources();
      const previous = submitted;
      if (!previous || effective.size !== previous.size ||
          [...effective].some(([path, value]) => previous.get(path) !== value)) schedule(0);
    }
  }

  function refresh() {
    const operation = refreshTail.then(scan);
    refreshTail = operation.catch(() => {});
    return operation;
  }

  function manifest() {
    const draft = drafts.get(manifestPath);
    if (draft) return draft;
    const text = diskFiles.get(manifestPath);
    if (typeof text !== 'string') throw new Error('Project manifest is unavailable.');
    return drafts.fromSnapshot(manifestPath, text);
  }

  function schedule(delay = 120) {
    clearTimeout(timer);
    const ticket = ++revision;
    if (closed) return;
    runtimeState = 'evaluating';
    progress = failure = undefined;
    timer = setTimeout(() => evaluate(ticket).catch(() => {}), delay);
  }

  function authoredSources() {
    const sources = new Map(diskFiles);
    for (const entry of drafts.entries()) sources.set(entry.path, entry.draft);
    return sources;
  }

  async function evaluate(ticket = ++revision, force?: readonly string[]) {
    clearTimeout(timer);
    if (closed) return;
    const sources = authoredSources();
    submitted = sources;
    let next;
    try {
      const text = sources.get(manifestPath);
      if (typeof text !== 'string') throw new Error('Project manifest is unavailable.');
      next = requireProject(parseSourceJSON(text));
    } catch (error) {
      return runtime.invalid(error);
    }
    project = next;
    const request = runtime.update(next, sources, force);
    const result = await request;
    if (!result || ticket !== revision || closed) return;
    latest = result;
    evaluatedRevision = ticket;
    const reordered = structuredClone(project);
    let stackChanged = false;
    for (const object of reordered.objects) {
      if (!('stack' in object)) continue;
      const stack = result.stacks.get(object.id);
      if (stack && (stack.length !== object.stack.length || stack.some((id, index) => id !== object.stack[index]))) {
        object.stack = stack;
        stackChanged = true;
      }
    }
    if (stackChanged) {
      suppressDraftEvent = true;
      try {
        project = reordered;
        drafts.edit(manifest(), sourceJSON(reordered));
      } finally { suppressDraftEvent = false; }
    }
    change('results');
    return result;
  }

  function editProject<T>(mutate: (project: Project) => T) {
    const next = requireProject(parseSourceJSON(manifest().draft));
    const result = mutate(next);
    validateProject(next);
    project = next;
    drafts.edit(manifest(), sourceJSON(next));
    return result;
  }

  async function workerEdit(operation: string, ...args: unknown[]) {
    const expected = revision;
    if (expected !== evaluatedRevision) throw new Error('Wait for the current draft to evaluate.');
    const next = await runtime.edit(operation, ...args);
    if (expected !== revision) throw new Error('The authored project changed during the edit.');
    project = next;
    drafts.edit(manifest(), sourceJSON(next));
  }

  const opened = {
    files, drafts, runtime, manifest, editProject, workerEdit, refresh,
    get tree() { return tree; },
    readSource(path: string) {
      const text = drafts.get(path)?.draft ?? diskFiles.get(path);
      return typeof text === 'string' ? text : undefined;
    },
    sourceDraft(path: string) {
      const text = diskFiles.get(path);
      const existing = drafts.get(path);
      if (existing) return existing;
      if (typeof text !== 'string') throw new Error('Source text is unavailable: ' + path);
      return drafts.fromSnapshot(path, text);
    },
    get project() { return project; },
    get latest() { return latest; },
    get state() { return runtimeState; },
    async createSource(path: string, text: string) {
      sourcePath(path);
      if (diskFiles.has(path) || drafts.get(path)) throw new Error('Source already exists: ' + path);
      const entry = drafts.fromSnapshot(path, undefined, '');
      drafts.edit(entry, text);
      return entry;
    },
    async save(entries: readonly Draft[]) {
      for (const entry of entries) {
        if (entry.path !== manifestPath && entry.savedText === undefined) await files.mkdir(parentPath(entry.path));
      }
      await drafts.saveAll(entries);
      await refresh();
    },
    async force(ids: readonly string[]) {
      return evaluate(undefined, ids);
    },
    async synchronize() {
      if (closed) throw new Error('The project is closed.');
      await refresh();
      if (evaluatedRevision !== revision) await evaluate();
      if (!latest) throw new Error('No evaluated project results are available.');
    },
    get evaluation() {
      return { state: runtimeState, revision, evaluatedRevision, computeId: progress, error: failure };
    },
    get closed() { return closed; },
    register(type: ObjectType, name: string, path?: string) {
      if (type !== 'Compute') return editProject(next => addObject(next, type, name));
      if (path) {
        if (!isComputeSource(path) || opened.readSource(path) === undefined) throw new Error('Choose an existing TypeScript or JavaScript source.');
        return editProject(next => addObject(next, type, name, path));
      }
      const stem = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'compute';
      let file = 'src/' + stem + '.ts';
      for (let i = 2; diskFiles.has(file) || drafts.get(file); i++) file = 'src/' + stem + '-' + i + '.ts';
      return editProject(next => {
        const object = addObject(next, type, name, file);
        validateProject(next);
        const entry = drafts.fromSnapshot(file, undefined, '');
        drafts.edit(entry, computeStarter);
        return object;
      });
    },
    async action(id: string, key: string, selection: readonly unknown[]) {
      const expected = revision;
      if (expected !== evaluatedRevision) throw new Error('Wait for the current draft to evaluate.');
      const result = await runtime.action(id, key, selection);
      if (expected !== revision) throw new Error('The authored project changed during the action.');
      project = result.project;
      drafts.edit(manifest(), sourceJSON(project));
      return result.feedback;
    },
    close() {
      closed = true;
      clearTimeout(timer);
      runtime.close();
    },
  };
  try { await refresh(); }
  catch (error) { runtime.close(); throw error; }
  return opened;
}
