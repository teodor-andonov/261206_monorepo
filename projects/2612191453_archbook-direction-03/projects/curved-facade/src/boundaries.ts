import { bind } from './controls.ts';
import type { ComputeContext, ComputeControls, ComputeResult } from 'archbook';

export const controls = [bind('target', 'Boundaries', 'write'),
  { type: 'file', key: 'reference', label: 'Rhino reference', suffix: '.3dm', required: true }] satisfies ComputeControls;

export async function run({ config, files, cad: geometry, project }:
  ComputeContext<{ target: string; reference: string }>): Promise<ComputeResult> {
  const reference = files.get(config.reference);
  if (!(reference instanceof Uint8Array)) throw new Error('Choose a Rhino reference file.');
  const [source, { cad, importRhino, own }] = await Promise.all([
    geometry.readRhino(reference, project.units, project.upAxis), geometry.engine('smlib'),
  ]);
  const dataset = cad.scope(() => ({
    schema: { geometry: 'geometry', name: 'text', degree: 'number', rhinoId: 'text', lengthMm: 'number' } as const,
    elements: ['bottom', 'top'].map(id => {
      const record = source.find(object => object.name.toLowerCase() === id);
      if (record?.native?.kind !== 'nurbs') throw new Error('Expected a Rhino NURBS curve named ' + id + '.');
      let edge = importRhino(record.native);
      if (edge.start.x > edge.end.x) edge = edge.reversed();
      if (!(edge.start.x < edge.end.x)) throw new Error(id + ' must run along the facade span.');
      return { id, values: { name: record.name, geometry: [own(edge)], degree: record.native.degree,
        rhinoId: record.id, lengthMm: Number(edge.length.toFixed(1)) } };
    }),
  }));
  return { [config.target]: dataset };
}
