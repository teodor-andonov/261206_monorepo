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

function publish(record, color, objectRef, fields = {}) {
  return { id: record.id, name: record.name, type: record.type, color, parts: record.parts,
    source: objectRef(record.modelId, record.id), ...fields };
}
const TAU = 2 * Math.PI;
const delta = (a, b) => a.map((value, axis) => value - b[axis]);
const dot = (a, b) => a.reduce((sum, value, axis) => sum + value * b[axis], 0);
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];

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
  { id: '0', title: '< 0.2 mm', color: '#23782e' },
  { id: '1', title: '0.2–< 0.4 mm', color: '#7aa332' },
  { id: '2', title: '0.4–< 0.6 mm', color: '#c8bb36' },
  { id: '3', title: '0.6–< 0.8 mm', color: '#e6a33b' },
  { id: '4', title: '0.8–< 1 mm', color: '#de742f' },
  { id: '5', title: '1–< 5 mm', color: '#ad714b' },
  { id: '6', title: '≥ 5 mm', color: '#ae5261' },
  { id: 'unmeasured', title: 'Unmeasured', color: neutral },
];

function cornerDeviation(corners) {
  if (corners?.length !== 4) return undefined;
  const [lowerLeft, lowerRight, upperRight, upperLeft] = corners;
  const normal = cross(delta(lowerRight, lowerLeft), delta(upperRight, lowerLeft));
  const size = Math.hypot(...normal);
  return size > 0 ? Math.abs(dot(delta(upperLeft, lowerLeft), normal)) / size : undefined;
}

export function build({ inputs, objectRef }) {
  const gridCells = inputs.grid.records.filter(record => record.type === 'grid cell');
  const cells = gridCells.filter(record => !record.tags?.includes('none_canopy-entrance'));
  const rows = cells.map(cell => {
    const value = cornerDeviation(cell.corners);
    const index = !Number.isFinite(value) ? 7 : value >= 5 ? 6 : value >= 1 ? 5 : Math.min(4, Math.floor(value * 5));
    const band = bands[index];
    return publish(cell, band.color, objectRef,
      { band: band.id, deviationMm: value, corners: cell.corners, 'facade-area': cell['facade-area'] });
  });
  const values = rows.map(({ deviationMm }) => deviationMm).filter(Number.isFinite);
  const outliers = values.filter(value => value >= 5).length;
  return {
    records: rows,
    elements: [
      label('planarity-heading', 205, 42, 68, 'Corner deviation', { size: 4.1, bold: true }),
      label('planarity-coverage', 205, 50, 68, number(values.length) + ' / ' + number(rows.length) + ' measured'),
      path('corner-diagram', 269, 34, 30, 31, 'M3,2L15,6.5L12,30L4.8,26Z', '#4fa144', '#111111', 0.25),
      path('plane-guide', 269, 34, 30, 33,
        'M15.2,8L15.3,10M15.5,11.2L15.7,13.2M15.8,14.4L16,16.4M16.1,17.6L16.3,19.6M16.4,20.8L16.6,22.8M16.7,24L16.9,26M17,27.2L17.2,29.2M12,30L13.4,30.2M14.3,30.4L15.7,30.6M16.6,30.8L17.3,30.9',
        'none', '#626262', 0.17),
      ...[[3, 2], [15, 6.5], [12, 30], [4.8, 26]].map(([x, y], index) => ({
        id: 'diagram-node-' + index, name: 'Panel corner ' + (index + 1),
        type: 'ellipse', x: 268.4 + x, y: 33.4 + y, width: 1.2, height: 1.2, color: ink,
      })),
      path('plane-node', 284.7, 63.3, 3.4, 3.4,
        'M1.6,0.5A1.1,1.1 0 1,0 1.6,2.7A1.1,1.1 0 1,0 1.6,0.5Z', 'none', '#626262', 0.18),
      path('corner-dimension', 281, 66, 9, 4, 'M1,2.9L7.5,1.1M1.8,1.5L1,2.9L2.4,3.6M6.1,0.5L7.5,1.1L6.7,2.5',
        'none', '#111111', 0.24),
      label('deviation-symbol', 291, 64, 4, 'd', { size: 4.1, bold: true }),
      label('deviation-diagram-limit', 295, 65, 15, '< 5 mm', { size: 2.9 }),
      ...table('planarity', 205, 72, [72, 33], ['Deviation', 'Panels'], measureRows(rows, bands), 5.15),
      label('planarity-stats', 205, 120, 104, statistics(values), { size: 3.2 }),
      label('planarity-verdict', 205, 126, 104,
        number(outliers) + ' measured panels at or above the 5 mm limit', { size: 3.2, bold: true }),
      label('planarity-openings', 205, 132, 104, number(gridCells.length - cells.length) + ' canopy opening cells excluded',
        { color: muted, size: 3.2 }),
      ...unroll(rows, radialCenter(inputs.source.records)),
    ],
  };
}
