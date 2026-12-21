import { mergeAuthoredProperties, unmatchedAuthoredProperties, validateAuthoredProperties } from '../../core/authored-properties.js';
import { canvasDependencyIds, canvasModelIds, validateCanvasComputation } from '../project/canvases.js';
import { writeProjectExport } from '../project/exports.js';
import { byId, sourcePath } from '../project/project.js';
import { listTree, parentPath } from '../project/files.js';
import { inputModels, packageSettings } from '../project/package-settings.js';
import { projectReferenceResolver, referenceDiagnostics } from '../project/reference-resolution.js';
import { validateReferences } from '../../core/references.js';

const digest = async (value) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value))).join('.');

async function packageSource(project, model, canvas) {
  const { files } = project;
  const d = packageSettings(canvas ? validateCanvasComputation(model.descriptor.computation) : model.descriptor);
  const base = parentPath(model.path);
  if (d.engine === 'rhino' && (typeof d.file !== 'string' || !d.file.trim())) {
    throw new Error('Set the linked .3dm source path in ' + model.path + ' using the file setting.');
  }
  const companion = d.stepCompanion;
  if (companion && (typeof companion.step !== 'string' || !companion.step || typeof companion.objects !== 'string' || !companion.objects)) {
    throw new Error('A combined STEP companion needs both step and objects paths.');
  }
  if (companion && Object.keys(d.companions ?? {}).length) throw new Error('Choose one STEP companion layout for the Model.');
  const tree = await listTree(files, base);
  const snapshots = new Map();
  const propertiesPath = sourcePath(model, 'properties.json');
  const propertiesBytes = !canvas && tree.some(({ path, kind }) => path === propertiesPath && kind === 'file')
    ? await files.readBytes(propertiesPath) : null;
  const properties = validateAuthoredProperties(propertiesBytes ? JSON.parse(new TextDecoder().decode(propertiesBytes).replace(/^\uFEFF/, '')) : {});
  const propertiesRevision = propertiesBytes ? await digest(propertiesBytes) : null;
  const declared = [model.path, ...[d.entry, d.file, typeof d.parameters === 'string' && d.parameters, d.assignments, companion?.step, companion?.objects, ...Object.values(d.companions ?? {})]
    .filter(Boolean).map((path) => sourcePath(model, path))];
  const paths = new Set([...declared, ...tree.filter(({ path }) => path.endsWith('.js')).map(({ path }) => path)]);
  const revision = [];
  for (const path of [...paths].sort()) {
    const bytes = await files.readBytes(path).catch((error) => {
      if (d.engine === 'rhino' && path === sourcePath(model, d.file) &&
          (error.name === 'NotFoundError' || error.code === 'ENOENT')) {
        throw new Error('Linked Rhino source is missing: ' + path, { cause: error });
      }
      throw error;
    });
    snapshots.set(path, bytes);
    if (!canvas || path !== model.path) revision.push([path, await digest(bytes)]);
  }
  const decode = new TextDecoder();
  const snapshotText = (path) => {
    if (!snapshots.has(path)) throw new Error('Missing package source: ' + path);
    return decode.decode(snapshots.get(path));
  };
  const json = (path) => path ? JSON.parse(snapshotText(sourcePath(model, path))) : {};
  const descriptor = JSON.parse(snapshotText(model.path).replace(/^\uFEFF/, ''));
  const settings = packageSettings(canvas ? validateCanvasComputation(descriptor.computation) : descriptor);
  if (canvas && (descriptor.id !== model.descriptor.id || JSON.stringify(d) !== JSON.stringify(settings))) {
    throw new Error('Canvas computation settings changed on disk. Rebuild again.');
  }
  if (!canvas) {
    // Scope, preview tolerance and inline parameters are read from the saved
    // snapshot. Other settings affect dependency planning and source loading.
    const plan = ({ buildScope, previewTolerance, parameters, name, ...rest }) =>
      JSON.stringify([rest, typeof parameters === 'string' ? parameters : null]);
    if (plan(settings) !== plan(d)) throw new Error('Model settings changed on disk. Refresh and rebuild again.');
  }
  const { buildScope, previewTolerance, ...geometrySettings } = settings;
  const projectSettings = [project.project.units, project.project.upAxis];
  const sourceRevision = JSON.stringify([...projectSettings, canvas ? settings : null, revision]);
  const consumesProperties = !canvas && settings.usesProperties === true;
  const parameters = typeof settings.parameters === 'string' ? json(settings.parameters) : settings.parameters ?? {};
  const assignments = json(d.assignments);
  validateReferences(parameters);
  validateReferences(assignments);
  return {
    revision: JSON.stringify([sourceRevision, propertiesRevision]), sourceRevision, propertiesRevision, properties, consumesProperties,
    geometryRevision: JSON.stringify([...projectSettings, geometrySettings, revision.filter(([path]) => path !== model.path), consumesProperties ? propertiesRevision : null]),
    parameters,
    scope: buildScope ?? null,
    tolerance: previewTolerance ?? 0.5,
    assignments,
    bytes: d.file ? snapshots.get(sourcePath(model, d.file)) : undefined,
    companions: Object.fromEntries(Object.entries(d.companions ?? {}).map(([id, path]) => [id, snapshotText(sourcePath(model, path))])),
    stepCompanion: companion && { name: companion.step.split('/').at(-1), data: snapshotText(sourcePath(model, companion.step)), sidecar: json(companion.objects) },
    readText: (path) => snapshotText(sourcePath(model, path)),
  };
}

