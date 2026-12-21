export const controls = [
  { type: 'object', key: 'view', label: 'View', objectType: 'View', intent: 'write', required: true },
  { type: 'object', key: 'primary', label: 'Primary model', objectType: 'Model', intent: 'read', required: true },
  { type: 'object', key: 'secondary', label: 'Secondary model', objectType: 'Model', intent: 'read' },

  { type: 'boolean', key: 'showSecondary', label: 'Show secondary model', default: true },
  { type: 'options', key: 'projection', label: 'Projection', options: ['orthographic','perspective'], default: 'orthographic' },
  { type: 'options', key: 'style', label: 'Surface display', options: ['shaded','wireframe'], default: 'shaded' },
  { type: 'text', key: 'colorBy', label: 'Color property' },
  { type: 'table', key: 'colors', label: 'Property colors', columns: [
    { type: 'text', key: 'value', label: 'Value' },
    { type: 'text', key: 'color', label: 'Hex color' },
  ], default: [
    { value: 'Base', color: '#8c653f' },
    { value: 'Typical', color: '#4b748c' },
    { value: 'Warped', color: '#a04543' },
  ] },
  { type: 'number', key: 'scale', label: 'Vertical span (m)', min: 1, default: 20 },
  { type: 'number', key: 'far', label: 'Far clipping (m)', min: 1, default: 100 },
];

export function run({ config, input, targets }) {
  const { primary, secondary, showSecondary = true, projection = 'orthographic', style = 'shaded',
    colorBy, scale = 21, far = 100 } = config;
  const models = [...new Set([primary, ...(showSecondary && secondary ? [secondary] : [])])];
  if (models.some(model => !input[model])) throw new Error('View models must participate in a compute stack.');
  const colors = Object.fromEntries(config.colors.map(row => [row.value, row.color]));
  return { [targets[0]]: {
    models, projection, style, scale, direction: [0,-1,0], clip: [.01, far], target: [14,0,8],
    showEdges: !colorBy, colorBy, colors,
  } };
}
