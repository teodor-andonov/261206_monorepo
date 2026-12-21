import { bind, number } from './controls.ts';
import type { ComputeActionContext, ComputeActionResult, ComputeContext, ComputeControls, ComputeResult } from 'archbook';
import type { Cell, Models } from './facade-models.ts';

type Config = { cells: string; joint: number; joints?: Record<string, number> };

export const controls = [bind('cells', 'Grid cells', 'write'), number('joint', 'Joint override (mm)', 30),
  { type: 'action', key: 'apply', label: 'Set joint on selected cells' },
  { type: 'feedback', key: 'total' }] satisfies ComputeControls;

export const actions = {
  apply({ config, input, selection }: ComputeActionContext<Config, Models<Cell>>): ComputeActionResult<Config> {
    const matching = new Set(input[config.cells].elements.map(({ id }) => id));
    const chosen = selection.flatMap(ref => ref.objectId === config.cells && ref.elementId && matching.has(ref.elementId) ? [ref.elementId] : []);
    if (!chosen.length) throw new Error('Select at least one grid cell.');
    return { kind: 'action-result', parameters: { ...config, joints: { ...config.joints,
      ...Object.fromEntries(chosen.map(elementId => [elementId, config.joint])) } },
    feedback: 'Assigned ' + chosen.length + ' cell joints.' };
  },
};

export const feedback = { total: ({ config }: { config: Config }) => Object.keys(config.joints ?? {}).length + ' authored joints' };

export function run({ config, input }: ComputeContext<Config, Models<Cell>>): ComputeResult {
  const { cells, joints = {} } = config;
  const { schema, elements } = input[cells];
  return { [cells]: {
    schema: { ...schema, jointOverride: 'number' },
    elements: elements.map(element => Object.hasOwn(joints, element.id) ?
      { id: element.id, values: { ...element.values, jointOverride: joints[element.id] } } : element),
  } };
}
