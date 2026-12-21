import { datasetReferenceDiagnostics, geometryOf, propertyType, referenceResolver, type ModelReference } from './dataset.ts';
import { equalFile, evaluateStages, loadComputes } from './evaluate.ts';
import { createNativeGeometry } from './native-geometry.ts';
import { isRecord, sourcePath, validateProject, type Project } from './project.ts';
import { exportRhino } from '../../model/rhino-export.ts';
import { applyStacks, bindObject, editConfig, removeParticipation, reorderParticipation } from './relationships.ts';
import { readObjectRequest } from './worker-request.ts';
import type { ProjectReader } from '../files.ts';
import type { Snapshot, SnapshotData } from './snapshots.ts';

type WorkerRequest = ReturnType<typeof readObjectRequest>;
type Evaluation = Awaited<ReturnType<typeof evaluateStages>>;
type Files = ReadonlyMap<string, string | Uint8Array>;
type Accepted = {
  revision: number;
  project: Project;
  files: Files;
  definitions: Awaited<ReturnType<typeof loadComputes>>;
  result: Evaluation;
  displayRevisions: ReadonlyMap<string, number>;
};
type DisplayIssue = { message: string; elementId?: string; path?: string[]; reference?: ModelReference };
type Display = { revision: number; data: SnapshotData; issues: DisplayIssue[]; references: Map<string, Display> };
type Compile = (files: ProjectReader, entry: string, resolve: (path: string) => string) => string | Promise<string>;
type Report = (progress: unknown) => void;
const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);

function handler(group: unknown, key: string) {
  if (!isRecord(group) || !Object.hasOwn(group, key)) return;
  const candidate = group[key];
  if (typeof candidate !== 'function') return;
  return (context: unknown): unknown => candidate.call(group, context);
}

