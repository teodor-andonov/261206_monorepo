const classes = [
  { id: 'primary', name: 'Primary', color: '#007d52', match: guide => guide.cone === 'bot' && guide.priority === 'a' },
  { id: 'lower-secondary', name: 'Lower secondary', color: '#41454a', match: guide => guide.cone === 'bot' && guide.priority === 'c' },
  { id: 'upper-secondary', name: 'Upper secondary', color: '#856048', match: guide => guide.cone === 'top' && guide.priority === 'a' },
  { id: 'upper-tertiary', name: 'Upper tertiary', color: '#486d85', match: guide => guide.cone === 'top' && ['b', 'c'].includes(guide.priority) },
];
const number = value => new Intl.NumberFormat('en-GB').format(value);
const label = (id, x, y, width, text, options = {}) => ({
  id, name: id, type: 'text', x, y, width, height: 6, text, size: 3.2, color: '#111111', ...options,
});

export function build({ inputs, objectRef }) {
  const records = inputs.source.records.flatMap(record => {
    const type = record.layer?.split('::').at(-1);
    if (type !== 'radial-grid' && type !== 'base-srf') return [];
    const cone = record['facade-area'];
    const priority = String(record.priority ?? '').trim().toLowerCase();
    const guideClass = type === 'radial-grid'
      ? classes.find(({ match }) => match({ cone, priority }))?.id
      : undefined;
    return [{ id: record.id, name: record.name, type, cone, priority, guideClass, parts: record.parts,
      source: objectRef(record.modelId, record.id) }];
  });
  const guides = records.filter(({ type }) => type === 'radial-grid');
  const upper = guides.filter(({ cone }) => cone === 'top').length;
  const lower = guides.filter(({ cone }) => cone === 'bot').length;
  const elements = [
    label('caption-axon', 24, 150, 126, 'COMBINED CONE GEOMETRY', { bold: true }),
    label('grid-totals', 24, 157, 130, 'Upper cone · ' + number(upper) + ' guides     Lower cone · ' + number(lower) + ' guides'),
    label('caption-plan', 170, 141, 135, 'COMBINED RADIAL GRID', { bold: true }),
    label('plan-guide-alignment', 170, 166, 138, 'Upper secondary guides align with the primary axes in plan.'),
  ];
  for (const [index, { id, name, color }] of classes.entries()) {
    const x = 170 + Math.floor(index / 2) * 72;
    const y = 150 + index % 2 * 8;
    const count = guides.filter(({ guideClass }) => guideClass === id).length;
    elements.push({ id: id + '-swatch', name, type: 'rectangle', x, y: y + 2.1, width: 9, height: 0.55, color });
    elements.push(label(id + '-count', x + 11, y, 59, name + ' · ' + number(count)));
  }
  return { records, elements };
}
