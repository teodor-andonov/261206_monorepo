import { model, rows } from './domain.js';

const roles = new Set(['base-srf', 'grid-circle', 'radial-grid', 'division-lines']);
const finishes = {
  'base-srf': { color: '#a6b0b6', opacity: 0.18 },
  'grid-circle': { color: '#525b5f' },
  'radial-grid': { color: '#95a4a6', opacity: 0.55 },
  'division-lines': { color: '#899096' },
};
export const controls = [model('target', 'Rhino inputs', 'write'),
  { type: 'file', key: 'file', label: 'Linked Rhino file', suffix: '.3dm', required: true }];

export async function run({ cad: geometry, config, files, project }) {
  const [source, { cad, own, importRhino }] = await Promise.all([
    geometry.readRhino(files.get(config.file), project.units, project.upAxis), geometry.engine('smlib'),
  ]);
  return cad.scope(() => ({
    [config.target]: rows(source.filter(record => roles.has(record.layer?.split('::').at(-1)))
      .map(({ native, exactError, parts, diagnostic, ...record }) => {
        if (!native) throw new Error(record.name + ' · ' + record.id + ' · ' + exactError);
        const role = record.layer.split('::').at(-1);
        const shape = importRhino(native);
        const structural = role === 'radial-grid' && String(record.priority).toLowerCase().trim() === 'a';
        return { ...record, finish: structural ? { color: '#328f76' } : finishes[role],
          conicalGuide: role === 'base-srf' || role === 'radial-grid', shape, sourceFile: config.file,
          ...(role === 'grid-circle' && { radialCentre: shape.arcCenter.toArray() }) };
      }), own),
  }));
}
