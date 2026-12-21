export const controls = [
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },

  { type: 'options', key: 'mapping', label: 'Assignment mapping', default: 'id', options: [
    { value: 'id', label: 'Element ID' }, { value: 'uv', label: 'Nearest host UV' },
  ] },
  { type: 'number', key: 'value', label: 'Manual opening', default: .75, min: 0, max: .9, step: .01 },
  { type: 'selection', key: 'capture', label: 'Cells selected', target: 'cells' },
  { type: 'action', key: 'apply', label: 'Apply captured overrides' },
  { type: 'table', key: 'assignments', label: 'Assignments', columns: [
    { key: 'objectId', type: 'object', label: 'Target model', objectType: 'Model' },
    { key: 'elementId', type: 'text', label: 'Element ID' },
    { key: 'u', type: 'number', label: 'Host U', min: 0, max: 1 },
    { key: 'v', type: 'number', label: 'Host V', min: 0, max: 1 },
    { key: 'value', type: 'number', label: 'Opening', min: 0, max: .9 },
  ] },
  { type: 'feedback', key: 'count' },
];

function assignedRows(data, config) {
  const byId = new Map(data?.elements.map(element => [element.id, element]));
  const changes = new Map();
  let unmatched = 0;
  for (const row of config.assignments ?? []) {
    if (!Number.isFinite(row.value) || row.value < 0 || row.value > .9) {
      throw new Error('An opening must be between 0 and 0.9.');
    }
    if (row.objectId && row.objectId !== config.cells) {
      unmatched++;
      continue;
    }
    let element = byId.get(row.elementId);
    if (config.mapping === 'uv') {
      if (![row.u, row.v].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) {
        throw new Error('Select host UV between 0 and 1.');
      }
      let distance = Infinity;
      element = undefined;
      for (const candidate of byId.values()) {
        const [u, v] = candidate.values.uv;
        const error = (u - row.u) ** 2 + (v - row.v) ** 2;
        if (error < distance) { element = candidate; distance = error; }
      }
    }
    if (element) changes.set(element.id, row.value);
    else unmatched++;
  }
  return { changes, unmatched };
}

export const feedback = {
  count: ({ config, input, stage }) => {
    const total = (config.assignments ?? []).length;
    const note = total + ' authored overrides';
    if (!['current', 'paused'].includes(stage)) return note;
    const { unmatched } = assignedRows(input[config.cells], config);
    return note + (unmatched ? ' · ' + unmatched + ' unmatched' : '');
  },
};

export const actions = {
  apply({ config, input }) {
    const data = input[config.cells];
    const updated = new Map((config.assignments ?? []).map(row => [JSON.stringify([row.objectId || config.cells, row.elementId]), row]));
    let matched = 0;
    for (const reference of config.capture ?? []) {
      if (reference.objectId !== config.cells) continue;
      const element = data?.elements.find(item => item.id === reference.elementId);
      if (!element) continue;
      const [u, v] = element.values.uv;
      updated.set(JSON.stringify([reference.objectId, element.id]),
        { objectId: reference.objectId, elementId: element.id, u, v, value: config.value ?? .75 });
      matched++;
    }
    if (!matched) throw new Error('Capture at least one evaluated cell from the chosen Cells Object.');
    const unmatched = (config.capture?.length ?? 0) - matched;
    return {
      kind: 'action-result',
      parameters: { ...config, assignments: [...updated.values()] },
      feedback: 'Applied ' + matched + (matched === 1 ? ' override' : ' overrides') +
        (unmatched ? ' · ' + unmatched + ' captured references unmatched' : ''),
    };
  },
};

export function run({ input, config }) {
  const id = config.cells;
  const data = input[id];
  const { changes } = assignedRows(data, config);
  if (!changes.size) return {};
  return { [id]: {
    schema: { ...data.schema, opening: { type: 'number', label: 'Opening ratio' } },
    elements: data.elements.map(e => changes.has(e.id) ? { ...e, values: {
      ...e.values, opening: changes.get(e.id),
    } } : e),
  } };
}
