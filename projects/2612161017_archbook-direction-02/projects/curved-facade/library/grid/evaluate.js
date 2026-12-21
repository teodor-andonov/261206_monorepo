import { isoSegment, measure, surfacePatch } from '../facade-geometry.js';

export async function evaluate({ smlib, inputs, parameters: { floors = 3, bays = 6 }, componentRef }) {
  if ([floors, bays].some(count => !Number.isInteger(count) || count < 1 || count > 50)) {
    throw new Error('Floors and bays must be integers from 1 to 50.');
  }
  const { cad, shape, publish } = await smlib();
  return cad.scope(() => {
    const host = cad.ruled(shape('boundaries', 'bottom'), shape('boundaries', 'top'));
    const [face] = host.faces();
    const boundaries = ['bottom', 'top'].map(id => componentRef(inputs.boundaries.componentId, id));
    const objects = [publish({ id: 'host', name: 'Ruled NURBS host', type: 'host', layer: 'Host', boundaries,
      areaM2: Number((face.area / 1e6).toFixed(4)) }, host)];
    function edge(direction, floor, bay) {
      return cad.scope(() => {
        const horizontal = direction === 'horizontal';
        const u = bay / bays, v = floor / floors;
        const span = horizontal ? bay : floor;
        const count = horizontal ? bays : floors;
        const curve = isoSegment(face, horizontal ? 'v' : 'u', horizontal ? v : u,
          span / count, (span + 1) / count);
        const normal = face.normalAt(face.positionAt(u, v));
        const outward = normal.y > 0 ? normal.mul(-1) : normal;
        return publish({ id: direction + '-' + floor + '-' + bay, type: 'grid-edge', layer: 'Grid edges',
          direction, floor, bay, outward: outward.toArray(), lengthMm: Number(curve.length.toFixed(1)) }, curve);
      });
    }
    for (let floor = 0; floor <= floors; floor++) {
      for (let bay = 0; bay <= bays; bay++) {
        if (bay < bays) objects.push(edge('horizontal', floor, bay));
        if (floor < floors) objects.push(edge('vertical', floor, bay));
        if (floor === floors || bay === bays) continue;
        objects.push(cad.scope(() => {
          const [u0, u1, v0, v1] = [bay / bays, (bay + 1) / bays, floor / floors, (floor + 1) / floors];
          const patch = surfacePatch(cad, face, u0, u1, v0, v1);
          const [patchFace] = patch.faces();
          const metrics = measure(patchFace);
          return publish({ id: 'cell-' + (floor + 1) + '-' + (bay + 1), type: 'grid-cell', layer: 'Grid cells',
            floor: floor + 1, bay: bay + 1, u0, u1, v0, v1, ...metrics }, patch);
        }));
      }
    }
    return { objects, groups: {
      Host: ['host'],
      'Grid edges': objects.filter(object => object.type === 'grid-edge').map(({ id }) => id),
      'Grid cells': objects.filter(object => object.type === 'grid-cell').map(({ id }) => id),
    } };
  });
}
