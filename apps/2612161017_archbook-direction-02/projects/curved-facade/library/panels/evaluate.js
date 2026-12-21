import { localFrame, measure, surfacePatch } from '../facade-geometry.js';

export async function evaluate({ smlib, inputs, parameters: { joint = 30 }, authoredProperties, componentRef }) {
  if (!Number.isFinite(joint) || joint < 0) {
    throw new Error('Set a nonnegative joint.');
  }
  const { cad, shape, publish } = await smlib();
  return cad.scope(() => {
    const [host] = shape('host', 'host').faces();
    const objects = inputs.classifiedCells.objects.map(cell => cad.scope(() => {
      const { floor, bay, u0, u1, v0, v1, widthMm, heightMm, panelClass, planarityMm, glazingLimitMm } = cell;
      const id = 'panel-' + floor + '-' + bay;
      const clearance = authoredProperties[id]?.joint ?? joint;
      if (!Number.isFinite(clearance) || clearance < 0) throw new Error('Set a nonnegative joint for ' + id + '.');
      const du = (u1 - u0) * clearance / (2 * widthMm);
      const dv = (v1 - v0) * clearance / (2 * heightMm);
      if (u0 + du >= u1 - du || v0 + dv >= v1 - dv) throw new Error('The joint is wider than ' + cell.id + '.');
      const panel = surfacePatch(cad, host, u0 + du, u1 - du, v0 + dv, v1 - dv);
      const glazed = panelClass === 'glazed';
      const thicknessMm = glazed ? 26 : 80;
      const [panelFace] = panel.faces();
      const frame = localFrame(panelFace);
      // Translate the exact skins along the panel's local normal and close
      // the perimeter with ruled walls. The depth is along this single axis.
      const offset = frame.outward.mul(thicknessMm);
      const inner = panel.translate(offset.mul(-0.5));
      const outer = panel.translate(offset.mul(0.5));
      const walls = inner.edges().map(edge => cad.ruled(edge, edge.translate(offset)));
      const solid = cad.stitch(inner, outer, ...walls, { tolerance: 0.01 });
      if (!(solid instanceof cad.Part) || !solid.isValid() || !(solid.volume > 0)) {
        throw new Error('Could not close a valid panel solid for ' + id + '.');
      }
      return publish({ id, type: 'panel', floor, bay, joint: clearance, panelClass,
        layer: glazed ? 'Panels::Glazed' : 'Panels::Opaque',
        material: glazed ? 'Insulated glazing' : 'Insulated opaque cassette',
        thicknessMm, ...measure(panelFace, frame), cellPlanarityMm: planarityMm, glazingLimitMm,
        source: componentRef(inputs.classifiedCells.componentId, cell.id) }, solid);
    }));
    return { objects };
  });
}
