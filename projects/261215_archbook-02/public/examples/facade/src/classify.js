export const controls = [
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },
{ type: 'number', key: 'threshold', label: 'Warp threshold (m)', min: 0, step: .001, default: .025 }];

export function run({ input, config, targets }) {
  const id = targets[0];
  const data = input[id];
  return { [id]: {
    schema: { ...data.schema, classification: 'text' },
    elements: data.elements.map(e => ({ ...e, values: { ...e.values,
      classification: e.values.row === 1 ? 'Base' : e.values.planarity > (config.threshold ?? .025) ? 'Warped' : 'Typical',
    } })),
  } };
}
