import { reconcileProject } from './relationships.js';
import { validateDataset } from './dataset.js';
import { validateView } from './view.js';
import { validateCanvas } from './canvas.js';
import { snapshot } from './representation.js';

const EMPTY_MODEL = Object.freeze({ schema: Object.freeze({}), elements: Object.freeze([]) });
const EMPTY = Object.freeze({});
const emptyModel = snapshot('Model', EMPTY_MODEL);
const emptyRepresentation = snapshot('View', EMPTY);
const emptyState = object => object.type === 'Model' ? emptyModel : emptyRepresentation;

export async function loadComputes(project, load) {
  const bySource = new Map();
  const modules = new Map();
  const errors = new Map();
  for (const object of project.objects.filter(object => object.type === 'Compute')) {
    if (!bySource.has(object.source)) bySource.set(object.source, Promise.resolve().then(() => load(object.source)));
    try { modules.set(object.id, await bySource.get(object.source)); }
    catch (error) { errors.set(object.id, error instanceof Error ? error : new Error(String(error))); }
  }
  return { modules, errors };
}

function equalMap(left, right) {
  return left.size === right.size && [...left].every(([key, value]) => right.has(key) && right.get(key) === value);
}

function freezeData(value, seen = new WeakSet()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return value;
  seen.add(value);
  for (const child of Object.values(value)) freezeData(child, seen);
  return Object.freeze(value);
}

function passThrough(values, participants, good) {
  const result = new Map(values);
  for (const [id, data] of good?.outputs ?? []) {
    if (participants.get(id)?.role === 'write') result.set(id, data);
  }
  return result;
}

export async function evaluateStages(project, { load, dependencies, cad, files, prior = new Map(), force = new Set(), definitions }) {
  const { modules, errors } = definitions ?? await loadComputes(project, load);
  const relationships = reconcileProject(project, modules, files, errors, prior);
  const { ordered } = relationships;
  const stages = new Map();
  const snapshots = new Map(project.objects.filter(object => object.stack).map(object => [object.id, emptyState(object)]));
  const staleObjects = new Set();
  for (const stage of ordered) {
    const { object, participants, config, module } = stage;
    const { id, source } = object;
    const key = JSON.stringify([source, config, [...participants].map(([id, part]) => [id, part.role])]);
    const preceding = new Map([...participants].map(([target, part]) =>
      [target, stages.get(part.previous)?.snapshots.get(target) ?? emptyState(part.object)]));
    const inputs = new Map([...preceding].map(([target, snapshot]) => [target, snapshot.data]));
    const staleInput = new Set([...participants].filter(([target, part]) =>
      stages.get(part.previous)?.stale.has(target)).map(([id]) => id));
    const old = prior.get(id)?.good;
    let good = old;
    let state = 'current';
    let message = '';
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
      const current = !['error', 'incomplete', 'blocked'].includes(prior.get(id)?.state) && old?.key === key && equalMap(old.preceding, preceding) &&
        [...old.files].every(([path, value]) => files.get(path) === value);
      if (staleInput.size) {
        state = 'blocked';
        message = 'A preceding stage is stale.';
      } else if (object.paused && !force.has(id)) {
        state = current ? 'paused' : 'stale';
        message = current ? '' : 'Paused with changed inputs.';
      } else if (!current || force.has(id)) {
        try {
          const used = new Map([[source, files.get(source)]]);
          for (const path of dependencies?.(source) ?? []) used.set(path, files.get(path));
          const get = path => {
            const value = files.get(path);
            used.set(path, value);
            return typeof value === 'string' ? value : value?.slice();
          };
          const data = await module.run({
            input: Object.freeze(Object.fromEntries(inputs)),
            config: structuredClone(config), cad,
            targets: Object.freeze([...participants].filter(([, p]) => p.role === 'write').map(([target]) => target)),
            files: Object.freeze({ get, has: path => get(path) !== undefined }),
          });
          if (data != null && (typeof data !== 'object' || Array.isArray(data))) {
            throw new Error('Compute must return object contents keyed by target ID.');
          }
          const outputs = new Map();
          for (const [target, result] of Object.entries(data ?? {})) {
            if (participants.get(target)?.role !== 'write') throw new Error('Write role required for ' + target);
            if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error('Invalid contents for ' + target);
            const type = participants.get(target).object.type;
            if (type === 'Model') validateDataset(result);
            if (type === 'View') validateView(result);
            if (type === 'Canvas') validateCanvas(result);
            outputs.set(target, snapshot(type, freezeData(result), preceding, preceding.get(target)));
          }
          good = { key, preceding, inputs, outputs, files: used };
          if (object.paused) state = 'paused';
        } catch (error) {
          state = 'error';
          message = error.message ?? String(error);
        }
      }
    }
    const stageSnapshots = passThrough(preceding, participants, good);
    if (['error', 'stale', 'blocked', 'incomplete'].includes(state)) {
      stale = new Set([...staleInput, ...[...participants].filter(([, p]) => p.role !== 'read').map(([target]) => target)]);
    }
    const values = new Map();
    for (const [target, record] of stageSnapshots) {
      snapshots.set(target, record);
      values.set(target, record.data);
      if (stale.has(target)) staleObjects.add(target);
      else staleObjects.delete(target);
    }
    stages.set(id, { values, snapshots: stageSnapshots, stale, state, message, good,
      roles: new Map([...participants].map(([key, part]) => [key, part.role])) });
  }
  const contents = new Map([...snapshots].map(([id, record]) => [id, record.data]));
  return { contents, snapshots, staleObjects, stages, ordered, relationships };
}

export async function evaluate(project, load, cad, files) {
  return (await evaluateStages(project, { load, cad, files })).contents;
}
