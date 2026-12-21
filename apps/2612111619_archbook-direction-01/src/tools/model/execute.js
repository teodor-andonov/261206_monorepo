import { mergeAuthoredRecord } from '../../core/authored-properties.js';
import { applyAssignments } from '../../core/object-values.js';
import { fileRef, isReference, objectRef, parseReference, validateReferences } from '../../core/references.js';
import { validateCanvasElements, validateCanvasGraphics } from '../project/canvases.js';
import { modelEngine } from './engines.js';
import { readRhino } from './rhino-source.js';
import { readStepCompanion, stepObjectLocations } from './step-companion.js';

function publicRecord(modelId, record) {
  const { shape, parts, native, exactError, ...data } = record;
  return { role: 'result', type: 'object', ...data, modelId };
}

// Read legacy producer output at the worker boundary. Downstream inputs use
// the same flat records as queries, previews and exports.
function normalizeRecord(record) {
  const { attributes, relationships, provenance, ...fields } = record;
  const convert = (value) => {
    if (Array.isArray(value)) return value.map(convert);
    if (!value || typeof value !== 'object' || isReference(value)) return value;
    if (Object.keys(value).length === 2 && typeof value.modelId === 'string' && typeof value.id === 'string') {
      return objectRef(value.modelId, value.id);
    }
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, convert(child)]));
  };
  const data = { ...attributes, ...convert(relationships), ...fields };
  if (provenance) {
    const { file, ...source } = provenance;
    data.provenance = { ...source, ...(file !== undefined && { file: typeof file === 'string' ? fileRef(file) : file }) };
  }
  validateReferences(publicRecord(data.modelId, data));
  return data;
}

