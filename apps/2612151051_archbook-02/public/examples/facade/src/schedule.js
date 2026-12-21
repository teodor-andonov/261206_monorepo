export const controls = [
  { type: 'object', key: 'canvas', label: 'Schedule canvas', objectType: 'Canvas', intent: 'write', required: true },
  { type: 'object', key: 'cells', label: 'Cells', objectType: 'Model', intent: 'read', required: true },
];

export function run({ input, config, targets }) {
  const floors = new Map();
  for (const element of input[config.cells].elements) {
    const { row, planarity } = element.values;
    const floor = floors.get(row) ?? { count: 0, worst: 0 };
    floor.count++;
    floor.worst = Math.max(floor.worst, planarity ?? 0);
    floors.set(row, floor);
  }
  const rows = [...floors].map(([row, {count,worst}]) => [row,count,worst.toFixed(4)]);
  return { [targets[0]]: {
    width: 450, height: 220 + 24 * rows.length,
    items: [
      { id:'heading', type:'text', x:10, y:4, text:'Cell schedule', size:20 },
      { id:'stage', type:'text', x:10, y:32, text:'Measured cells before classification', size:13 },
      { id:'cells-by-floor', type:'table', x:10, y:62, columnWidth:141, rowHeight:24,
        headers:['Floor','Cells','Max deviation (m)'], rows },
    ],
  } };
}
