import { analysePanels } from './analysis.js';

const bands = [
  { upper: 2000, color: '#27658b', label: '< 2,000' },
  { upper: 3000, color: '#53a8b1', label: '2,000–<3,000' },
  { upper: 4000, color: '#a8c56e', label: '3,000–<4,000' },
  { upper: 5000, color: '#efb343', label: '4,000–<5,000' },
  { upper: Infinity, color: '#c85a34', label: '≥ 5,000' },
];
const unmeasured = { color: '#9b9da5', label: 'Unmeasured' };

const text = (id, x, y, width, height, content, size, bold = false) =>
  ({ id, name: content, type: 'text', x, y, width, height, text: content, size, color: '#26323a', bold });

function legend(measured, total) {
  return {
    id: 'side-length-legend', name: 'Panel side-length legend', type: 'group',
    x: 10, y: 145, width: 277, height: 55,
    children: [
      { id: 'legend-background', name: 'Background', type: 'rectangle', x: 0, y: 0, width: 277, height: 55, color: '#f4f2ec' },
      text('legend-title', 7, 4, 263, 11, 'Maximum vertical panel side length (mm)', 8, true),
      ...[...bands, unmeasured].flatMap(({ color, label }, index) => {
        const x = 7 + 44 * index;
        return [
          { id: 'swatch-' + index, name: label, type: 'rectangle', x, y: 20, width: 39, height: 5, color },
          text('band-' + index, x, 27, 42, 8, label, 4.3),
        ];
      }),
      text('legend-coverage', 7, 40, 263, 8, `${measured} of ${total} panels measured · ${total - measured} unmeasured`, 4.5),
    ],
  };
}

export function build({ inputs, objectRef, parseReference }) {
  const panels = analysePanels(inputs.grid.records, objectRef, parseReference);
  if (!panels.length) throw new Error('The grid contains no façade cells.');
  const records = panels.map(panel => {
    const band = bands.find(({ upper }) => panel.maxSideLengthMm < upper) ?? unmeasured;
    return { ...panel, lengthColor: band.color };
  });
  const measured = records.filter(({ maxSideLengthMm }) => Number.isFinite(maxSideLengthMm)).length;
  return { records, elements: [legend(measured, records.length)] };
}
