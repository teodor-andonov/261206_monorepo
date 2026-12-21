export const controls = [
  { type: 'object', key: 'model', label: 'Model', objectType: 'Model', intent: 'write', required: true },

  { type: 'text', key: 'label', label: 'Mass label', default: 'Study mass' },
  { type: 'number', key: 'width', label: 'Width', min: .01, default: 7 },
  { type: 'number', key: 'height', label: 'Height', min: .01, default: 3 },
  { type: 'boolean', key: 'outline', label: 'Include outline', default: true },
];

export function run({ config, cad }) {
  const target = config.model;
  const { width = 7, height = 3, label = 'Study mass', outline = true } = config;
  return {
    [target]: {
      schema: { shape: 'geometry', width: 'number', height: 'number', label: 'text' },
      elements: [
        { id: 'mass', values: { shape: [cad.box([0, 0, 0], [width, 3, height])], width, height, label } },
        ...(outline ? [{ id: 'boundary', values: { shape: [cad.curve([[0,-2,0], [width,-2,0], [width,0,0]])] } }] : []),
      ],
    },
  };
}
