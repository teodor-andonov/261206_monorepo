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

const categories = [
  ['glazing_fao', 'Glazing FAO', '#f0de45'],
  ['glazing_fritted', 'Fritted glazing', '#4c67e8'],
  ['glazing_ground-floor', 'Ground floor glazing', '#62ca8d'],
  ['glazing_ground-doors', 'Glazed doors', '#ed984d'],
  ['glazing_regular', 'Elevated glazing', '#72d8e4'],
  ['glazing_shadow-box', 'Glazed shadow box', '#3385bd'],
  ['mep', 'MEP band', '#df4889'],
  ['cladding_profiled-alum', 'Profiled aluminium', '#a6a6a6'],
  ['unknown', 'Unclassified', neutral],
];

export function build({ inputs, objectRef }) {
  const gridCells = inputs.grid.records.filter(record => record.type === 'grid cell');
  const cells = gridCells.filter(record => !record.tags?.includes('none_canopy-entrance'));
  const totals = new Map(categories.map(([id]) => [id, { count: 0, area: 0 }]));
  const colorByCategory = new Map(categories.map(([id, , color]) => [id, color]));
  let totalArea = 0, missingArea = 0;
  const records = cells.map(cell => {
    const tags = categories.filter(([tag]) => cell.tags?.includes(tag));
    const category = tags.length === 1 ? tags[0][0] : 'unknown';
    const totalsForCategory = totals.get(category);
    totalsForCategory.count++;
    const area = Number.isFinite(cell.sourceSurfaceArea) ? cell.sourceSurfaceArea / 1e6 : undefined;
    if (area === undefined) missingArea++;
    else {
      totalsForCategory.area += area;
      totalArea += area;
    }
    return publish(cell, colorByCategory.get(category), objectRef, { category, panelAreaM2: area });
  });
  const rows = categories.filter(([id]) => id !== 'unknown' || totals.get(id).count).map(([id, title, color]) => {
    const { count, area } = totals.get(id);
    return { values: [title, number(count), number(area, 1), totalArea ? number(100 * area / totalArea, 1) + '%' : '—'], color };
  });
  rows.push({ values: ['Total', number(cells.length), number(totalArea, 1), totalArea ? '100%' : '—'], total: true });
  const elements = table('quantity', 166, 108, [63, 23, 32, 26], ['Panel category', 'Count', 'Area (m²)', 'Share'], rows, 5.45);
  elements.push(label('area-definition', 10, 174, 300,
    'Trimmed façade surface area · ' + number(gridCells.length - cells.length) + ' canopy opening cells excluded.' +
      (missingArea ? ' ' + number(missingArea) + ' panels have no area.' : ''),
    { size: 3.2, color: muted }));
  return { records, elements };
}
