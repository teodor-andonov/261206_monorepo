import { analysePanels } from './analysis.js';

const ink = '#111111';
const muted = '#111111';
const neutral = '#a0adb3';
const number = (value, digits = 0) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(value);

const label = (id, x, y, width, text, options = {}) => ({
  id, name: id, type: 'text', x, y, width, height: 7, text,
  size: 3.2, color: ink, ...options,
});

const block = (id, x, y, width, height, color) => ({
  id, name: id, type: 'rectangle', x, y, width, height, color,
});

const path = (id, x, y, width, height, d, color, stroke, strokeWidth) => ({
  id, name: id, type: 'path', x, y, width, height, d, color, stroke, strokeWidth,
});

function table(id, x, y, widths, headings, rows, rowHeight = 6.3) {
  const elements = [];
  const width = widths.reduce((a, b) => a + b, 0);
  for (const [i, row] of [{ values: headings }, ...rows].entries()) {
    const yy = y + i * rowHeight;
    elements.push(block(id + '-row-' + i, x, yy, width, rowHeight,
      i === 0 ? '#e8e8e8' : i % 2 ? '#f6f6f6' : '#ffffff'));
    let xx = x;
    for (const [j, value] of row.values.entries()) {
      const swatch = j === 0 && row.color;
      if (swatch) elements.push(block(id + '-swatch-' + i, xx + 1.5, yy + 1.8, 2.8, 2.8, swatch));
      const inset = swatch ? 6 : 1.5;
      elements.push(label(id + '-cell-' + i + '-' + j, xx + inset, yy + 1.15,
        widths[j] - inset - 1.5, String(value), { size: 3.2, bold: i === 0 || row.total,
          align: j === 0 ? 'left' : 'right' }));
      xx += widths[j];
    }
  }
  return elements;
}

