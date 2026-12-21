export const model = (key, label, intent = 'read') =>
  ({ key, label, type: 'object', objectType: 'Model', intent, required: true });
export const number = (key, label, value, min = 0) =>
  ({ key, label, type: 'number', default: value, min });
export const ref = (objectId, elementId) => ({ objectId, elementId });

export function records(dataset, modelId) {
  return dataset.elements.map(({ id, values }) => ({ ...values, id, modelId }));
}

export function rows(items, own) {
  const schema = {};
  const elements = items.map(({ id, shape, ...item }) => {
    const values = {};
    for (const [key, value] of Object.entries(item)) {
      if (value === undefined || (typeof value === 'number' && !Number.isFinite(value))) continue;
      const kind = typeof value === 'string' ? (key === 'sourceFile' ? 'file' : 'text') :
        typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'data';
      schema[key] = Object.hasOwn(schema, key) && schema[key] !== kind ? 'data' : kind;
      values[key] = value;
    }
    if (shape) {
      schema.geometry = 'geometry';
      values.geometry = [own(shape, 1.5)];
    }
    return { id, values };
  });
  return { schema, elements };
}
