export const controls = [
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },
];

export function run({ input, targets }) {
  const id = targets[0];
  const data = input[id];
  return { [id]: {
    schema: { ...data.schema, planarity: { type: 'number', label: 'Planarity deviation (m)' } },
    elements: data.elements.map(element => {
      const [a, b, c, d] = element.values.corners;
      const delta = (from, to) => to.map((value, i) => value - from[i]);
      const [x, y, z] = delta(a, b);
      const [u, v, w] = delta(a, c);
      const normal = [y*w - z*v, z*u - x*w, x*v - y*u];
      const deviation = Math.abs(delta(a, d).reduce((sum, value, i) => sum + value * normal[i], 0)) /
        (Math.hypot(...normal) || 1);
      return { ...element, values: { ...element.values, planarity: Number(deviation.toFixed(5)) } };
    }),
  } };
}
