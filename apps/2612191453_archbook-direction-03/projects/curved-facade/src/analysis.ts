import { bind, number } from './controls.ts';
import type { ComputeContext, ComputeControls, ComputeResult } from 'archbook';
import type { Cell, Models } from './facade-models.ts';

export const controls = [bind('cells', 'Classified grid cells', 'write'),
  number('glazingLimit', 'Glazing planarity limit (mm)', 110)] satisfies ComputeControls;

const color = (planarity: number, limit: number) => {
  const t = Math.max(0, Math.min(1, planarity / Math.max(1, 2 * limit)));
  const from = [42, 109, 151], to = [193, 64, 40];
  return '#' + from.map((value, index) =>
    Math.round(value + (to[index] - value) * t).toString(16).padStart(2, '0')).join('');
};

export function run({ input, config }:
  ComputeContext<{ glazingLimit: number; cells: string }, Models<Cell>>): ComputeResult {
  const { glazingLimit, cells } = config;
  if (!Number.isFinite(glazingLimit) || glazingLimit < 0) throw new Error('Set a nonnegative glazing limit.');
  const { schema, elements } = input[cells];
  return { [cells]: {
    schema: { ...schema, glazed: 'boolean', panelClass: 'text', glazingLimitMm: 'number', planarityColor: 'text' },
    elements: elements.map(({ id, values }) => {
      const glazed = values.planarityMm <= glazingLimit;
      return { id, values: { ...values, glazed, panelClass: glazed ? 'glazed' : 'opaque',
        glazingLimitMm: glazingLimit, planarityColor: color(values.planarityMm, glazingLimit) } };
    }),
  } };
}
