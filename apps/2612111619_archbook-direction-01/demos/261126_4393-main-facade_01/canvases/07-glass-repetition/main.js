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
const distance = (a, b) => Math.hypot(...b.map((value, axis) => value - a[axis]));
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

const glazing = new Set([
  'glazing_fao', 'glazing_fritted', 'glazing_ground-floor',
  'glazing_ground-doors', 'glazing_regular', 'glazing_shadow-box',
]);
const glassCategory = cell => cell.tags?.find(tag => glazing.has(tag));

const familyColors = ['#247277', '#7c659f', '#bd7842', '#557db2',
  '#b96176', '#6d8c51', '#9e783e', '#4d8fa0'];
const lengthTolerance = 3;
const angleTolerance = 0.1;

function signature(points) {
  const lengths = points.map((point, i) => distance(point, points[(i + 1) % 4]));
  if (lengths.some(length => length <= 0)) return undefined;
  lengths.push(distance(points[0], points[2]), distance(points[1], points[3]));
  const angles = points.map((point, i) => {
    const before = delta(points[(i + 3) % 4], point), after = delta(points[(i + 1) % 4], point);
    return Math.atan2(Math.hypot(...cross(before, after)), dot(before, after)) * 180 / Math.PI;
  });
  return { lengths, angles };
}

function matches(a, b) {
  return a.lengths.every((value, i) => Math.abs(value - b.lengths[i]) <= lengthTolerance) &&
    a.angles.every((value, i) => Math.abs(value - b.angles[i]) <= angleTolerance);
}

function groupGlass(cells) {
  const families = [];
  const widthBuckets = new Map();
  const excluded = [];
  for (const cell of cells.toSorted((a, b) => a.id.localeCompare(b.id, 'en-GB', { numeric: true }))) {
    const mark = cell.corners?.length === 4 ? signature(cell.corners) : undefined;
    if (!mark) { excluded.push(cell); continue; }
    // Bottom and top stay oriented. A left/right reflection gives the same shape.
    const mirrored = signature([1, 0, 3, 2].map(i => cell.corners[i]));
    const bucket = Math.floor(mark.lengths[0] / lengthTolerance);
    const category = glassCategory(cell);
    const key = value => category + ':' + value;
    const candidates = [bucket - 1, bucket, bucket + 1].flatMap(value => widthBuckets.get(key(value)) ?? []);
    const family = candidates.find(candidate => matches(mark, candidate.mark) || matches(mirrored, candidate.mark));
    if (family) family.cells.push(cell);
    else {
      const next = { mark, cells: [cell] };
      const candidatesAtWidth = widthBuckets.get(key(bucket)) ?? [];
      candidatesAtWidth.push(next);
      widthBuckets.set(key(bucket), candidatesAtWidth);
      families.push(next);
    }
  }
  return { families: families.sort((a, b) => b.cells.length - a.cells.length), excluded };
}

function unit(v) {
  const magnitude = Math.hypot(...v);
  return magnitude > 1e-9 && Number.isFinite(magnitude) ? v.map(value => value / magnitude) : undefined;
}

function alignedOutline(cell, objectRef, family) {
  if (cell.corners?.length !== 4) return undefined;
  const [lowerLeft, lowerRight, , upperLeft] = cell.corners;
  const base = delta(lowerRight, lowerLeft);
  const side = delta(upperLeft, lowerLeft);
  const surfaceNormal = cell.cornerNormals?.[0] ?? cross(base, side);
  const normal = unit(surfaceNormal);
  if (!normal) return undefined;
  // Origin at the lower-left corner; the normal sets the plane and the
  // projected bottom edge fixes rotation within it.
  const horizontal = unit(delta(base, normal.map(value => value * dot(base, normal))));
  if (!horizontal) return undefined;
  const vertical = cross(normal, horizontal);
  const orientation = dot(vertical, side) < 0 ? -1 : 1;
  const points = cell.corners.map(point => {
    const local = delta(point, lowerLeft);
    return [dot(local, horizontal), dot(local, vertical) * orientation, 0];
  });
  const lines = points.flatMap((point, i) => [...point, ...points[(i + 1) % points.length]]);
  const major = family !== undefined && family < familyColors.length;
  return {
    id: 'aligned-' + cell.id,
    name: 'Aligned outline · ' + cell.name,
    type: 'aligned glass outline',
    source: objectRef(cell.modelId, cell.id),
    parts: [{ lines: Float32Array.from(lines) }],
    highlight: family === undefined ? false : major ? true : 'minor',
    ...(family !== undefined && { color: familyColors[family] ?? '#47626b' }),
  };
}

export function build({ inputs, objectRef }) {
  const all = inputs.grid.records.filter(record => record.type === 'grid cell' && !record.tags?.includes('none_canopy-entrance'));
  const glazed = all.filter(glassCategory);
  const { families, excluded } = groupGlass(glazed);
  const repeated = families.filter(({ cells }) => cells.length > 1);
  const primary = new Map();
  for (const [index, { cells }] of repeated.entries()) {
    for (const cell of cells) primary.set(cell.id, index);
  }
  const excludedIds = new Set(excluded.map(({ id }) => id));
  const rows = all.map(cell => {
    const index = primary.get(cell.id);
    const color = index === undefined ? (glassCategory(cell) ? '#9eacb4' : '#dce1e3')
      : familyColors[index] ?? '#42636b';
    return publish(cell, color, objectRef, {
      corners: cell.corners,
      'facade-area': cell['facade-area'],
      repetitionGroup: index === undefined ? undefined : index + 1,
      repetitionStatus: excludedIds.has(cell.id) ? 'unmeasured' : !glassCategory(cell) ? 'outside glazing scope' :
        index === undefined ? 'unique' : 'repeated',
    });
  });
  const leaders = repeated.slice(0, familyColors.length);
  const entries = leaders.map(({ cells }, i) => ({ color: familyColors[i], values: ['Family ' + (i + 1), number(cells.length)] }));
  const remaining = repeated.slice(familyColors.length);
  if (remaining.length) entries.push({ color: '#42636b', values: ['Other repeated families',
    number(remaining.reduce((sum, family) => sum + family.cells.length, 0))] });
  const measured = glazed.length - excluded.length;
  const familyRepresentatives = new Map(repeated.map(({ cells }, index) => [cells[0].id, index]));
  const outlines = glazed.map(cell => alignedOutline(cell, objectRef, familyRepresentatives.get(cell.id))).filter(Boolean);
  const x = 237;
  const elements = [
    label('repetition-heading', x, 40, 73, 'Panel repetition', { size: 4.1, bold: true }),
    label('repetition-summary', x, 47, 73, number(primary.size) + ' of ' + number(measured) +
      ' measured · ' + number(measured ? primary.size * 100 / measured : 0, 1) + '% repeated'),
    label('repetition-coverage', x, 53, 73, number(repeated.length) + ' families · ' +
      number(measured - primary.size) + ' unique · ' + number(excluded.length) + ' unmeasured'),
    ...table('families', x, 60, [55, 18], ['Glazing families', 'Panels'], entries, 5.5),
    label('overlay-coverage', x, 119, 73, number(outlines.length) + ' outlines aligned at the lower-left corner.',
      { size: 3.2 }),
    label('overlay-key', x, 125, 73, 'Colored outlines mark repeated families.', { size: 3.2 }),
    ...unroll(rows, radialCenter(inputs.source.records)),
  ];
  return { records: [...rows, ...outlines], elements };
}
