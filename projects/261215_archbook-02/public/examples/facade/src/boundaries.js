export const controls = [
  { type: 'object', key: 'boundary', label: 'Boundaries', objectType: 'Model', intent: 'write', required: true },
{ type: 'file', key: 'file', label: 'Rhino reference', suffix: '.3dm' }];

export function run({ config, files, cad, targets }) {
  const curves = cad.readCurves(files.get(config.file));
  if (curves.length !== 2) throw new Error('Provide two compatible boundary curves.');
  return { [targets[0]]: {
    schema: { shape: 'geometry' },
    elements: curves.map((curve, index) => ({
      id: ['lower', 'upper'][index], values: { shape: [curve] },
    })),
  } };
}
