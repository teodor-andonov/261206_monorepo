import { modelEngine } from './engines.js';
import { exportRhino } from './rhino-export.js';

const millimetres = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

function stepShape(cad, parts, scale, upAxis) {
  const shapes = [];
  const point = (points, offset) => {
    const [x, y, z] = Array.from(points.subarray(offset, offset + 3), value => value * scale);
    return upAxis === 'Y' ? [x, -z, y] : [x, y, z];
  };
  try {
    for (const { positions, indices, lines, points } of parts) {
      if (points?.length) throw new Error('STEP export does not support point results.');
      if (indices?.length) {
        for (let i = 0; i < indices.length; i += 3) {
          const vertices = [indices[i], indices[i + 1], indices[i + 2]].map(index => point(positions, index * 3));
          shapes.push(cad.makePolygon(vertices));
        }
      } else if (lines?.length) {
        for (let i = 0; i < lines.length; i += 6) shapes.push(cad.makeLine(point(lines, i), point(lines, i + 3)));
      }
    }
    if (!shapes.length) throw new Error('Object has no supported geometry.');
    if (shapes.length === 1) return shapes.pop();
    const compound = cad.makeCompound(shapes);
    shapes.length = 0; // makeCompound takes ownership of its children.
    return compound;
  } finally {
    for (const shape of shapes) shape.delete();
  }
}

export async function encodeComponentGeometry({ entries, format, units, upAxis }) {
  const exact = entries.some(({ native }) => native);
  if (exact) {
    const { cad, exportStep } = await modelEngine('smlib');
    if (format === '3dm') {
      const rhinoEntries = entries.map(({ record, parts, native }) => {
        if (!native) return { parts, record: { ...record, geometryFidelity: 'preview' } };
        try {
          const step = cad.scope(() => exportStep([cad.fromSmp(native)], [record.name ?? record.id]));
          return { step, record: { ...record, geometryFidelity: 'native' } };
        } catch (error) {
          return { record, failure: error.message };
        }
      });
      return exportRhino(rhinoEntries, units, upAxis);
    }
    return cad.scope(() => {
      const shapes = [], objects = [], failures = [];
      for (const { record, native } of entries) {
        try {
          if (!native) throw new Error('This Object has preview geometry only.');
          let shape = cad.fromSmp(native);
          const scale = millimetres[units] ?? 1;
          if (scale !== 1) shape = shape.scale(scale);
          if (upAxis === 'Y') shape = shape.rotate(cad.X, 90);
          shapes.push(shape);
          objects.push({ key: 'archbook-' + shapes.length, record: { ...record, geometryFidelity: 'native' } });
        } catch (error) {
          failures.push({ id: record.id, componentId: record.componentId, message: error.message });
        }
      }
      const data = shapes.length ? exportStep(shapes, objects.map(({ key }) => key)) : undefined;
      return { data, objects, failures, exportedCount: shapes.length };
    });
  }
  if (format === '3dm') return exportRhino(entries.map(entry => ({
    ...entry, record: { ...entry.record, geometryFidelity: 'preview' },
  })), units, upAxis);
  const { cad, exportStep } = await modelEngine('replicad');
  const shapes = [], objects = [], failures = [];
  try {
    for (const { record, parts } of entries) {
      try {
        const shape = stepShape(cad, parts, millimetres[units] ?? 1, upAxis);
        shapes.push(shape);
        objects.push({ key: 'archbook-' + shapes.length, record: { ...record, geometryFidelity: 'preview' } });
      } catch (error) {
        failures.push({ id: record.id, componentId: record.componentId, message: error.message });
      }
    }
    const data = shapes.length ? await exportStep(shapes, objects.map(({ key }) => key)) : undefined;
    return { data, objects, failures, exportedCount: shapes.length, previewCount: shapes.length };
  } finally {
    for (const shape of shapes) shape.delete();
  }
}
