import { model } from '../domain.js';

export const controls = [
  model('grid', 'Grid', 'write'),
  { key: 'file', label: 'Authored grid tags', type: 'file', required: true, suffix: '.json' },
  { key: 'tags', label: 'Tags to assign (comma separated)', type: 'text' },
  { key: 'assign', label: 'Apply tags to selected grid Elements', type: 'action' },
  { key: 'summary', label: 'Authored tags', type: 'feedback' },
];

function original(config, files) {
  const text = files.get(config.file);
  if (typeof text !== 'string') throw new Error('Select the authored grid tag file.');
  return JSON.parse(text.replace(/^\uFEFF/, ''));
}

export const actions = {
  assign({ input, config, selection }) {
    const byId = new Set(input[config.grid].elements.map(({ id }) => id));
    const ids = selection.filter(({ objectId, elementId }) => objectId === config.grid && byId.has(elementId));
    if (!ids.length) throw new Error('Select grid Elements to assign tags.');
    const tags = [...new Set((config.tags ?? '').split(',').map(tag => tag.trim()).filter(Boolean))];
    return { kind: 'action-result', parameters: { ...config, overrides: { ...config.overrides,
      ...Object.fromEntries(ids.map(({ elementId }) => [elementId, tags])) } }, feedback: 'Updated ' + ids.length + ' assignments.' };
  },
};

export const feedback = {
  summary({ config, files, input }) {
    const authored = original(config, files);
    const elements = input[config.grid]?.elements ?? [];
    const matched = elements.filter(({ id }) => Object.hasOwn(authored, id)).length;
    return matched + ' of ' + Object.keys(authored).length + ' authored grid assignments match.';
  },
};

export function run({ config, input, files }) {
  const authored = original(config, files);
  const { schema, elements } = input[config.grid];
  const extent = new Map();
  for (const { values } of elements) {
    const area = values['facade-area'];
    if (Number.isFinite(values.u)) extent.set(area, Math.max(extent.get(area) ?? 0, values.u));
  }
  return { [config.grid]: {
    schema: { ...schema, tags: 'data', reviewWindow: 'boolean', assemblyWindow: 'boolean' },
    elements: elements.map(({ id, values }) => {
      const period = Math.round((extent.get(values['facade-area']) ?? 0) + 1);
      const reviewWindow = Number.isFinite(values.u) && (values.u < 3 || values.u >= period - 3);
      const assemblyWindow = Number.isFinite(values.u) && (values.u < 9 || values.u >= period - 9);
      const tags = Object.hasOwn(config.overrides ?? {}, id) ? config.overrides[id] : authored[id]?.tags ?? [];
      return { id, values: { ...values, tags, reviewWindow, assemblyWindow } };
    }),
  } };
}
