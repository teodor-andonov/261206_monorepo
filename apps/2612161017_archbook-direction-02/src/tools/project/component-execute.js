import { objectRef, validateReferences } from '../../core/references.js';
import { readRhino as importRhino } from '../model/rhino-source.js';
import { modelEngine } from '../model/engines.js';
import { componentOwner } from './components.js';
import { queryCollection, validateCollectionGroups } from '../../core/collection-query.js';

export async function executeComponent(importSource, { code, inputs, parameters, overrides, authoredProperties = overrides ?? {}, references, units, upAxis }) {
  const { evaluate } = await importSource(code);
  if (typeof evaluate !== 'function') throw new Error('Export evaluate({ inputs, parameters, readRhino, componentRef }).');
  const readRhino = async (name, { exact = false } = {}) => {
    if (!Object.hasOwn(references, name)) throw new Error('Undeclared Rhino reference ' + name + '.');
    const records = await importRhino(references[name], units, upAxis);
    return exact ? records : records.map(({ native, exactError, ...record }) => record);
  };
  const nativeGeometry = new Map();
  async function smlib() {
    const { cad, importRhino, mesh } = await modelEngine('smlib');
    return {
      cad, importRhino,
      shape(role, id) {
        const data = inputs[role]?.nativeGeometry?.get(id);
        if (!data) throw new Error(role + '/' + id + ' has no SMLib geometry.');
        return cad.fromSmp(data);
      },
      publish(object, shape, tolerance = 2) {
        const parts = [mesh(shape, tolerance)];
        nativeGeometry.set(object.id, cad.toSmp([shape], { ascii: false }));
        return { ...object, parts };
      },
    };
  }
  const componentRef = (componentId, objectId) => objectRef(componentOwner(componentId), objectId);
  const collection = await evaluate({ inputs, parameters, authoredProperties, overrides: authoredProperties, readRhino, smlib, componentRef, queryCollection });
  if (!Array.isArray(collection?.objects)) throw new Error('Return a collection with an objects array.');
  const ids = new Set();
  for (const object of collection.objects) {
    if (typeof object?.id !== 'string' || !object.id.trim() || ids.has(object.id)) {
      throw new Error('Each result Object must have a unique nonempty id.');
    }
    ids.add(object.id);
    validateReferences(object);
    if (object.parts !== undefined && !Array.isArray(object.parts)) throw new Error('Object parts must be an array.');
    for (const part of object.parts ?? []) {
      if (!part || !(part.lines || part.points || part.positions)) throw new Error('Expected a preview part with geometry.');
      for (const field of ['lines', 'points', 'positions']) {
        if (part[field] === undefined) continue;
        if (!(part[field] instanceof Float32Array) || part[field].length % (field === 'lines' ? 6 : 3) ||
            !part[field].every(Number.isFinite)) throw new Error('Invalid preview ' + field + ' for ' + object.id + '.');
      }
      if (part.positions && (!(part.indices instanceof Uint32Array) || part.indices.length % 3 ||
          !part.indices.every(index => index < part.positions.length / 3))) {
        throw new Error('Invalid mesh indices for ' + object.id + '.');
      }
    }
  }
  const { groups } = collection;
  if (groups !== undefined) validateCollectionGroups(groups, ids);
  for (const id of nativeGeometry.keys()) {
    if (!ids.has(id)) nativeGeometry.delete(id);
  }
  return { objects: collection.objects, ...(groups && { groups }),
    ...(nativeGeometry.size && { nativeGeometry }) };
}
