const ink = '#111111';
const neutral = '#a0adb3';

const label = (id, x, y, width, text, options = {}) => ({
  id, name: id, type: 'text', x, y, width, height: 7, text,
  size: 3.2, color: ink, ...options,
});

const block = (id, x, y, width, height, color) => ({
  id, name: id, type: 'rectangle', x, y, width, height, color,
});

function publish(record, color, objectRef, fields = {}) {
  return { id: record.id, name: record.name, type: record.type, color, parts: record.parts,
    source: objectRef(record.modelId, record.id), ...fields };
}
const priorities = [
  ['a', 'Primary', '#dd006e'],
  ['b', 'Secondary', '#334bea'],
  ['c', 'Tertiary', '#36ad8b'],
];

export function build({ inputs, objectRef }) {
  const priorityRank = new Map(priorities.map(([key], index) => [key, index]));
  const records = inputs.grid.records.flatMap(record => {
    if (record.type === 'grid cell') return [publish(record, neutral, objectRef)];
    if (!['vertical edge', 'horizontal edge'].includes(record.type)) return [];
    const priority = record.type === 'horizontal edge'
      ? Object.values(record.sourcePriority ?? {}).filter(value => priorityRank.has(value))
        .sort((a, b) => priorityRank.get(a) - priorityRank.get(b))[0]
      : undefined;
    return [publish(record, neutral, objectRef, { priority })];
  });
  const elements = priorities.flatMap(([, name, color], index) => {
    const x = 128 + 57 * index;
    return [block('priority-' + index, x, 166, 4, 3, color),
      label('priority-name-' + index, x + 6, 165.5, 49, name + ' divisions', { size: 3.2 })];
  });
  return { records, elements };
}
