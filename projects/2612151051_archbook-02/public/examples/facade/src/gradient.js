export const controls = [
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },
{ type: 'group', label: 'Opening gradient', controls: [
  { type: 'options', key: 'axis', label: 'Direction', options: [
    { value: 'u', label: 'Across bays' }, { value: 'v', label: 'Up floors' },
  ], default: 'v' },
  { type: 'number', key: 'start', label: 'Start opening', default: .2, min: 0, max: .9, step: .01 },
  { type: 'number', key: 'end', label: 'End opening', default: .65, min: 0, max: .9, step: .01 },
] }];

export function run({ input, targets, config }) {
  const id = targets[0];
  const data = input[id];
  const { start = .2, end = .65, axis = 'v' } = config;
  if (![start, end].every(value => Number.isFinite(value) && value >= 0 && value <= .9)) {
    throw new Error('Gradient openings must be between 0 and 0.9.');
  }
  return { [id]: {
    schema: { ...data.schema, opening: { type: 'number', label: 'Opening ratio' } },
    elements: data.elements.map(e => ({ ...e, values: { ...e.values,
      opening: Number((start + (end - start) * e.values.uv[axis === 'u' ? 0 : 1]).toFixed(3)),
    } })),
  } };
}
