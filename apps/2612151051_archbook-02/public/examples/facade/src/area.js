export const controls = [
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },
  { type: 'number', key: 'minimum', label: 'Minimum area (m²)', min: 0, step: 0.1, default: 6.6 },
  { type: 'number', key: 'maximum', label: 'Maximum area (m²)', min: 0, step: 0.1, default: 8.2 },
];

function triangleArea(a, b, c) {
  const [x, y, z] = b.map((value, axis) => value - a[axis]);
  const [u, v, w] = c.map((value, axis) => value - a[axis]);
  return Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u) / 2;
}

export function run({ input, config }) {
  const { cells, minimum, maximum } = config;
  if (minimum < 0 || maximum < minimum) throw new Error('Set area limits with 0 ≤ minimum ≤ maximum.');
  const data = input[cells];
  return { [cells]: {
    schema: {
      ...data.schema,
      area: { type: 'number', label: 'Cell area', unit: 'm²' },
      areaStatus: { type: 'text', label: 'Area status' },
    },
    elements: data.elements.map(element => {
      const corners = element.values.corners;
      if (!Array.isArray(corners) || corners.length !== 4 || corners.some(point =>
        !Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite))) {
        throw new Error(element.id + ': cell area requires four 3D corners.');
      }
      const [a, b, c, d] = corners;
      // Split the quad across diagonal A–C. This measures the two planar triangles.
      const area = triangleArea(a, b, c) + triangleArea(a, c, d);
      const areaStatus = area < minimum ? 'Below range' : area > maximum ? 'Above range' : 'Within range';
      return { ...element, values: { ...element.values, area, areaStatus } };
    }),
  } };
}
