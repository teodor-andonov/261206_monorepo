import { compatibleComponentInput, componentOwner, componentPlan, definitionPaths, validateDefinition } from './components.js';
import { joinPath, parentPath } from './files.js';
import { queryCollection } from '../../core/collection-query.js';
import { prepareComponentCanvases } from './component-canvases.js';

const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
const sameSource = (a, b) => a.error === b.error &&
  (a.value === b.value || (a.value instanceof Uint8Array && b.value instanceof Uint8Array && sameBytes(a.value, b.value)));

function samePlanSource(before, after, path) {
  if (sameSource(before, after)) return true;
  if (before.error || after.error || !/^components\/[^/]+\.json$/.test(path)) return false;
  try {
    const { name: oldName, ...oldConfig } = JSON.parse(before.value.replace(/^\uFEFF/, ''));
    const { name: newName, ...newConfig } = JSON.parse(after.value.replace(/^\uFEFF/, ''));
    return typeof oldName === 'string' && typeof newName === 'string' && oldName.trim() && newName.trim() &&
      JSON.stringify(oldConfig) === JSON.stringify(newConfig);
  } catch { return false; }
}

function sourceReader(files) {
  const reads = new Map();
  return path => {
    if (!reads.has(path)) {
      const read = /\.3dm$/i.test(path) ? files.readBytes(path) : files.readText(path);
      reads.set(path, read.then(value => ({ value }), error => ({ error: path + ' — ' + error.message })));
    }
    return reads.get(path);
  };
}

function track(read, sources) {
  return async path => {
    const source = await read(path);
    sources.set(path, source);
    if (source.error) throw new Error(source.error);
    return source.value;
  };
}

const sourcesChanged = (before, after, matches = sameSource) => before.size !== after.size ||
  [...after].some(([path, stamp]) => !before.has(path) || !matches(before.get(path), stamp, path));