export function createObjectWorker(compile: Compile, importSource: (code: string) => unknown) {
  const native = createNativeGeometry();
  let active: Accepted | undefined;
  let candidate: Accepted | undefined;
  let fileSnapshot: Files = new Map();
  type Compiled = { module: unknown; used: ReadonlyMap<string, string | Uint8Array | undefined> };
  let compiled = new Map<string, Compiled>();
  const displayCache = new WeakMap<Snapshot, Display>();
  let displayRevision = 0;

  function display(state: Snapshot): Display {
    const cached = displayCache.get(state);
    if (cached) return cached;
    const issues: DisplayIssue[] = [];
    const contents = state.data;
    const data = 'elements' in contents ? {
      schema: contents.schema,
      elements: contents.elements.map(({ id, values }) => ({
        id,
        values: Object.fromEntries(Object.entries(values).map(([key, value]) =>
          [key, propertyType(contents.schema[key]) === 'geometry' && Array.isArray(value) ? value.flatMap((body: unknown) => {
            try { return [native.display(body)]; }
            catch (error) { issues.push({ elementId: id, path: [key], message: errorMessage(error) }); return []; }
          }) : value])),
      })),
    } : state.data;
    const visible = {
      revision: ++displayRevision, data, issues,
      references: new Map([...state.references].map(([id, bound]) => [id, display(bound)])),
    };
    displayCache.set(state, visible);
    return visible;
  }

  async function prepare({ project, changed, removed, force, revision }: Extract<WorkerRequest, { action: 'object-evaluate' }>, report: Report) {
    const files = new Map(fileSnapshot);
    for (const path of removed) files.delete(path);
    for (const [path, data] of changed) files.set(path, data);
    fileSnapshot = files;
    const nextCompiled = new Map<string, Compiled>();
    const definitions = await loadComputes(project, async path => {
      const prior = compiled.get(path);
      if (prior && [...prior.used].every(([name, value]) => equalFile(files.get(name), value))) {
        nextCompiled.set(path, prior);
        return prior.module;
      }
      const used = new Map<string, string | Uint8Array | undefined>();
      const code = await compile({
        async readText(path) {
          sourcePath(path);
          const value = files.get(path);
          used.set(path, value);
          if (typeof value !== 'string') throw new Error('Missing Compute source: ' + path);
          return value;
        },
      }, path, sourcePath);
      const module = await importSource(code);
      nextCompiled.set(path, { module, used });
      return module;
    });
    compiled = nextCompiled;
    const dependencies = (source: string) => compiled.get(source)?.used.keys() ?? [];
    candidate = undefined;
    try {
      const result = await evaluateStages(project, {
        definitions, files, force: new Set(force), dependencies, prior: active?.result.stages, report,
        cad: native.api, isNativeGeometry: native.owns,
      });
      const contents = new Map([...result.snapshots].flatMap(([id, state]) =>
        'elements' in state.data ? [[id, state.data] as const] : []));
      const objects = validateProject(project);
      const resolve = referenceResolver(objects, contents);
      const snapshots = new Map<string, Display | { reuse: true; issues: DisplayIssue[] }>();
      const displayRevisions = new Map<string, number>();
      for (const [id, state] of result.snapshots) {
        const record = display(state);
        const issues = [...record.issues, ...('elements' in state.data ? datasetReferenceDiagnostics(state.data, resolve, files) : [])];
        displayRevisions.set(id, record.revision);
        snapshots.set(id, active?.displayRevisions.get(id) === record.revision ? { reuse: true, issues } : { ...record, issues });
      }
      const stages = new Map([...result.stages].map(([id, { state, message, roles, durationMs }]) => [
        id, { state, message, roles, durationMs },
      ]));
      const controls = new Map<string, unknown>();
      for (const stage of result.relationships.ordered) {
        if (!stage.issue) controls.set(stage.object.id, structuredClone(stage.module?.controls ?? []));
      }
      candidate = { revision, project, files, definitions, result, displayRevisions };
      return { revision, snapshots, stages, controls, staleObjects: result.staleObjects, stacks: result.relationships.stacks };
    } finally {
      native.prune(active?.result, candidate?.result);
    }
  }

  function requireActive(revision: number) {
    if (!active || active.revision !== revision) throw new Error('The project evaluation has changed.');
    return active;
  }

  function context(stage: { inputs: ReadonlyMap<string, SnapshotData>; state: string },
    spec: { config: Record<string, unknown> }, files: Files, selection: readonly ModelReference[] = []) {
    return {
      input: Object.freeze(Object.fromEntries(stage.inputs)), config: structuredClone(spec.config),
      selection, stage: stage.state, files: Object.freeze({ get: (path: string) => {
        const value = files.get(sourcePath(path));
        return typeof value === 'string' ? value : value?.slice();
      } }),
    };
  }

  async function action({ revision, computeId, key, selection }: Extract<WorkerRequest, { action: 'object-action' }>) {
    const { project, files, definitions, result } = requireActive(revision);
    const stage = result.stages.get(computeId);
    const spec = result.relationships.stages.get(computeId);
    const run = handler(spec?.module?.actions, key);
    if (!stage || !spec || !run || !['current', 'paused'].includes(stage.state)) {
      throw new Error('Load a current Compute with the requested action.');
    }
    const response = await run(context(stage, spec, files, selection));
    if (!isRecord(response) || response.kind !== 'action-result' || !isRecord(response.parameters)) {
      throw new Error('Expected authored parameters from Compute action.');
    }
    return {
      project: editConfig(project, definitions.modules, files, computeId, response.parameters),
      feedback: typeof response.feedback === 'string' ? response.feedback : '',
    };
  }

  return async ({ action: request, payload }: { action: string; payload: unknown }, report: Report = () => {}) => {
    const parsed = readObjectRequest(request, payload);
    const { action: command, revision } = parsed;
    if (command === 'object-evaluate') return prepare(parsed, report);
    if (command === 'object-publish') {
      if (candidate?.revision !== revision) throw new Error('Missing evaluated revision.');
      if (parsed.accept) active = candidate;
      candidate = undefined;
      native.prune(active?.result);
      return;
    }
    if (command === 'object-action') return action(parsed);
    const { result, project, files, definitions } = requireActive(revision);
    if (command === 'object-edit') {
      const current = structuredClone(project);
      applyStacks(current, result.relationships);
      const { edit } = parsed;
      const { modules } = definitions;
      let edited;
      switch (edit.operation) {
        case 'editConfig': edited = editConfig(current, modules, files, edit.id, edit.config); break;
        case 'bindObject': edited = bindObject(current, modules, files, edit.id, edit.objectId); break;
        case 'removeParticipation': edited = removeParticipation(current, modules, files, edit.id, edit.objectId); break;
        case 'reorderParticipation': edited = reorderParticipation(current, modules, files, edit.id, edit.index, edit.offset); break;
      }
      if (!edited) throw new Error('No available binding for that Object.');
      return edited;
    }
    if (command === 'object-feedback') {
      const spec = result.relationships.stages.get(parsed.computeId);
      const stage = result.stages.get(parsed.computeId);
      const run = handler(spec?.module?.feedback, parsed.key);
      if (!spec || spec.issue || !stage || !run) {
        throw new Error('Missing Compute feedback handler.');
      }
      const value = await run(context(stage, spec, files));
      return value == null ? '' : String(value);
    }
    const { computeId, objectId, elementIds } = parsed;
    const stage = computeId ? result.stages.get(computeId) : undefined;
    const state = computeId ? stage?.snapshots.get(objectId) : result.snapshots.get(objectId);
    if (!state) throw new Error('No computed state for ' + objectId);
    if (command === 'object-preview') return {
      ...display(state), stale: (stage?.stale ?? result.staleObjects).has(objectId),
    };
    const data = state.data;
    if (command === 'object-step' && 'elements' in data) {
      const selected = elementIds === undefined ? null : new Set(elementIds);
      const shapes = [];
      const objects = [];
      for (const element of data.elements) {
        if (selected && !selected.has(element.id)) continue;
        const values = Object.fromEntries(Object.entries(element.values).filter(([key]) =>
          propertyType(data.schema[key]) !== 'geometry'));
        let body = 0;
        for (const shape of geometryOf(data, element)) {
          shapes.push(shape);
          objects.push({ key: 'archbook-' + shapes.length, elementId: element.id, body: ++body, values });
        }
      }
      return { data: await native.step(shapes, objects.map(({ key }) => key), project), objects };
    }
    if (command === 'object-rhino' && 'elements' in data) {
      const model = data;
      const selected = elementIds === undefined ? null : new Set(elementIds);
      async function* entries() {
        for (const element of model.elements) {
          if (selected && !selected.has(element.id)) continue;
          const values = Object.fromEntries(Object.entries(element.values).filter(([key]) =>
            propertyType(model.schema[key]) !== 'geometry'));
          const record = { ...values, id: element.id, objectId, geometryFidelity: 'native' };
          for (const shape of geometryOf(model, element)) {
            try { yield { record, step: await native.step([shape]) }; }
            catch (error) { yield { record, failure: errorMessage(error) }; }
          }
        }
      }
      return exportRhino(entries(), project.units, project.upAxis, report);
    }
    throw new Error('Unknown Object runtime operation.');
  };
}
