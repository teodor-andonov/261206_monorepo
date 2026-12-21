import { model, number, records, rows } from '../domain.js';
import { subdivideFacade } from './facade-grid.js';

export const controls = [model('source', 'Rhino inputs'), model('grid', 'Conical grid', 'write'),
  number('tolerance', 'Modelling tolerance (mm)', 1, 0.001)];

export async function run({ cad: geometry, input, config }) {
  const { source, grid, tolerance } = config;
  const { cad, own } = await geometry.engine('smlib');
  const sources = records(input[source], source);
  return cad.scope(() => ({ [grid]: rows(subdivideFacade(cad, sources, source, grid, tolerance), own) }));
}
