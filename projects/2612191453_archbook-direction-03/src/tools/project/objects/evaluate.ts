import { reconcileProject } from './relationships.ts';
import { emptyDataset, validateDataset } from './dataset.ts';
import { emptyCanvas, validateCanvas } from './canvas.ts';
import { hasStack, isRecord, sourcePath, type Project, type ProjectObject } from './project.ts';
import { snapshot, type Snapshot, type SnapshotData } from './snapshots.ts';

type Source = string | Uint8Array;
type Files = ReadonlyMap<string, Source>;
type Loader = (path: string) => unknown;
type Definitions = { modules: ReadonlyMap<string, unknown>; errors: ReadonlyMap<string, Error> };
type State = 'current' | 'disabled' | 'error' | 'incomplete' | 'unattached' | 'blocked' | 'paused' | 'stale';
export type StageRole = 'read' | 'write' | 'unresolved';
type Snapshots = ReadonlyMap<string, Snapshot>;
type GeometryCheck = (value: unknown) => boolean;

interface AcceptedStage {
  key: string;
  preceding: Snapshots;
  inputs: ReadonlyMap<string, SnapshotData>;
  outputs: Snapshots;
  files: ReadonlyMap<string, Source | undefined>;
}

interface StageResult {
  values: ReadonlyMap<string, SnapshotData>;
  snapshots: Snapshots;
  stale: ReadonlySet<string>;
  state: State;
  message: string;
  good?: AcceptedStage;
  inputs: ReadonlyMap<string, SnapshotData>;
  durationMs: number;
  roles: ReadonlyMap<string, StageRole>;
}

interface EvaluationOptions {
  load?: Loader;
  dependencies?: (source: string) => Iterable<string>;
  cad?: unknown;
  files: Files;
  prior?: ReadonlyMap<string, StageResult>;
  force?: ReadonlySet<string>;
  definitions?: Definitions;
  isNativeGeometry?: GeometryCheck;
  report?: (progress: { computeId: string; state: 'running' }) => void;
}

const emptyModel = snapshot('Model', emptyDataset);
const emptySheet = snapshot('Canvas', emptyCanvas);
const emptyState = (object: ProjectObject) => object.type === 'Model' ? emptyModel : emptySheet;

export async function loadComputes(project: Project, load: Loader): Promise<Definitions> {
  const bySource = new Map<string, Promise<unknown>>();
  const modules = new Map<string, unknown>();
  const errors = new Map<string, Error>();
  for (const object of project.objects.filter(object => object.type === 'Compute')) {
    if (!bySource.has(object.source)) bySource.set(object.source, Promise.resolve().then(() => load(object.source)));
    try { modules.set(object.id, await bySource.get(object.source)); }
    catch (error) { errors.set(object.id, error instanceof Error ? error : new Error(String(error))); }
  }
  return { modules, errors };
}

function equalMap<K, V>(left: ReadonlyMap<K, V>, right: ReadonlyMap<K, V>) {
  return left.size === right.size && [...left].every(([key, value]) => right.has(key) && right.get(key) === value);
}

