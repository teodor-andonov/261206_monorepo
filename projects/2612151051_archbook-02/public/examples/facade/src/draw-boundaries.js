export const controls = [
  { type: 'object', key: 'boundary', label: 'Boundaries', objectType: 'Model', intent: 'write', required: true },

  { type: 'table', key: 'points', label: 'Control points', columns: [
    { type: 'options', key: 'edge', label: 'Boundary', options: ['lower','upper'], default: 'lower' },
    { type: 'number', key: 'x', label: 'X' }, { type: 'number', key: 'y', label: 'Y' },
    { type: 'number', key: 'z', label: 'Z' },
  ] },
];

export function run({ config, cad, targets }) {
  const elements = ['lower','upper'].map(id => {
    const points = config.points.filter(point => point.edge === id).map(({x,y,z}) => [x,y,z]);
    if (points.length < 4 || points.some(p => !p.every(Number.isFinite))) throw new Error('Use at least four points per boundary.');
    return { id, values: { shape: [cad.spline(points)] } };
  });
  const counts = ['lower','upper'].map(id => config.points.filter(p => p.edge === id).length);
  if (counts[0] !== counts[1]) throw new Error('Both boundary curves must use compatible control-point counts.');
  return { [targets[0]]: { schema: { shape: 'geometry' }, elements } };
}
