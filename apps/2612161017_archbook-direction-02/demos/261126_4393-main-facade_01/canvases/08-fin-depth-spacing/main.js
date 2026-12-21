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

const families = [
  ['lower-main-fin', 'Lower main', '#247277'],
  ['rounded-canopy-fin', 'Rounded canopy', '#b47736'],
  ['upper-main-fin', 'Upper roof', '#49699c'],
  ['upper-small-fin', 'Upper small', '#8d658d'],
];

const angle = ([x, y]) => Math.atan2(y, x);
const planDistance = ([x, y], [u, v]) => Math.hypot(x - u, y - v);
const range = (values, factor = 1) => {
  if (!values.length) return '—';
  const low = Math.min(...values) / factor, high = Math.max(...values) / factor;
  return number(low, 1) + (Math.abs(high - low) >= 0.05 ? '–' + number(high, 1) : '');
};

function pitches(assemblies) {
  if (assemblies.length < 2) return [];
  const sorted = assemblies.toSorted((a, b) => angle(a.profileAnchor) - angle(b.profileAnchor));
  // The closest of the two angular neighbours avoids treating an opening as a pitch.
  return sorted.map((fin, i) => Math.min(
    planDistance(fin.profileAnchor, sorted.at(i - 1).profileAnchor),
    planDistance(fin.profileAnchor, sorted[(i + 1) % sorted.length].profileAnchor)));
}

function profileDrawing(outlines, panels, id, x, scale, color) {
  const points = outlines.flat();
  const x0 = Math.min(...points.map(([u]) => u));
  const y0 = Math.min(...points.map(([, v]) => v));
  const draw = polygons => polygons.map(outline => outline.map(([u, v], i) =>
    (i ? 'L' : 'M') + (1 + (u - x0) * scale).toFixed(3) + ',' + (47 - (v - y0) * scale).toFixed(3)).join('') + 'Z').join('');
  return [
    path(id, x, 44, 35, 48, draw(outlines), color, '#111111', 0.22),
    ...(panels.length ? [path(id + '-divisions', x, 44, 35, 48, draw(panels), 'none', '#111111', 0.18)] : []),
  ];
}

export function build({ inputs, objectRef }) {
  const colors = new Map(families.map(([type, , color]) => [type, color]));
  const parts = inputs.details.records.filter(record => colors.has(record.type));
  const records = parts.map(part => publish(part, colors.get(part.type), objectRef,
    { finAssemblyId: part.finAssemblyId, nominalProfileArea: part.nominalProfileArea }));
  const rows = families.map(([type, title, color]) => {
    const fins = parts.filter(part => part.type === type && Array.isArray(part.profileOutlines));
    const example = fins.toSorted((a, b) => a.finAssemblyId.localeCompare(b.finAssemblyId, 'en-GB', { numeric: true }))[0];
    const area = fins.reduce((sum, fin) => sum + fin.nominalProfileArea, 0) / 1e6;
    return { title, color, fins, example, area, spacing: range(pitches(fins), 1000),
      depth: range(fins.flatMap(fin => [fin.depthBottom, fin.depthTop]).filter(Number.isFinite)) };
  });
  const maxHeight = Math.max(1, ...rows.flatMap(({ example }) => {
    if (!example) return [];
    const z = example.profileOutlines.flat().map(([, v]) => v);
    const x = example.profileOutlines.flat().map(([u]) => u);
    return [Math.max(...z) - Math.min(...z), (Math.max(...x) - Math.min(...x)) * 1.45];
  }));
  const elements = [
    label('profile-heading', 158, 38, 152, 'Fin profiles and panel divisions', { size: 4.1, bold: true }),
    label('fin-overview-caption', 10, 131, 142, 'Fin assembly locations', { color: muted }),
  ];
  for (const [index, { title, color, example }] of rows.entries()) {
    const x = 158 + index * 38;
    if (example) {
      const panels = parts.filter(part => part.finAssemblyId === example.finAssemblyId && part.panelOutline)
        .map(({ panelOutline }) => panelOutline);
      elements.push(...profileDrawing(example.profileOutlines, panels, 'profile-' + index, x, 45 / maxHeight, color));
    }
    elements.push(label('profile-name-' + index, x, 94, 36, title, { size: 3.2, bold: true }));
    if (example) elements.push(label('profile-depth-' + index, x, 100, 37,
      number(example.depthBottom) + ' / ' + number(example.depthTop) + ' mm', { size: 3.2, color: muted }));
  }
  const total = rows.reduce((sum, row) => sum + row.area, 0);
  const schedule = rows.map(({ title, color, fins, area, depth, spacing }) => ({
    color, values: [title, number(fins.length), depth, spacing, number(area, 1), total ? number(100 * area / total, 1) + '%' : '—'],
  }));
  schedule.push({ values: ['Total', number(rows.reduce((sum, row) => sum + row.fins.length, 0)), '—', '—',
    number(total, 1), total ? '100%' : '—'], total: true });
  const failed = new Set(inputs.details.records.filter(record => record.type === 'diagnostic' && record.finAssemblyId)
    .map(record => record.finAssemblyId)).size;
  elements.push(
    ...table('fin-schedule', 158, 109, [33, 14, 32, 31, 23, 19], ['Family', 'Count', 'Depth (mm)', 'Pitch (m)', 'Area (m²)', 'Share'], schedule, 6.8),
    label('fin-area-method', 158, 153, 152, 'Area is measured once on the planar fin profile.', { size: 3.2, color: muted }),
    label('fin-pitch-method', 158, 159, 152, 'Pitch is the nearest same-family fin spacing in plan.', { size: 3.2, color: muted }),
    label('fin-depth-method', 158, 165, 152, 'Profile labels give base / head projection.', { size: 3.2, color: muted }),
  );
  if (failed) elements.push(label('fin-unbuilt', 158, 171, 152,
    number(failed) + ' fin assemblies could not be built.', { size: 3.2, color: muted }));
  return { records, elements };
}