function freezeData<T>(value: T, isNativeGeometry: GeometryCheck, seen = new WeakSet<object>()): T {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  if (isNativeGeometry(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freezeData(child, isNativeGeometry, seen);
  return Object.freeze(value);
}

function passThrough(values: Snapshots, participants: ReadonlyMap<string, { role: StageRole }>, good?: AcceptedStage) {
  const result = new Map(values);
  for (const [id, data] of good?.outputs ?? []) {
    if (participants.get(id)?.role === 'write') result.set(id, data);
  }
  return result;
}

export function equalFile(left: unknown, right: unknown) {
  return left === right || (left instanceof Uint8Array && right instanceof Uint8Array &&
    left.length === right.length && left.every((byte, index) => byte === right[index]));
}

export async function evaluateStages(project: Project, { load, dependencies, cad, files, prior = new Map(), force = new Set(),
  definitions, isNativeGeometry = () => false, report = () => {} }: EvaluationOptions) {
  const { modules, errors } = definitions ?? await loadComputes(project, load ?? (() => {
    throw new Error('Compute source loader is unavailable.');
  }));
  const relationships = reconcileProject(project, modules, files, errors, prior);
  const { ordered } = relationships;
  const stages = new Map<string, StageResult>();
  const snapshots = new Map(project.objects.filter(object => hasStack(object.type)).map(object => [object.id, emptyState(object)]));
  const staleObjects = new Set<string>();
  const context = Object.freeze({ units: project.units, upAxis: project.upAxis });
  for (const stage of ordered) {
    const { object, participants, config, module } = stage;
    const { id, source } = object;
    const key = JSON.stringify([source, context, config, [...participants].map(([id, part]) => [id, part.role])]);
    const preceding = new Map([...participants].map(([target, part]) =>
      [target, (part.previous ? stages.get(part.previous)?.snapshots.get(target) : undefined) ?? emptyState(part.object)]));
    const inputs = new Map([...preceding].map(([target, snapshot]) => [target, snapshot.data]));
    const staleInput = new Set([...participants].filter(([target, part]) =>
      part.previous && stages.get(part.previous)?.stale.has(target)).map(([id]) => id));
    const old = prior.get(id)?.good;
    let good = old;
    let state: State = 'current';
    let message = '';
    let durationMs = 0;
    let stale = staleInput;
    if (object.enabled === false) {
      state = 'disabled';
      good = undefined;
    } else if (stage.issue || stage.errors?.length) {
      state = 'error';
      message = stage.issue ?? stage.errors.join(' ');
    } else if (stage.unset?.length) {
      state = 'incomplete';
      message = stage.unset.join(' ');
    } else if (!participants.size) {
      state = 'unattached';
      good = undefined;
    } else {
      const current = !['error', 'incomplete', 'blocked'].includes(prior.get(id)?.state ?? '') && old?.key === key && equalMap(old.preceding, preceding) &&
        [...old.files].every(([path, value]) => equalFile(files.get(path), value));
      if (staleInput.size) {
        state = 'blocked';
        message = 'A preceding stage is stale.';
      } else if (object.paused && !force.has(id)) {
        state = current ? 'paused' : 'stale';
        message = current ? '' : 'Paused with changed inputs.';
      } else if (!current || force.has(id)) {
        const started = performance.now();
        report({ computeId: id, state: 'running' });
        try {
          const used = new Map([[source, files.get(source)]]);
          for (const path of dependencies?.(source) ?? []) used.set(path, files.get(path));
          const get = (path: string) => {
            sourcePath(path);
            const value = files.get(path);
            used.set(path, value);
            return typeof value === 'string' ? value : value?.slice();
          };
          if (!module) throw new Error('Missing Compute module.');
          const data = await module.run({
            input: Object.freeze(Object.fromEntries(inputs)),
            config: structuredClone(config), cad, project: context,
            targets: Object.freeze([...participants].filter(([, p]) => p.role === 'write').map(([target]) => target)),
            files: Object.freeze({ get, has: (path: string) => get(path) !== undefined }),
          });
          if (data != null && !isRecord(data)) {
            throw new Error('Compute must return object contents keyed by target ID.');
          }
          const outputs = new Map<string, Snapshot>();
          for (const [target, result] of Object.entries(data ?? {})) {
            const participant = participants.get(target);
            if (participant?.role !== 'write') throw new Error('Write role required for ' + target);
            if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid contents for ' + target);
            const type = participant.object.type;
            if (type === 'Model') {
              validateDataset(result, isNativeGeometry);
              outputs.set(target, snapshot(type, freezeData(result, isNativeGeometry)));
            } else {
              validateCanvas(result);
              outputs.set(target, snapshot(type, freezeData(result, isNativeGeometry), preceding, preceding.get(target)));
            }
          }
          good = { key, preceding, inputs, outputs, files: used };
          if (object.paused) state = 'paused';
        } catch (error) {
          state = 'error';
          message = error instanceof Error ? error.message : String(error);
        } finally {
          durationMs = performance.now() - started;
        }
      }
    }
    const stageSnapshots = passThrough(preceding, participants, good);
    if (['error', 'stale', 'blocked', 'incomplete'].includes(state)) {
      stale = new Set([...staleInput, ...[...participants].filter(([, p]) => p.role !== 'read').map(([target]) => target)]);
    }
    const values = new Map<string, SnapshotData>();
    for (const [target, record] of stageSnapshots) {
      snapshots.set(target, record);
      values.set(target, record.data);
      if (stale.has(target)) staleObjects.add(target);
      else staleObjects.delete(target);
    }
    stages.set(id, { values, snapshots: stageSnapshots, stale, state, message, good, inputs, durationMs,
      roles: new Map([...participants].map(([key, part]) => [key, part.role])) });
  }
  return { snapshots, staleObjects, stages, relationships };
}
