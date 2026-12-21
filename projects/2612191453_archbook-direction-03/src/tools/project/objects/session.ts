import { isId, isRecord, requireProject, type Project } from './project.ts';
import { validateCanvas } from './canvas.ts';
import { validateDataset, type Dataset } from './dataset.ts';
import { isDisplayPart } from '../../model/display-geometry.ts';
import type { attachWorker } from '../../model/worker-client.ts';

import type { StageRole } from './evaluate.ts';

type Worker = ReturnType<typeof attachWorker>;
type Files = ReadonlyMap<string, string | Uint8Array>;
type Stage = { state: string; message?: string; roles: Map<string, StageRole> };
export interface Snapshot {
  revision: number;
  data: Record<string, unknown> & { elements?: Dataset['elements'] };
  issues: { message: string }[];
  references: Map<string, Snapshot>;
}

interface Evaluation {
  revision: number;
  snapshots: Map<string, Snapshot>;
  stages: Map<string, Stage>;
  controls: Map<string, unknown[]>;
  staleObjects: Set<string>;
  stacks: Map<string, string[]>;
}

export type RuntimeNotice =
  | { state: 'evaluating'; latest?: Evaluation; progress?: { computeId: string } }
  | { state: 'ready'; latest: Evaluation }
  | { state: 'error'; latest?: Evaluation; error: Error };

function isList<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

function readMap<T>(value: unknown, read: (item: unknown, id: string) => T): Map<string, T> {
  if (!(value instanceof Map)) throw new Error('Expected an Object worker result map.');
  const result = new Map<string, T>();
  for (const [id, item] of value) {
    if (!isId(id)) throw new Error('Invalid Object worker result key.');
    result.set(id, read(item, id));
  }
  return result;
}

function hasMessage(value: unknown): value is { message: string } {
  return isRecord(value) && typeof value.message === 'string';
}

function readDisplayData(value: unknown): Snapshot['data'] {
  if (!isRecord(value)) throw new Error('Invalid Object worker snapshot.');
  if (Object.hasOwn(value, 'elements')) {
    validateDataset(value, isDisplayPart);
    return value;
  }
  validateCanvas(value);
  return value;
}

function readSnapshot(value: unknown, cache = new WeakMap<object, Snapshot>()): Snapshot {
  if (!isRecord(value) || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 1 ||
      !isList(value.issues, hasMessage)) throw new Error('Invalid Object worker snapshot.');
  const cached = cache.get(value);
  if (cached) return cached;
  const snapshot: Snapshot = {
    revision: value.revision,
    data: readDisplayData(value.data),
    issues: value.issues,
    references: new Map(),
  };
  cache.set(value, snapshot);
  snapshot.references = readMap(value.references, reference => readSnapshot(reference, cache));
  return snapshot;
}

function readEvaluation(value: unknown, revision: number, latest?: Evaluation): Evaluation {
  if (!isRecord(value) || value.revision !== revision || !(value.staleObjects instanceof Set)) {
    throw new Error('Invalid Object worker evaluation.');
  }
  const staleObjects = new Set<string>();
  for (const id of value.staleObjects) {
    if (!isId(id)) throw new Error('Invalid stale Object ID.');
    staleObjects.add(id);
  }
  const cache = new WeakMap<object, Snapshot>();
  return {
    revision,
    staleObjects,
    snapshots: readMap(value.snapshots, (item, id) => {
      if (!isRecord(item) || item.reuse !== true) return readSnapshot(item, cache);
      const previous = latest?.snapshots.get(id);
      if (!previous || !isList(item.issues, hasMessage)) throw new Error('Invalid reused Object worker snapshot.');
      return { ...previous, issues: item.issues };
    }),
    stages: readMap(value.stages, item => {
      if (!isRecord(item) || typeof item.state !== 'string' ||
          (item.message !== undefined && typeof item.message !== 'string')) throw new Error('Invalid Object stage.');
      return { ...item, state: item.state, message: item.message, roles: readMap(item.roles, role => {
        if (role !== 'read' && role !== 'write' && role !== 'unresolved') throw new Error('Invalid Object stage role.');
        return role;
      }) };
    }),
    controls: readMap(value.controls, item => {
      if (!Array.isArray(item)) throw new Error('Invalid Compute controls.');
      return item;
    }),
    stacks: readMap(value.stacks, item => {
      if (!isList(item, isId)) throw new Error('Invalid Object stack.');
      return item;
    }),
  };
}

