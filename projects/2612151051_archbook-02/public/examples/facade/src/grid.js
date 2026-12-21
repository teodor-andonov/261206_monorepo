export const controls = [
  { type: 'object', key: 'boundaries', label: 'Boundaries', objectType: 'Model', intent: 'read', required: true },
  { type: 'object', key: 'host', label: 'Host', objectType: 'Model', intent: 'write', required: true },
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'write', required: true },
{ type: 'group', label: 'Subdivision', controls: [
  { type: 'number', key: 'bays', label: 'Bays', min: 1, max: 100, step: 1, default: 12 },
  { type: 'number', key: 'floors', label: 'Floors', min: 1, max: 100, step: 1, default: 5 },
  { type: 'feedback', key: 'count' },
] }];
export const feedback = { count: ({ config }) => (config.bays ?? 12) * (config.floors ?? 5) + ' cells requested' };

export function run({ input, config, cad }) {
  const { boundaries, host, cells, bays = 12, floors = 5 } = config;
  const edges = input[boundaries]?.elements;
  if (!edges?.length) return {};
  const [lower, upper] = edges.map(element => element.values.shape[0]);
  if (!Number.isInteger(bays) || !Number.isInteger(floors) || bays < 1 || floors < 1 || bays * floors > 600) {
    throw new Error('Use positive whole numbers with at most 600 cells.');
  }
  const point = (u, v) => {
    const a = lower.pointAt(u);
    return upper.pointAt(u).map((b, axis) => a[axis] + (b - a[axis]) * v);
  };
  const elements = [];
  for (let row = 0; row < floors; row++) {
    for (let column = 0; column < bays; column++) {
      const u = column / bays;
      const v = row / floors;
      const corners = [point(u, v), point(u + 1/bays, v), point(u + 1/bays, v + 1/floors), point(u, v + 1/floors)];
      elements.push({ id: 'r' + (row+1) + 'c' + (column+1), values: {
        shape: [cad.curve([...corners, corners[0]])], row: row + 1, column: column + 1,
        uv: [u + .5/bays, v + .5/floors], corners,
      } });
    }
  }
  return {
    [host]: {
      schema: { shape: 'geometry' },
      elements: [{ id: 'skin', values: { shape: [cad.ruled(lower, upper)] } }],
    },
    [cells]: { schema: { shape: 'geometry', row: 'number', column: 'number', uv: 'data', corners: 'data' }, elements },
  };
}