export function createComponentRuntime(compile, execute) {
  let project, records = [], library = [];
  let entries = new Map();
  const inputs = entry => Object.values(entry.plan.inputs);
  const dirty = entry => {
    entry.status = entry.result ? 'stale' : 'pending';
    entry.error = undefined;
  };

  function downstream(ids) {
    const visited = new Set(ids);
    const queue = [...visited];
    for (const id of queue) {
      for (const [target, entry] of entries) {
        if (!visited.has(target) && inputs(entry).includes(id)) {
          queue.push(target);
          visited.add(target);
        }
      }
    }
    return queue.slice(ids.length);
  }

  function publishPreview() {
    const next = [...entries.values()].flatMap(entry => entry.result?.preview ?? []);
    if (next.length !== records.length || next.some((record, index) => record !== records[index])) records = next;
  }

  async function refresh(next) {
    const changed = new Set(entries.keys());
    const settingsChanged = project && ['units', 'upAxis'].some(key => next.project[key] !== project.project[key]);
    const read = sourceReader(next.files);
    const paths = new Set(next.tree?.filter(({ kind }) => kind === 'file').map(({ path }) => path));
    library = await Promise.all(definitionPaths(next.tree ?? []).map(async path => {
      try {
        const source = await read(path);
        if (source.error) throw new Error(source.error);
        const definition = validateDefinition(JSON.parse(source.value.replace(/^\uFEFF/, '')));
        const entry = joinPath(parentPath(path), definition.entry);
        return { path, definition, sourcePath: entry, hasSource: paths.has(entry) };
      } catch (error) {
        return { path, error: error.message };
      }
    }));
    const updated = await Promise.all(next.components.map(async resource => {
      const planSources = new Map(), buildSources = new Map();
      const plan = await componentPlan(resource, track(read, planSources));
      if (plan.definition?.planned) {
        const entry = await read(plan.entry);
        planSources.set(plan.entry, entry);
        plan.planned = !paths.has(plan.entry) && Boolean(entry.error);
      }
      const previous = entries.get(plan.id);
      if (!previous) {
        changed.add(plan.id);
        return [plan.id, { plan, planSources, buildSources, status: 'pending' }];
      }
      changed.delete(plan.id);
      for (const path of previous.buildSources.keys()) {
        buildSources.set(path, await read(path));
      }
      if (sourcesChanged(previous.planSources, planSources, samePlanSource) ||
          sourcesChanged(previous.buildSources, buildSources) || settingsChanged) {
        changed.add(plan.id);
      }
      return [plan.id, { ...previous, plan, planSources, buildSources }];
    }));
    project = next;
    entries = new Map(updated);
    for (const id of [...changed, ...downstream([...changed])]) {
      const entry = entries.get(id);
      if (entry) dirty(entry);
    }
    for (const [id, entry] of entries) {
      if (entry.plan.blocked) entry.status = 'blocked';
      if (!entry.plan.planned) continue;
      entry.status = 'planned';
      entry.error = 'Implementation is missing: ' + entry.plan.entry;
      for (const dependentId of downstream([id])) {
        const dependent = entries.get(dependentId);
        if (dependent.plan.planned) continue;
        dependent.status = 'blocked';
        dependent.error = 'Waiting for implementation of ' + id + '.';
      }
    }
    publishPreview();
    return [...changed].filter(id => entries.has(id));
  }

  function describe(entry) {
    const { id, name, path, definitionPath, entry: sourcePath, inputs, parameters, definition, inputQueries } = entry.plan;
    return { id, name, path, definitionPath, sourcePath, inputs, parameters, definition, inputQueries,
      status: entry.status, error: entry.error ?? entry.plan.error, count: entry.result?.collection.objects.length };
  }

  async function evaluate(id, { force = false, affected = false, onStatus = () => {} } = {}) {
    if (id != null && !affected && !entries.has(id)) throw new Error('Missing component ' + id + '.');
    const visited = new Map(), evaluated = [];
    const read = sourceReader(project.files);

    async function visit(id, stack) {
      if (stack.includes(id)) throw new Error('Dependency cycle: ' + [...stack, id].join(' → '));
      if (!entries.has(id)) throw new Error('Missing component ' + id + '.');
      if (!visited.has(id)) visited.set(id, run(entries.get(id), [...stack, id]));
      return visited.get(id);
    }

    async function run(entry, stack) {
      if (!force && entry.status === 'ready') return entry.result.collection;
      if (entry.plan.planned) throw new Error(entry.error);
      const { plan } = entry;
      dirty(entry);
      let superseded = false;
      try {
        if (plan.error) {
          if (plan.blocked) entry.status = 'blocked';
          throw new Error(plan.error);
        }
        const connections = [];
        for (const [role, upstream] of Object.entries(plan.inputs)) {
          try {
            if (!compatibleComponentInput(plan.definition, role, entries.get(upstream)?.plan.definition)) {
              throw new Error('Incompatible collection type for this input.');
            }
            const query = Object.hasOwn(plan.inputQueries, role) ? plan.inputQueries[role] : undefined;
            connections.push([role, queryCollection(await visit(upstream, stack), query)]);
          }
          catch (error) {
            entry.status = 'blocked';
            throw new Error(role + ' → ' + upstream + ': ' + error.message);
          }
        }
        const sources = new Map();
        const saved = track(read, sources);
        try {
          entry.status = 'running';
          onStatus();
          const code = await compile({ readText: saved }, plan.entry);
          const references = Object.fromEntries(await Promise.all(Object.entries(plan.references)
            .map(async ([name, path]) => [name, await saved(path)])));
          const { units, upAxis } = project.project;
          const received = Object.fromEntries(connections);
          const output = await execute({ code, inputs: received,
            parameters: plan.parameters, authoredProperties: plan.authoredProperties, references, units, upAxis });
          const dependencyIds = new Set(inputs(entry));
          for (const id of dependencyIds) {
            for (const upstream of inputs(entries.get(id))) dependencyIds.add(upstream);
          }
          const verifiedPlans = [...dependencyIds].flatMap(id => [...entries.get(id).planSources]);
          const verifiedSources = [...dependencyIds].flatMap(id => {
            const dependency = entries.get(id);
            return [...dependency.buildSources];
          });
          const verify = sourceReader(project.files);
          for (const [stamps, compare] of [
            [[...verifiedPlans, ...entry.planSources], samePlanSource],
            [[...verifiedSources, ...sources], sameSource],
          ]) {
            for (const [path, stamp] of stamps) {
              if (compare(stamp, await verify(path), path)) continue;
              superseded = true;
              throw new Error('Source changed during evaluation: ' + path);
            }
          }
          const canvases = prepareComponentCanvases(output.objects, received, plan.definition.exposedProperties);
          const collection = queryCollection({ ...output, componentId: plan.id }, plan.outputQuery);
          const preview = collection.objects.map(object => ({ ...object, modelId: componentOwner(plan.id), parts: object.parts ?? [] }));
          entry.result = { collection, preview, canvases };
        } finally {
          entry.buildSources = sources;
        }
        entry.status = 'ready';
        entry.error = undefined;
        evaluated.push(plan.id);
        return entry.result.collection;
      } catch (error) {
        if (superseded) dirty(entry);
        else if (entry.status !== 'blocked') entry.status = 'error';
        entry.error = error.message;
        throw error;
      } finally {
        for (const id of downstream([plan.id])) {
          const dependent = entries.get(id);
          if (dependent.status === 'ready') dirty(dependent);
        }
      }
    }

    const roots = affected ? id.filter(id => entries.has(id)) : [];
    const targets = affected ? [...new Set([...roots, ...downstream(roots)])] : id == null ? [...entries.keys()] : [id];
    for (const target of targets) await visit(target, []).catch(() => {});
    publishPreview();
    return { evaluated, targets };
  }

  function inspect(id) {
    const entry = entries.get(id);
    if (!entry) throw new Error('Missing component ' + id + '.');
    return { ...describe(entry), collection: entry.result?.collection };
  }

  return { refresh, evaluate, inspect, list: () => [...entries.values()].map(describe),
    canvas: (id, canvasId) => {
      const entry = entries.get(id);
      const result = entry?.result;
      const drawing = result?.canvases.get(canvasId);
      if (drawing && result.collection.objects.some(object => object.id === canvasId)) {
        return { ...drawing, status: entry.status, sourcePath: entry.plan.path };
      }
    },
    configurationSource: id => {
      const entry = entries.get(id);
      return entry?.planSources.get(entry.plan.path)?.value;
    },
    library: () => library, records: () => records };
}