const TAU = 2 * Math.PI;
function radialCenter(source) {
  const circle = source.find(({ layer }) => layer?.split('::').at(-1) === 'grid-circle');
  const points = circle?.parts?.find(part => part.lines?.length)?.lines;
  if (!points) return undefined;
  const xs = [], ys = [];
  for (let i = 0; i < points.length; i += 3) {
    xs.push(points[i]);
    ys.push(points[i + 1]);
  }
  return [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
}

function unroll(panels, center) {
  const elements = [label('unroll-caption', 10, 139, 300, 'Panel unroll  ·  Upper cone above lower  ·  Common elevation scale',
    { size: 3.2, color: muted })];
  if (!center) return [label('unroll-unavailable', 10, 144, 300, 'Panel strip unavailable · Grid circle preview is missing.', { color: muted })];
  const [cx, cy] = center;
  const angularOffset = ([x, y]) => (Math.atan2(x - cx, cy - y) + TAU) % TAU;
  const drawable = panels.filter(({ corners }) => corners?.length === 4);
  if (!drawable.length) return elements;
  const x = 10, y = 150, width = 300, height = 25;
  const cones = ['top', 'bot'].map(area => {
    const members = drawable.filter(panel => panel['facade-area'] === area);
    const z = members.flatMap(({ corners }) => corners.map(point => point[2]));
    return { members, low: Math.min(...z), high: Math.max(...z) };
  }).filter(({ members }) => members.length);
  const gap = 2;
  const totalRise = cones.reduce((sum, { low, high }) => sum + high - low, 0);
  const scale = (height - 2 - gap * (cones.length - 1)) / (totalRise || 1);
  const paths = new Map();
  let baseline = 1;
  for (const { members, high, low } of cones) {
    for (const { corners, color } of members) {
      const origin = angularOffset(corners[0]);
      const unwrap = angle => origin + ((angle - origin + TAU * 1.5) % TAU - Math.PI);
      const points = corners.map(point => [unwrap(angularOffset(point)) * width / TAU, baseline + (high - point[2]) * scale]);
      const offsets = [0];
      if (points.some(([u]) => u < 0)) offsets.push(width);
      if (points.some(([u]) => u > width)) offsets.push(-width);
      if (!paths.has(color)) paths.set(color, []);
      for (const offset of offsets) {
        paths.get(color).push(points.map(([u, v], i) =>
          (i === 0 ? 'M' : 'L') + (u + offset).toFixed(3) + ',' + v.toFixed(3)).join('') + 'Z');
      }
    }
    baseline += (high - low) * scale + gap;
  }
  for (const [color, pieces] of paths) {
    elements.push(path('unroll-' + color.slice(1), x, y, width, height,
      pieces.join(''), color, '#233743', 0.04));
  }
  for (const [i, side] of ['S', 'E', 'N', 'W', 'S'].entries()) {
    const xx = x + width * i / 4 - (i === 0 ? 0 : i === 4 ? 4 : 2);
    elements.push(label('cardinal-' + i, xx, y - 5, 4, side, { size: 3.2, bold: true, align: 'center' }));
  }
  if (drawable.length < panels.length) {
    elements.push(label('unroll-coverage', 10, 175, 300,
      number(panels.length - drawable.length) + ' panels lack four corners and are omitted from the strip.',
      { size: 3.2, color: muted }));
  }
  return elements;
}

function measureRows(panels, bands) {
  const counts = new Map();
  for (const { band } of panels) counts.set(band, (counts.get(band) ?? 0) + 1);
  return bands.map(({ id, title, color }) => ({
    color, values: [title, number(counts.get(id) ?? 0)],
  }));
}

function statistics(values) {
  if (!values.length) return 'No panels could be measured.';
  const sorted = values.toSorted((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  const median = (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
  const average = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  return 'Min ' + number(sorted[0], 2) + ' · Max ' + number(sorted.at(-1), 2)
    + ' · Mean ' + number(average, 2) + ' · Median ' + number(median, 2) + ' mm';
}
const bands = [
  { id: 'standard', title: 'Standard · < 4,880 mm', color: '#6caa51' },
  { id: 'jumbo', title: 'Jumbo · 4,880–7,000 mm', color: '#d58d29' },
  { id: 'oversize', title: 'Oversized · > 7,000 mm', color: '#c04e42' },
  { id: 'unmeasured', title: 'Unmeasured', color: neutral },
];

export function build({ inputs, objectRef, parseReference }) {
  const cells = new Map(inputs.grid.records.filter(({ type }) => type === 'grid cell').map(cell => [cell.id, cell]));
  const openingIds = new Set([...cells.values()].filter(cell => cell.tags?.includes('none_canopy-entrance'))
    .map(({ id }) => id));
  const rows = analysePanels(inputs.grid.records, objectRef, parseReference).map(result => {
    const value = result.maxSideLengthMm;
    const selected = !Number.isFinite(value) ? bands[3] : value < 4880 ? bands[0] : value <= 7000 ? bands[1] : bands[2];
    return { ...result, band: selected.id, color: selected.color, corners: cells.get(result.id).corners };
  }).filter(({ id }) => !openingIds.has(id));
  const counts = measureRows(rows, bands);
  const values = rows.map(({ maxSideLengthMm }) => maxSideLengthMm).filter(Number.isFinite);
  const above = values.filter(value => value >= 4880).length;
  return {
    records: rows,
    elements: [
      label('height-summary', 205, 42, 70, 'Panel height', { size: 4.1, bold: true }),
      label('height-coverage', 205, 50, 70, number(values.length) + ' / ' + number(rows.length) + ' measured'),
      path('height-diagram', 260, 37, 24, 33, 'M3,2H19V31H3Z', bands[0].color, '#111111', 0.25),
      path('height-dimension', 282, 37, 8, 33, 'M4,2V31M3,3L4,2L5,3M3,30L4,31L5,30', 'none', '#111111', 0.25),
      label('height-symbol', 289, 49, 4, 'h', { size: 4.1, bold: true }),
      label('height-diagram-limit', 293, 50, 17, '< 4,880 mm', { size: 2.9 }),
      ...table('height', 205, 73, [78, 27], ['Height band', 'Panels'], counts, 6),
      label('height-stats', 205, 107, 104, statistics(values), { size: 3.2 }),
      label('height-verdict', 205, 114, 104, number(above) + ' measured panels at or above 4,880 mm',
        { size: 3.2, bold: true }),
      label('height-openings', 205, 121, 104, number(openingIds.size) + ' canopy opening cells excluded', { color: muted, size: 3.2 }),
      ...unroll(rows, radialCenter(inputs.source.records)),
    ],
  };
}
