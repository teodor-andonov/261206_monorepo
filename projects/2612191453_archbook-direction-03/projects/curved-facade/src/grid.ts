import { isoSegment, measure, surfacePatch } from './facade-geometry.ts';
import { bind, metrics, number, numbers } from './controls.ts';
import type { ComputeContext, ComputeControls, ComputeResult, ModelContents } from 'archbook';
import type { Boundary, Models } from './facade-models.ts';

type Config = { boundaries: string; host: string; edges: string; cells: string; floors: number; bays: number };

export const controls = [
  bind('boundaries', 'Boundaries'), bind('host', 'Host', 'write'), bind('edges', 'Grid edges', 'write'),
  bind('cells', 'Grid cells', 'write'),
  number('floors', 'Floors', 3, 1, 50), number('bays', 'Bays', 6, 1, 50),
] satisfies ComputeControls;

export async function run({ input, config, cad: geometry }: ComputeContext<Config, Models<Boundary>>): Promise<ComputeResult> {
  const { floors, bays } = config;
  if ([floors, bays].some(count => !Number.isInteger(count) || count < 1 || count > 50)) {
    throw new Error('Floors and bays must be integers from 1 to 50.');
  }
  const { cad, own } = await geometry.engine('smlib');
  return cad.scope<ComputeResult>(() => {
    const boundaries = ['bottom', 'top'];
    const [bottom, top] = boundaries.map(id =>
      input[config.boundaries].elements.find(element => element.id === id)?.values.geometry[0]);
    if (!bottom || !top) throw new Error('Evaluate the two facade boundaries first.');
    const host = cad.ruled(bottom, top);
    const [face] = host.faces();
    const edges = [];
    const cells = [];
    function edge(direction: 'horizontal' | 'vertical', floor: number, bay: number) {
      return cad.scope(() => {
        const horizontal = direction === 'horizontal';
        const u = bay / bays, v = floor / floors;
        const span = horizontal ? bay : floor;
        const count = horizontal ? bays : floors;
        const curve = isoSegment(face, horizontal ? 'v' : 'u', horizontal ? v : u, span / count, (span + 1) / count);
        const normal = face.normalAt(face.positionAt(u, v));
        const outward = normal.y > 0 ? normal.mul(-1) : normal;
        return { id: direction + '-' + floor + '-' + bay, values: {
          geometry: [own(curve)], direction, floor, bay, outward: outward.toArray(), lengthMm: Number(curve.length.toFixed(1)),
        } };
      });
    }
    for (let floor = 0; floor <= floors; floor++) {
      for (let bay = 0; bay <= bays; bay++) {
        if (bay < bays) edges.push(edge('horizontal', floor, bay));
        if (floor < floors) edges.push(edge('vertical', floor, bay));
        if (floor === floors || bay === bays) continue;
        cells.push(cad.scope(() => {
          const [u0, u1, v0, v1] = [bay / bays, (bay + 1) / bays, floor / floors, (floor + 1) / floors];
          const patch = surfacePatch(cad, face, u0, u1, v0, v1);
          return { id: 'cell-' + (floor + 1) + '-' + (bay + 1), values: {
            geometry: [own(patch)], floor: floor + 1, bay: bay + 1, u0, u1, v0, v1, ...measure(patch.faces()[0]),
          } };
        }));
      }
    }
    const hostModel: ModelContents = {
      schema: { geometry: 'geometry', areaM2: 'number', boundaries: 'data' },
      elements: [{ id: 'host', values: { geometry: [own(host)], areaM2: Number((face.area / 1e6).toFixed(4)),
        boundaries: boundaries.map(elementId => ({ objectId: config.boundaries, elementId })) } }],
    };
    const edgeModel: ModelContents = {
      schema: { geometry: 'geometry', direction: 'text', outward: 'data', ...numbers('floor', 'bay', 'lengthMm') },
      elements: edges,
    };
    const cellModel: ModelContents = {
      schema: { geometry: 'geometry', ...numbers('floor', 'bay', 'u0', 'u1', 'v0', 'v1'), ...metrics },
      elements: cells,
    };
    return { [config.host]: hostModel, [config.edges]: edgeModel, [config.cells]: cellModel };
  });
}