export function createObjectSession(worker: Worker, notify: (notice: RuntimeNotice) => void = () => {}) {
  let authored: { project: Project; files: Files } | undefined;
  let latest: Evaluation | undefined;
  let loadedFiles: Files = new Map();
  let projectId: string | undefined;
  let revision = 0;
  let closed = false;
  let pending: Promise<unknown> = Promise.resolve();
  let sourceIssue: Error | undefined;

  function queue<T>(operation: () => Promise<T>) {
    const task = pending.then(operation);
    pending = task.catch(() => {});
    return task;
  }

  function evaluate(force: readonly string[] = []) {
    if (closed) return Promise.reject(new Error('The Object session is closed.'));
    if (!authored || sourceIssue) return Promise.reject(sourceIssue ?? new Error('Open an Object project first.'));
    const id = ++revision;
    const request = { ...authored, revision: id, force };
    return queue(async () => {
      if (id !== revision || closed) return;
      notify({ state: 'evaluating', latest });
      try {
        const changed = new Map([...request.files].filter(([path, data]) => loadedFiles.get(path) !== data));
        const removed = [...loadedFiles.keys()].filter(path => !request.files.has(path));
        loadedFiles = request.files;
        const output = await worker.run('object-evaluate', { ...request, files: undefined, changed, removed }, progress => {
          if (id === revision && !closed && isRecord(progress) && isId(progress.computeId)) {
            notify({ state: 'evaluating', latest, progress: { computeId: progress.computeId } });
          }
        });
        if (closed) return;
        const accept = id === revision;
        const evaluation = accept ? readEvaluation(output, id, latest) : undefined;
        await worker.run('object-publish', { revision: id, accept });
        if (!evaluation || closed) return;
        latest = evaluation;
        if (id === revision) notify({ state: 'ready', latest });
        return latest;
      } catch (error) {
        if (id !== revision || closed) return;
        const failure = error instanceof Error ? error : new Error(String(error));
        notify({ state: 'error', latest, error: failure });
        throw failure;
      }
    });
  }

  function update(value: unknown, files: Files, force?: readonly string[]) {
    if (closed) return Promise.reject(new Error('The Object session is closed.'));
    try {
      const project = requireProject(value);
      if (projectId && project.id !== projectId) throw new Error('Open changed project identity in a new session.');
      projectId = project.id;
      authored = { project: structuredClone(project), files: new Map(files) };
      sourceIssue = undefined;
    } catch (error) {
      return invalid(error);
    }
    return evaluate(force);
  }

  function invalid(value: unknown) {
    const error = value instanceof Error ? value : new Error(String(value));
    revision++;
    sourceIssue = error;
    if (!closed) notify({ state: 'error', latest, error });
    return Promise.reject(error);
  }

  function withResult(command: string, payload: Record<string, unknown>, requireCurrent = false) {
    const expected = latest?.revision;
    return queue(async () => {
      if (closed || !expected || expected !== latest?.revision || (requireCurrent && expected !== revision)) {
        throw new Error('The project evaluation has changed.');
      }
      const output = await worker.run(command, { ...payload, revision: expected });
      if (closed || (requireCurrent && expected !== revision)) throw new Error('The project evaluation has changed.');
      return output;
    });
  }

  return {
    update, invalid, evaluate,
    get latest() { return latest; },
    async preview(objectId: string, computeId?: string) {
      const value = await withResult('object-preview', { objectId, computeId });
      if (!isRecord(value) || typeof value.stale !== 'boolean') throw new Error('Invalid Object preview.');
      return { ...readSnapshot(value), stale: value.stale };
    },
    step: (objectId: string, elementIds?: readonly string[], computeId?: string) => withResult('object-step', { objectId, elementIds, computeId }),
    rhino: (objectId: string, elementIds?: readonly string[], computeId?: string) => withResult('object-rhino', { objectId, elementIds, computeId }),
    async edit(operation: string, ...args: unknown[]) {
      return requireProject(await withResult('object-edit', { operation, arguments: args }, true));
    },
    async feedback(computeId: string, key: string) {
      const value = await withResult('object-feedback', { computeId, key }, true);
      if (typeof value !== 'string') throw new Error('Invalid Compute feedback.');
      return value;
    },
    async action(computeId: string, key: string, selection: readonly unknown[] = []) {
      const value = await withResult('object-action', { computeId, key, selection }, true);
      if (!isRecord(value) || typeof value.feedback !== 'string') throw new Error('Invalid Compute action result.');
      return { project: requireProject(value.project), feedback: value.feedback };
    },
    close() {
      if (closed) return;
      closed = true;
      latest = undefined;
      authored = undefined;
      worker.close();
    },
  };
}
