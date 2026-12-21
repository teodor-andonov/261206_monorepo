export async function evaluate({ smlib, inputs, parameters: { frameWidth = 60 }, componentRef }) {
  if (!Number.isFinite(frameWidth) || frameWidth <= 0) throw new Error('Set a positive frame width.');
  const { cad, shape, publish } = await smlib();
  const objects = inputs.grid.objects.map(edge => cad.scope(() => {
    const path = shape('grid', edge.id);
    const tangent = path.tangentAt(0);
    const side = new cad.Vector(edge.outward).cross(tangent).normalized();
    const plane = new cad.Plane(path.start, side, tangent);
    const vertical = edge.direction === 'vertical';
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
    return publish({ id: 'frame-' + edge.id, type: 'frame', layer: 'Framing::' + memberType,
      memberType, direction: edge.direction, floor: edge.floor, bay: edge.bay, lengthMm: edge.lengthMm,
      widthMm: frameWidth, depthMm, flangeMm, webMm, material: 'Aluminium', profile: 'T-section',
      source: componentRef(inputs.grid.componentId, edge.id) }, member);
  }));
  return { objects, groups: {
    Mullions: objects.filter(member => member.direction === 'vertical').map(({ id }) => id),
    Transoms: objects.filter(member => member.direction === 'horizontal').map(({ id }) => id),
  } };
}
