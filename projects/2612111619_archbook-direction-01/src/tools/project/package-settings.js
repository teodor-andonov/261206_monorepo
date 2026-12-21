import { fileRef, namedRef, objectRef, parseReference, referenceId, validateReferences } from '../../core/references.js';

const mapValues = (data, convert) => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, convert(value, key)]));
const sourceRef = value => typeof value === 'string' ? fileRef(value) : value;
const fileFields = ['entry', 'file', 'assignments'];

export function normalizePackage(settings) {
  const { controls, editable, assignmentInput, ...data } = settings;
  for (const key of [...fileFields, 'parameters']) {
    if (typeof data[key] === 'string') data[key] = sourceRef(data[key]);
  }
  if (data.inputs && typeof data.inputs === 'object' && !Array.isArray(data.inputs)) {
    data.inputs = mapValues(data.inputs, value => typeof value === 'string' ? namedRef('model', value) : value);
  }
  if (data.inputGeometry) data.inputGeometry = mapValues(data.inputGeometry, (ids, slot) =>
    Array.isArray(ids) ? ids.map(id => typeof id === 'string' && referenceId(data.inputs?.[slot], 'model')
      ? objectRef(referenceId(data.inputs[slot], 'model'), id) : id) : ids);
  if (data.stepCompanion) data.stepCompanion = mapValues(data.stepCompanion, sourceRef);
  if (data.companions) data.companions = mapValues(data.companions, sourceRef);
  validateReferences(data);
  return data;
}

export function packageFile(value) {
  const ref = parseReference(value);
  if (ref?.kind === 'file' && ref.scope === './') return ref.path;
  throw new Error('Expected a package-relative file reference.');
}

export function inputModels(settings) {
  const inputs = settings?.inputs ?? {};
  if (typeof inputs !== 'object' || Array.isArray(inputs)) throw new Error('Expected a map of input names to Model references.');
  return mapValues(inputs, (value, slot) => {
    const id = typeof value === 'string' ? value : referenceId(value, 'model');
    if (!slot.trim() || !id?.trim()) throw new Error('Invalid Model input reference for slot ' + slot + '.');
    return id;
  });
}

// Translate the descriptor into paths and IDs at the computation boundary.
export function packageSettings(descriptor) {
  const data = normalizePackage(descriptor);
  for (const key of fileFields) {
    if (data[key] !== undefined) data[key] = packageFile(data[key]);
  }
  if (Object.hasOwn(data.parameters ?? {}, '$ref')) data.parameters = packageFile(data.parameters);
  if (data.stepCompanion) data.stepCompanion = mapValues(data.stepCompanion, packageFile);
  if (data.companions) data.companions = mapValues(data.companions, packageFile);
  if (data.inputs !== undefined) data.inputs = inputModels(data);
  if (data.inputGeometry) data.inputGeometry = mapValues(data.inputGeometry, (refs, slot) => {
    if (!Array.isArray(refs) || !Object.hasOwn(data.inputs ?? {}, slot)) throw new Error('Invalid geometry selection for input ' + slot + '.');
    return refs.map(ref => {
      const target = parseReference(ref);
      if (target?.kind !== 'object' || target.modelId !== data.inputs[slot]) {
        throw new Error('Input geometry requires Object references to the Model in slot ' + slot + '.');
      }
      return target.id;
    });
  });
  return data;
}
