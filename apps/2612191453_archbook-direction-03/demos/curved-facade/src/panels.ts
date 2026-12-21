import { localFrame, measure, surfacePatch } from './facade-geometry.ts';
import { bind, metrics, number, numbers } from './controls.ts';
import type { ComputeContext, ComputeControls, ComputeResult } from 'archbook';
import type { ClassifiedCell, HostSurface, Models } from './facade-models.ts';

export const controls = [bind('cells', 'Classified grid cells'), bind('host', 'Host'), bind('panels', 'Panels', 'write'),
  number('joint', 'Default joint (mm)', 30)] satisfies ComputeControls;

export async function run({ cad: geometry, input, config }:
  ComputeContext<{ cells: string; host: string; panels: string; joint: number }, Models<ClassifiedCell | HostSurface>>): Promise<ComputeResult> {
  const { cells, host, panels, joint } = config;
  if (!Number.isFinite(joint) || joint < 0) throw new Error('Set a nonnegative joint.');
  const { cad, own } = await geometry.engine('smlib');
  return cad.scope(() => {
    const hostValues = input[host].elements.find(({ id }) => id === 'host')?.values;
    if (!hostValues || !('geometry' in hostValues) || !hostValues.geometry[0]) throw new Error('Evaluate the facade host first.');
    const [face] = hostValues.geometry[0].faces();
    const elements = input[cells].elements.map(cell => cad.scope(() => {
      if (!('glazed' in cell.values)) throw new Error('Classify the grid cell first: ' + cell.id);
      const { floor, bay, u0, u1, v0, v1, widthMm, heightMm, panelClass, planarityMm, glazingLimitMm,
        planarityColor, glazed, jointOverride } = cell.values;
      const id = 'panel-' + floor + '-' + bay;
      const clearance = jointOverride ?? joint;
      if (!Number.isFinite(clearance) || clearance < 0) throw new Error('Set a nonnegative joint for ' + id + '.');
      const du = (u1 - u0) * clearance / (2 * widthMm);
      const dv = (v1 - v0) * clearance / (2 * heightMm);
      if (u0 + du >= u1 - du || v0 + dv >= v1 - dv) throw new Error('The joint is wider than ' + cell.id + '.');
      const panel = surfacePatch(cad, face, u0 + du, u1 - du, v0 + dv, v1 - dv);
      const thicknessMm = glazed ? 26 : 80;
      const [panelFace] = panel.faces();
      const frame = localFrame(panelFace);
      const offset = frame.outward.mul(thicknessMm);
      const inner = panel.translate(offset.mul(-0.5));
      const outer = panel.translate(offset.mul(0.5));
      const walls = inner.edges().map(edge => cad.ruled(edge, edge.translate(offset)));
      const solid = cad.stitch(inner, outer, ...walls, { tolerance: 0.01 });
      if (!(solid instanceof cad.Part) || !solid.isValid() || !(solid.volume > 0)) {
        throw new Error('Could not close a valid panel solid for ' + id + '.');
      }
      return { id, values: {
        geometry: [own(solid)], floor, bay, joint: clearance, panelClass, glazed,
        layer: glazed ? 'Panels::Glazed' : 'Panels::Opaque', color: glazed ? '#88b4cb' : '#c08a59',
        materialName: glazed ? 'Insulated glazing' : 'Insulated opaque cassette', thicknessMm, ...measure(panelFace, frame),
        cellPlanarityMm: planarityMm, planarityColor, glazingLimitMm, source: { objectId: cells, elementId: cell.id },
      } };
    }));
    return { [panels]: {
      schema: { geometry: 'geometry', ...numbers('floor', 'bay', 'joint', 'thicknessMm', 'cellPlanarityMm', 'glazingLimitMm'),
        ...metrics, panelClass: 'text', glazed: 'boolean', layer: 'text', color: 'text', materialName: 'text',
        planarityColor: 'text', source: 'element' },
      elements,
    } };
  });
}