export function createEvaluator(importSource, exportRhino) {
  let accepted;
  return async ({ action, payload }, report = () => {}) => {
    if (action === 'build') {
      const start = performance.now();
      report({ phase: 'Loading inputs' });
      const engine = payload.engine === 'rhino' || (payload.canvas && !payload.engine) ? undefined : await modelEngine(payload.engine);
      const previous = accepted;
      let records;
      let graphics;
      let companions = payload.companions ?? {};
      if (payload.engine !== 'rhino') {
        const source = await importSource(payload.code);
        if (typeof source.build !== 'function') throw new Error('A package must export build({ cad, parameters, assignments, applyAssignments, inputs }).');
        const invalid = await source.validate?.(payload.parameters);
        if (invalid) throw new Error(String(invalid));
        const inputEntries = [];
        for (const [name, input] of Object.entries(payload.inputs)) {
          const geometry = Object.create(null);
          inputEntries.push([name, { records: input.records, geometry }]);
          for (const [id, value] of Object.entries(input.geometry)) {
            if (typeof value === 'string') {
              geometry[id] = await engine.importStep(value);
              continue;
            }
            try {
              if (!engine.importRhino) throw new Error('Direct Rhino input is supported by the SMLib engine.');
              geometry[id] = engine.importRhino(value);
            } catch (error) {
              throw new Error('Cannot import exact Rhino Object ' + id + ' from input ' + name + ': ' + error.message, { cause: error });
            }
          }
          for (const { id, rhinoGuid } of input.records) {
            if (rhinoGuid && rhinoGuid !== id && geometry[id] && !Object.hasOwn(geometry, rhinoGuid)) {
              Object.defineProperty(geometry, rhinoGuid, { value: geometry[id] });
            }
          }
        }
        report({ phase: payload.canvas ? 'Computing Canvas' : 'Computing geometry' });
        const result = await source.build({
          report: (phase, done, total) => report({ phase: String(phase), done, total }),
          cad: engine?.cad, parameters: payload.parameters, assignments: payload.assignments, applyAssignments, inputs: Object.fromEntries(inputEntries), scope: payload.scope,
          objectRef, fileRef, parseReference,
          ...(payload.properties !== undefined && { properties: payload.properties }),
        });
        if (payload.canvas) {
          if (!result || typeof result !== 'object' || Array.isArray(result)) {
            throw new Error('Canvas build must return an object with optional records and elements arrays.');
          }
          records = result.records === undefined ? [] : result.records;
          if (result.elements !== undefined && result.graphics !== undefined) throw new Error('Return elements or legacy graphics, not both.');
          graphics = result.elements !== undefined ? validateCanvasElements(result.elements)
            : validateCanvasGraphics(result.graphics ?? []);
        } else {
          records = result;
        }
      } else {
        if (payload.stepCompanion) companions = await readStepCompanion(payload.stepCompanion);
        records = await readRhino(payload.bytes, payload.units, payload.upAxis, companions);
        const locations = payload.stepCompanion ? stepObjectLocations(payload.stepCompanion) : new Map();
        // readRhino publishes the native Object GUID as its local ID. Keep
        // that identity across changes in layer, type or enumeration order.
        for (const record of records) {
          if (!record.id || record.id === '00000000-0000-0000-0000-000000000000') {
            throw new Error('Rhino source Object has no persistent GUID.');
          }
          record.rhinoGuid = record.id;
          const step = locations.get(record.id);
          if (step) record.stepSource = step;
        }
        if (payload.stepCompanion) {
          const ids = new Set(records.map(({ rhinoGuid }) => rhinoGuid));
          const unknown = Object.keys(companions).find((id) => !ids.has(id));
          if (unknown) throw new Error('STEP companion refers to missing Rhino source ' + unknown + '.');
        }
      }
      if (!Array.isArray(records) || records.some((record) => typeof record?.id !== 'string' || !record.id)) {
        throw new Error('A package must publish an array of records with nonempty IDs.');
      }
      const ids = new Set(records.map(({ id }) => id));
      if (ids.size !== records.length) throw new Error('Duplicate object IDs in package: ' + payload.id);
      records = records.map(normalizeRecord);
      for (const record of records) {
        if (payload.canvas && record.shape && !engine) throw new Error('Canvas native shapes require a CAD engine.');
      }
      const computeMs = performance.now() - start;
      const next = { records, engine, payload, companions, graphics };
      const preview = previewRecords(next, payload.tolerance, report);
      accepted = next;
      for (const { shape } of previous?.records ?? []) {
        if (shape?.dispose) shape.dispose();
        else shape?.delete?.();
      }
      return {
        ...preview, computeMs,
        diagnostics: records.flatMap(({ id, diagnostic }) => diagnostic ? [{ id, message: diagnostic }] : []),
      };
    }
    if (!accepted) throw new Error('Build the package first.');
    if (action === 'preview') return previewRecords(accepted, payload.tolerance, report);
    if (accepted.payload.canvas) throw new Error('Canvas results are local to their Canvas.');
    if (action === 'geometry') {
      const wanted = payload.ids && new Set(payload.ids);
      if (wanted) {
        const known = new Set(accepted.records.flatMap(({ id, rhinoGuid }) => rhinoGuid ? [id, rhinoGuid] : [id]));
        for (const id of wanted) {
          if (known.has(id)) continue;
          if (!accepted.engine) throw new Error('Unresolved Rhino Object reference ' + id + '. Use its verified source GUID; positional IDs cannot be inferred safely.');
          throw new Error('Unresolved Object geometry reference ' + accepted.payload.id + '/' + id + '.');
        }
      }
      if (!accepted.engine) {
        const geometry = Object.create(null);
        const legacy = Object.keys(accepted.companions).length !== 0;
        for (const { id, rhinoGuid, native, exactError, layer } of accepted.records) {
          if (wanted && !wanted.has(id) && !wanted.has(rhinoGuid)) continue;
          const step = accepted.companions[rhinoGuid];
          if (step) geometry[id] = step;
          else if (native && (!legacy || wanted)) geometry[id] = native;
          else if (!legacy || wanted) {
            throw new Error('No exact geometry for Rhino Object ' + id + ' (' + layer + '): ' + exactError);
          }
        }
        return geometry;
      }
      const result = {};
      for (const { id, shape } of accepted.records) {
        if (shape && (!wanted || wanted.has(id))) result[id] = await accepted.engine.exportStep([shape]);
      }
      return result;
    }
    if (!accepted.engine) throw new Error('Reference geometry is already a project source.');
    const start = performance.now();
    const objects = accepted.records.filter(({ shape }) => shape);
    if (!objects.length) throw new Error('The model has no exportable geometry.');
    if (action === 'step') {
      const shapes = objects.map(({ shape }) => shape);
      const keys = objects.map(({ id }, index) => ({ id, key: 'archbook-' + (index + 1) }));
      report({ phase: 'Writing STEP for ' + objects.length + ' objects' });
      const data = await accepted.engine.exportStep(shapes, keys.map(({ key }) => key));
      return { data, keys, exportMs: performance.now() - start };
    }
    if (action === '3dm') {
      const { engine, payload: { id, units, upAxis } } = accepted;
      report({ phase: 'Preparing 3DM exporter' });
      async function* entries() {
        const total = objects.length;
        let lastReport = -Infinity;
        for (const [index, record] of objects.entries()) {
          const now = performance.now();
          if (now - lastReport >= 100) {
            report({ phase: 'Converting objects to 3DM', done: index, total });
            lastReport = now;
          }
          const exportedRecord = mergeAuthoredRecord(publicRecord(id, record), payload.properties ?? {});
          let step;
          try {
            step = await engine.exportStep([record.shape]);
          } catch (error) {
            yield { record: exportedRecord, failure: 'STEP preparation failed: ' + (error?.message ?? error) };
            continue;
          }
          yield { record: exportedRecord, step };
        }
        report({ phase: 'Converting objects to 3DM', done: total, total });
      }
      return { ...await exportRhino(entries(), units, upAxis, report), exportMs: performance.now() - start };
    }
    throw new Error('Unknown model operation: ' + action);
  };
}

function previewRecords(result, tolerance, report) {
  const start = performance.now();
  const total = result.records.length;
  const previewProgress = (done) => report({ phase: 'Preparing preview', done, total });
  previewProgress(0);
  const { id, canvas } = result.payload;
  const identity = canvas ? 'canvas:' + id : id;
  const records = result.records.map((record, index) => {
    const parts = record.parts ?? (record.shape ? [result.engine.mesh(record.shape, tolerance)] : []);
    if ((index + 1) % 250 === 0) previewProgress(index + 1);
    return { ...publicRecord(identity, record), parts };
  });
  return { records, tessellationMs: performance.now() - start, ...(result.payload.canvas && { graphics: result.graphics }) };
}