export function createRuntime(initialProject, createWorker, compile, notify = () => {}) {
  let project = initialProject, closed = false, incarnation = 0, refreshGeneration = 0;
  const states = new Map(), canvasStates = new Map();
  let cachedRecords;
  const collectionFor = canvas => canvas ? canvasStates : states;
  const resource = (id, canvas) => {
    if (closed) throw new Error('Runtime is closed.');
    return byId(project, canvas ? 'canvas' : 'model', id);
  };
  const state = (id, canvas = false) => {
    const collection = collectionFor(canvas);
    if (!collection.has(id)) {
      const entry = resource(id, canvas);
      collection.set(id, { status: 'unbuilt', records: [], ticket: 0, version: 0,
        incarnation: ++incarnation, engine: canvas ? entry.descriptor.computation?.engine : entry.descriptor.engine,
        computational: canvas && Boolean(entry.descriptor.computation) });
    }
    return collection.get(id);
  };
  // Only published data is visible outside the Runtime. Native workers,
  // tickets and dependency bookkeeping stay private. Geometry buffers are
  // shared by reference and must be treated as immutable.
  function publication(s) {
    if (!s) return;
    if (!s.publication) {
      const { status, records, generatedRecords, graphics, diagnostics, authoredProperties,
        error, version, tolerance, scope, evaluation, computeMs, tessellationMs } = s;
      s.publication = Object.freeze({ status, records: Object.freeze(records),
        generatedRecords: generatedRecords && Object.freeze(generatedRecords),
        graphics: graphics && Object.freeze(graphics), diagnostics, authoredProperties, error, version,
        tolerance, scope, evaluation, computeMs, tessellationMs });
    }
    return s.publication;
  }
  const model = id => publication(states.get(id));
  const canvas = id => publication(canvasStates.get(id));
  function recordReferenceDiagnostics(id, owner, records, isCanvas, graphics = []) {
    const modelId = isCanvas ? 'canvas:' + id : id;
    const resolve = projectReferenceResolver(project, key => key === modelId ? records :
      key.startsWith('canvas:') ? canvas(key.slice(7))?.records : model(key)?.records);
    return [
      ...records.flatMap(({ parts, ...record }) => referenceDiagnostics(record, resolve, owner)
        .map(diagnostic => ({ ...diagnostic, id: record.id }))),
      ...graphics.flatMap(element => referenceDiagnostics(element, resolve, owner)
        .map(diagnostic => ({ ...diagnostic, id: element.id }))),
    ];
  }
  function records() {
    return cachedRecords ??= Object.freeze([...states.values()].flatMap(s => s.records));
  }
  const inputVersion = (descriptor, name, id) => {
    const input = states.get(id);
    if (!input?.worker) return undefined;
    const token = input.incarnation + ':' + input.version;
    return descriptor.inputPreviews?.includes(name) ? token + ':' + input.tolerance : token;
  };
  function hasUpdatedInputs(result, checked = new Set()) {
    return result.dependencies?.some(([name, target]) => {
      const input = states.get(target);
      if (!input?.worker || result.inputs[name] !== inputVersion(result.definition, name, target)) return true;
      if (checked.has(target)) return false;
      checked.add(target);
      return hasUpdatedInputs(input, checked);
    });
  }
  function invalidateDependants() {
    for (const [modelId, local] of states) {
      if (local.status === 'ready' && hasUpdatedInputs(local)) announce(modelId, { status: 'stale' });
    }
    for (const [canvasId, local] of canvasStates) {
      if (local.status === 'ready' && hasUpdatedInputs(local)) announce(canvasId, { status: 'stale' }, true);
    }
  }
  const announce = (id, patch, isCanvas = false) => {
    const result = collectionFor(isCanvas).get(id);
    if (!result || closed) return;
    if (!isCanvas && patch.records !== undefined && patch.records !== result.records) cachedRecords = undefined;
    Object.assign(result, patch);
    result.publication = undefined;
    notify(id, publication(result));
    if (!isCanvas && patch.status === 'ready') invalidateDependants();
  };
  function dispose(id, isCanvas) {
    const collection = collectionFor(isCanvas);
    const s = collection.get(id);
    if (!s) return;
    collection.delete(id);
    s.ticket++;
    s.pending?.close();
    s.worker?.close();
    s.pending = s.worker = undefined;
    const dependency = s.dependency;
    s.dependency = undefined;
    if (!closed && dependency && states.get(dependency.id) === dependency.state && dependency.state?.ticket === dependency.ticket) cancel(dependency.id);
    if (!isCanvas) cachedRecords = undefined;
    if (!closed) notify(id, Object.freeze({ status:'removed', records:Object.freeze([]) }));
  }
  function reconcile(resources, isCanvas) {
    const unique = new Map();
    for (const entry of resources) {
      const id = entry.descriptor.id;
      unique.set(id, unique.has(id) ? null : entry);
    }
    for (const [id, s] of collectionFor(isCanvas)) {
      const entry = unique.get(id);
      // An ordinary same-ID edit/move retains accepted results while stale;
      // a missing/ambiguous identity or engine replacement cannot reuse them.
      const engine = isCanvas ? entry?.descriptor.computation?.engine : entry?.descriptor.engine;
      if (!entry || engine !== s.engine || (isCanvas && Boolean(entry.descriptor.computation) !== s.computational)) dispose(id, isCanvas);
    }
  }

  function refreshAuthored(id, s, source) {
    const records = mergeAuthoredProperties(s.generatedRecords, source.properties);
    s.version++;
    const diagnostics = (s.diagnostics ?? []).filter(d => !['unresolved-authored-object', 'unresolved-reference', 'invalid-reference', 'ambiguous-reference'].includes(d.code));
    diagnostics.push(...unmatchedAuthoredProperties(records, source.properties));
    diagnostics.push(...recordReferenceDiagnostics(id, resource(id, false), records, false));
    announce(id, { records, diagnostics, authoredProperties: source.properties, propertiesRevision: source.propertiesRevision,
      sourceRevision: source.sourceRevision, revision: source.revision, error: undefined, status: 'ready' });
  }

  async function fresh(id, visiting = new Set(), configured = false, canvas = false) {
    if (closed || visiting.has(id)) return false;
    const s = collectionFor(canvas).get(id);
    if (!s?.worker || !s.revision) return false;
    const observed = project, ticket = s.ticket;
    const unchanged = () => !closed && project === observed && collectionFor(canvas).get(id) === s && s.ticket === ticket;
    try {
      const entry = resource(id, canvas);
      const definition = canvas ? entry.descriptor.computation : entry.descriptor;
      const { revision, scope } = await packageSource(project, entry, canvas);
      if (!unchanged() || revision !== s.revision || (configured && scope !== s.scope)) return false;
      const next = canvas ? visiting : new Set([...visiting, id]);
      for (const [name, target] of Object.entries(inputModels(definition))) {
        if (s.inputs?.[name] !== inputVersion(definition, name, target) || !await fresh(target, next, true)) return false;
      }
      return unchanged();
    } catch {
      return false;
    }
  }

  function buildOrder(ids) {
    const order = new Set();
    function visit(target, path, order) {
      if (path.includes(target)) throw new Error('Model dependency cycle: ' + [...path, target].join(' → '));
      if (order.has(target)) return;
      const model = byId(project, 'model', target);
      for (const input of Object.values(inputModels(model.descriptor))) visit(input, [...path, target], order);
      order.add(target);
    }
    for (const id of ids) visit(id, [], order);
    return [...order];
  }

  const rebuild = async (id, options) => buildPackage(id, options, buildOrder([id]).slice(0, -1));
  let batch;
  async function buildAll() {
    if (batch) throw new Error('Build All is already running.');
    const order = buildOrder(project.models.map(({ descriptor }) => descriptor.id));
    const operation = batch = { cancelled: false, id: null };
    const results = [];
    try {
      for (const id of order) {
        if (operation.cancelled) throw new Error('Build All was cancelled.');
        operation.id = id;
        const result = await buildPackage(id);
        if (operation.cancelled) throw new Error('Build All was cancelled.');
        results.push([id, result]);
      }
      return results;
    } finally {
      batch = undefined;
    }
  }

  async function buildPackage(id, { tolerance: previewOverride, force = false, scope: scopeOverride } = {}, upstream = [], canvas = false) {
    const entry = resource(id, canvas);
    const computation = canvas ? entry.descriptor.computation : undefined;
    const d = packageSettings(canvas ? computation ?? {} : entry.descriptor);
    if (d.engine !== 'rhino' && (!canvas || d.engine) && project.project.units && project.project.units !== 'mm') {
      throw new Error('CAD computations in this build use millimetres.');
    }
    const s = state(id, canvas);
    const ticket = ++s.ticket;
    const current = () => !closed && collectionFor(canvas).get(id) === s && s.ticket === ticket;
    const publish = patch => { if (current()) announce(id, patch, canvas); };
    s.pending?.close();
    s.pending = undefined;
    s.dependency = undefined;
    let worker;
    const checkTicket = () => {
      if (!current()) throw new Error('Build was cancelled or superseded.');
    };
    const report = (progress) => { if (current()) notify(id, { progress }); };
    report({ phase: (canvas ? Object.keys(d.inputs ?? {}).length : upstream.length) ? 'Checking dependencies' : 'Reading source' });
    try {
      const required = canvas ? buildOrder(canvasDependencyIds(entry.descriptor, project)) : upstream;
      for (const target of required) {
        const ready = states.get(target)?.status === 'ready' && await fresh(target, new Set(), true);
        checkTicket();
        if (!ready) {
          const operation = buildPackage(target);
          const dependencyState = states.get(target);
          s.dependency = { id: target, state: dependencyState, ticket: dependencyState?.ticket };
          try { await operation; }
          finally { if (s.ticket === ticket) s.dependency = undefined; }
        }
      }
      checkTicket();
      if (canvas && !computation) {
        publish({ status: 'ready', records: [], graphics: [], error: undefined });
        return publication(s);
      }
      const source = await packageSource(project, entry, canvas);
      const scope = scopeOverride === undefined ? source.scope : scopeOverride;
      const tolerance = previewOverride ?? source.tolerance;
      if (scope !== null && !d.scopes?.some(({ id }) => id === scope)) throw new Error('Unknown build scope for ' + id + ': ' + scope);
      if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error('Preview tolerance must be positive for ' + id + '.');
      const dependencies = Object.entries(d.inputs ?? {});
      const versions = Object.create(null);
      for (const [name, target] of dependencies) {
        versions[name] = inputVersion(d, name, target);
        if (!await fresh(target, new Set(), true)) throw new Error('Input ' + name + ' changed during the build. Rebuild again.');
      }
      const checkInputs = () => {
        if (dependencies.some(([name, target]) => versions[name] !== inputVersion(d, name, target))) {
          throw new Error('Input changed during the build.');
        }
      };
      checkTicket();
      checkInputs();
      const reuse = !force && s.worker && scope === s.scope && source.geometryRevision === s.geometryRevision && JSON.stringify(versions) === JSON.stringify(s.inputs);
      if (reuse && tolerance === s.tolerance) {
        if (!canvas && s.propertiesRevision !== source.propertiesRevision) {
          refreshAuthored(id, s, source);
          report({ phase: 'Updated authored properties' });
          return publication(s);
        }
        if (s.status !== 'ready' || s.revision !== source.revision) {
          publish({ status: 'ready', error: undefined, revision: source.revision, sourceRevision: source.sourceRevision });
        }
        report({ phase: 'Up to date' });
        return publication(s);
      }

      publish({ status: 'building', error: undefined });
      let result;
      if (reuse) {
        result = await s.worker.run('preview', { tolerance }, report);
      } else {
        const inputs = Object.create(null);
        for (const [name, target] of dependencies) {
          const { worker, records } = states.get(target) ?? {};
          if (!worker) throw new Error('Input ' + name + ' is no longer available.');
          const ids = d.inputGeometry?.[name];
          const geometry = (canvas && !d.engine) || ids?.length === 0 ? {} : await worker.run('geometry', { ids });
          checkTicket();
          inputs[name] = { geometry, records: d.inputPreviews?.includes(name) ? records
            : records.map(({ parts, ...record }) => record) };
        }
        checkInputs();
        const code = d.entry ? await compile(source, d.entry) : undefined;
        checkTicket();
        worker = createWorker();
        s.pending = worker;
        result = await worker.run('build', {
          ...(source.consumesProperties && { properties: source.properties }),
          id, canvas, engine: d.engine, code, inputs, tolerance, scope, units: project.project.units ?? 'mm',
          upAxis: project.project.upAxis ?? 'Z', parameters: source.parameters,
          assignments: source.assignments, bytes: source.bytes, companions: source.companions,
          stepCompanion: source.stepCompanion,
        }, report);
      }
      checkTicket();
      report({ phase: 'Publishing result' });
      const latest = await packageSource(project, resource(id, canvas), canvas);
      checkTicket();
      if (source.revision !== latest.revision) throw new Error('Package source changed during the build. Rebuild again.');
      for (const [, target] of dependencies) {
        if (!await fresh(target, new Set(), true)) throw new Error('Input changed during the build.');
      }
      checkTicket();
      checkInputs();
      const generatedRecords = result.records;
      const records = canvas ? generatedRecords : mergeAuthoredProperties(generatedRecords, source.properties);
      const propertiesChanged = s.propertiesRevision !== source.propertiesRevision;
      if (worker) {
        s.worker?.close();
        s.worker = worker;
        s.pending = undefined;
        s.version++;
      } else if (!canvas && propertiesChanged) s.version++;
      const evaluation = scope != null || Object.values(d.inputs ?? {}).some((target) => states.get(target)?.evaluation);
      const diagnostics = [...(result.diagnostics ?? []), ...unmatchedAuthoredProperties(records, source.properties),
        ...recordReferenceDiagnostics(id, entry, records, canvas, result.graphics)];
      publish({ ...result, records, generatedRecords, diagnostics, authoredProperties: source.properties, propertiesRevision: source.propertiesRevision,
        sourceRevision: source.sourceRevision, scope, tolerance, evaluation, computeMs: result.computeMs ?? 0, error: undefined, status: 'ready',
        revision: source.revision, geometryRevision: source.geometryRevision, inputs: versions, dependencies, definition: d });
      return publication(s);
    } catch (error) {
      if (worker && s.pending === worker) {
        worker.close();
        s.pending = undefined;
      }
      if (current()) publish({ status: 'failed', error: error.message });
      throw error;
    }
  }

  function cancel(id, canvas = false) {
    const s = collectionFor(canvas).get(id);
    if (!s) return;
    const dependency = s.dependency;
    s.dependency = undefined;
    s.ticket++;
    s.pending?.close();
    s.pending = undefined;
    if (dependency && states.get(dependency.id) === dependency.state && dependency.state?.ticket === dependency.ticket) cancel(dependency.id);
    announce(id, { status: 'cancelled' }, canvas);
  }

  function needsCanvasEvaluation(id) {
    if (closed) return false;
    let descriptor;
    try { descriptor = resource(id, true).descriptor; } catch { return false; }
    const status = canvas(id)?.status;
    if (['failed', 'cancelled', 'building'].includes(status)) return false;
    return canvasDependencyIds(descriptor, project).some(target =>
      [undefined, 'unbuilt', 'stale'].includes(model(target)?.status)) ||
      Boolean(descriptor.computation && [undefined, 'unbuilt', 'stale'].includes(status));
  }

  async function canvasExportData(id) {
    const descriptor = resource(id, true).descriptor;
    const generated = descriptor.computation ? canvas(id) : undefined;
    if (descriptor.computation && (generated?.status !== 'ready' || !await fresh(id, new Set(), false, true))) {
      throw new Error('Rebuild the Canvas computation before exporting.');
    }
    const inputs = new Map();
    // Computation dependencies are checked recursively by fresh above.
    for (const target of canvasModelIds(descriptor, project)) {
      const result = model(target);
      if (result?.status !== 'ready' || !await fresh(target)) throw new Error('Rebuild Model ' + target + ' before exporting this Canvas.');
      inputs.set(target, result);
    }
    if ((generated && generated !== canvas(id)) || [...inputs].some(([target,result])=>result !== model(target))) {
      throw new Error('Canvas results changed during export preparation. Try again.');
    }
    return { records: [...inputs.values()].flatMap(result => result.records),
      generatedRecords: generated?.records ?? [], graphics: generated?.graphics ?? [] };
  }

  return {
    model, canvas, records, needsCanvasEvaluation, canvasExportData,
    fresh: id => fresh(id),
    rebuild,
    rebuildCanvas: (id) => buildPackage(id, {}, [], true),
    freshCanvas: (id) => fresh(id, new Set(), false, true),
    cancelCanvas: (id) => cancel(id, true),
    buildAll,
    cancelAll() {
      if (!batch) return;
      batch.cancelled = true;
      if (batch.id) cancel(batch.id);
    },
    cancel,
    async refresh(updatedProject) {
      if (closed) return;
      project = updatedProject;
      const generation = ++refreshGeneration;
      const active = () => !closed && generation === refreshGeneration;
      reconcile(project.models, false);
      reconcile(project.resources.canvas, true);
      invalidateDependants();
      for (const [id, s] of states) {
        if (!s.worker || !['ready', 'stale'].includes(s.status)) continue;
        const ticket = s.ticket;
        const current = () => active() && states.get(id) === s && s.ticket === ticket && ['ready','stale'].includes(s.status);
        if (await fresh(id)) continue;
        if (!active()) return;
        if (!current()) continue;
        try {
          const source = await packageSource(project, resource(id, false), false);
          if (source.sourceRevision === s.sourceRevision && source.geometryRevision === s.geometryRevision &&
              source.propertiesRevision !== s.propertiesRevision && !hasUpdatedInputs(s) &&
              (await Promise.all((s.dependencies ?? []).map(([, target]) => fresh(target, new Set(), true)))).every(Boolean)) {
            if (current()) refreshAuthored(id, s, source);
            continue;
          }
        } catch (error) {
          if (current()) announce(id, { status: 'stale', error: error.message });
          continue;
        }
        if (current() && s.status === 'ready') announce(id, { status: 'stale' });
      }
      if (!active()) return;
      for (const [id, s] of canvasStates) {
        const descriptor = resource(id, true).descriptor;
        const ticket = s.ticket;
        if (!active()) return;
        if (descriptor.computation && s.status === 'ready' && !await fresh(id, new Set(), false, true) &&
            active() && canvasStates.get(id) === s && s.ticket === ticket && s.status === 'ready') {
          announce(id, { status: 'stale' }, true);
        }
      }
    },
    async exportModel(id, format, report = () => {}) {
      if (!['step', '3dm'].includes(format)) throw new Error('Choose STEP or 3DM.');
      if (!await fresh(id)) throw new Error('Rebuild the model before exporting.');
      const s = states.get(id);
      const worker = s?.worker;
      if (!worker) throw new Error('Rebuild the model before exporting.');
      const result = await worker.run(format, format === '3dm' ? { properties: s.authoredProperties ?? {} } : {}, report);
      if (states.get(id) !== s || s.worker !== worker || !await fresh(id)) throw new Error('The model changed during export. Rebuild and try again.');
      if (format === '3dm' && !result.exportedCount) {
        const details = result.failures.map(({ id: objectId, message }) => objectId + ': ' + message);
        throw new Error(['3DM export failed for all ' + details.length + ' objects.', ...details].join('\n'));
      }
      let sidecar;
      if (format === 'step') {
        const records = new Map(s.records.map(({ parts, ...record }) => [record.id, record]));
        const objects = result.keys.map(({ id: objectId, key }) => ({
          key, record: records.get(objectId),
        }));
        for (const { id: objectId } of result.keys) records.delete(objectId);
        // Publish the sidecar last and fingerprint the geometry so a failed
        // write cannot silently associate older records with a newer STEP.
        const checksum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(result.data));
        const geometrySha256 = Array.from(new Uint8Array(checksum), (byte) => byte.toString(16).padStart(2, '0')).join('');
        sidecar = {
          schemaVersion: 2, modelId: id, geometrySha256, objects,
          nonGeometricObjects: [...records.values()],
        };
      }
      report({ phase: 'Saving export files' });
      const output = await writeProjectExport(project.files, {
        kind: 'model', id, format, evaluation: s.evaluation, data: result.data, sidecar,
      });
      const { exportMs, exportedCount, failures } = result;
      return format === '3dm' ? { ...output, exportMs, exportedCount, failures } : { ...output, exportMs };
    },
    close() {
      if (closed) return;
      closed = true;
      if (batch) batch.cancelled = true;
      for (const id of [...states.keys()]) dispose(id, false);
      for (const id of [...canvasStates.keys()]) dispose(id, true);
      cachedRecords = undefined;
    },
  };
}
