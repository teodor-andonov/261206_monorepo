import { bind, number, numbers } from './controls.ts';
import type { ComputeContext, ComputeControls, ComputeResult } from 'archbook';
import type { GridEdge, Models } from './facade-models.ts';

export const controls = [bind('edges', 'Grid edges'), bind('frames', 'Framing', 'write'),
  number('frameWidth', 'Frame width (mm)', 60, 1)] satisfies ComputeControls;

export async function run({ cad: geometry, input, config }:
  ComputeContext<{ edges: string; frames: string; frameWidth: number }, Models<GridEdge>>): Promise<ComputeResult> {
  const { edges, frames, frameWidth } = config;
  if (!Number.isFinite(frameWidth) || frameWidth <= 0) throw new Error('Set a positive frame width.');
  const { cad, own } = await geometry.engine('smlib');
  const elements = input[edges].elements.map(edge => cad.scope(() => {
    const { direction, floor, bay, outward, lengthMm, geometry: [path] } = edge.values;
    const tangent = path.tangentAt(0);
    const side = new cad.Vector(outward).cross(tangent).normalized();
    const plane = new cad.Plane(path.start, side, tangent);
    const vertical = direction === 'vertical';
    const depthMm = frameWidth * (vertical ? 2 : 1.5);
    const flangeMm = frameWidth / 6, webMm = frameWidth / 2;
    const half = frameWidth / 2, web = webMm / 2;
    const a = -depthMm / 2, b = depthMm / 2;
    const profile = cad.Polygon([-half, a], [half, a], [half, a + flangeMm], [web, a + flangeMm],
      [web, b], [-web, b], [-web, a + flangeMm], [-half, a + flangeMm]).on(plane);
    const member = cad.sweep(profile, path, { anchor: path.start });
    if (!(member instanceof cad.Part) || !member.isValid() || !(member.volume > 0)) {
      throw new Error('Could not sweep a valid frame solid for ' + edge.id + '.');
    }
    const memberType = vertical ? 'Mullion' : 'Transom';
    return { id: 'frame-' + edge.id, values: { geometry: [own(member)], memberType, direction, floor, bay, lengthMm,
      layer: 'Framing::' + memberType, widthMm: frameWidth, depthMm, flangeMm, webMm, materialName: 'Aluminium',
      color: '#5b6973', profile: 'T-section', source: { objectId: edges, elementId: edge.id } } };
  }));
  return { [frames]: {
    schema: { geometry: 'geometry', ...numbers('floor', 'bay', 'lengthMm', 'widthMm', 'depthMm', 'flangeMm', 'webMm'),
      direction: 'text', layer: 'text', memberType: 'text', materialName: 'text', color: 'text', profile: 'text', source: 'element' },
    elements,
  } };
}
