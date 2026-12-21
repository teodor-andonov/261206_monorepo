import { model, records } from '../domain.js';
import { bandIndex, categories, deviationBands, heightBands, priorities } from './analyse.js';
import { familyColors } from './glass.js';

export const controls = [
  model('grid', 'Analysed grid'), model('inputs', 'Rhino inputs'), model('fins', 'Full-facade fin profiles'),
  { key: 'views', label: 'Study Views', type: 'object', objectType: 'View', collection: 'map' },
  { key: 'sheets', label: 'Study Canvases', type: 'object', objectType: 'Canvas', intent: 'write', collection: 'map' },
];

const ink = '#182529', muted = '#4f6269', accent = '#167e6b', neutral = '#a0adb3';
const number = (value, digits = 0) => Number.isFinite(value) ? value.toLocaleString('en-GB', { maximumFractionDigits: digits }) : '—';
const text = (id, x, y, width, value, size = 3, options = {}) =>
  ({ id, type: 'text', x, y, width, height: 12, text: value, size, color: ink, ...options });
const rect = (id, x, y, width, height, color) => ({ id, type: 'rect', x, y, width, height, color });
const line = (id, x, y, x2, y2, stroke = ink, strokeWidth = 0.25) => ({ id, type: 'line', x, y, x2, y2, stroke, strokeWidth });
const path = (id, points, { fill, stroke = ink, strokeWidth = 0.25 } = {}) =>
  ({ id, type: 'path', x: 0, y: 0, points, fill, stroke, strokeWidth, closed: Boolean(fill) });
const view = (id, objectId, x, y, width, height) => ({ id, type: 'view', x, y, width, height, ref: { objectId } });
const note = (id, x, y, width, value, options) => text(id, x, y, width, value, 2.8, { color: muted, ...options });

function page(section, title, description, artwork) {
  return { width: 320, height: 180, items: [
    text('section', 10, 8, 300, section, 3.1, { bold: true, color: accent }),
    text('title', 10, 13, 300, title, 8.8, { bold: true }),
    note('description', 10, 25, 300, description),
    line('header-rule', 10, 33, 310, 33, '#a7b4b6', 0.28),
    ...artwork,
  ] };
}

function schedule(id, x, y, widths, headers, rows, rowHeight = 5.1) {
  const width = widths.reduce((sum, value) => sum + value, 0);
  return [{ values: headers }, ...rows].flatMap(({ values, color, total }, row) => {
    const top = y + row * rowHeight;
    let left = x;
    return [
      rect(id + '-bg-' + row, x, top, width, rowHeight,
        row === 0 || total ? '#e2ebeb' : row % 2 ? '#f2f5f5' : '#ffffff'),
      ...values.flatMap((value, column) => {
        const swatch = column === 0 && color;
        const pad = swatch ? 5 : 1.4;
        const cells = [
          ...(swatch ? [rect(id + '-swatch-' + row, left + 1.3, top + 1.5, 2.5, 2.5, color)] : []),
          text(id + '-' + row + '-' + column, left + pad, top + 1.1, widths[column] - pad - 1.4,
            String(value), 2.65, { align: column ? 'right' : 'left', bold: row === 0 || total }),
        ];
        left += widths[column];
        return cells;
      }),
    ];
  });
}

function quantities(panels) {
  const area = item => (item.sourceSurfaceArea ?? item.area ?? 0) / 1e6;
  const total = panels.reduce((sum, item) => sum + area(item), 0);
  const rows = categories.map(([key, label, color]) => {
    const items = panels.filter(item => item.panelCategory === key);
    const sum = items.reduce((sum, item) => sum + area(item), 0);
    return { color, values: [label, number(items.length), number(sum, 1), total ? number(sum / total * 100, 1) + '%' : '—'] };
  }).filter(row => row.values[1] !== '0');
  return [...rows, { total: true, values: ['Total', number(panels.length), number(total, 1), total ? '100%' : '—'] }];
}

function summary(panels, key, bands) {
  const count = Array(bands.length + 1).fill(0);
  const measured = [];
  for (const item of panels) {
    count[bandIndex(item[key], bands)]++;
    if (Number.isFinite(item[key])) measured.push(item[key]);
  }
  const sorted = measured.sort((a, b) => a - b);
  const middle = (sorted.length - 1) / 2;
  const median = (sorted[Math.floor(middle)] + sorted[Math.ceil(middle)]) / 2;
  const sum = sorted.reduce((total, value) => total + value, 0);
  return {
    legend: [...bands, [null, 'Unmeasured', neutral]].map(([, label, color], index) => ({
      color, values: [label, number(count[index]), number(panels.length ? count[index] / panels.length * 100 : 0, 1) + '%'],
    })),
    statistics: [['Measured', number(sorted.length)], ['Minimum', number(sorted[0], 2) + ' mm'],
      ['Maximum', number(sorted.at(-1), 2) + ' mm'], ['Mean', number(sum / sorted.length, 2) + ' mm'],
      ['Median', number(median, 2) + ' mm']].map(values => ({ values })),
  };
}

function strip(panels, centre, colorKey) {
  const x = 10, y = 145, width = 300, height = 25, gap = 2;
  if (!centre) return [note('strip-unavailable', x, y, width, 'The radial centre is unavailable.')];
  const [cx, cy] = centre;
  const turn = 2 * Math.PI;
  const angle = ([px, py]) => (Math.atan2(px - cx, cy - py) + turn) % turn;
  const cones = ['top', 'bot'].map(cone => {
    const members = panels.filter(item => item['facade-area'] === cone && item.corners?.length === 4);
    const levels = members.flatMap(({ corners }) => corners.map(point => point[2]));
    return { members, min: Math.min(...levels), max: Math.max(...levels) };
  }).filter(({ members }) => members.length);
  const rise = cones.reduce((value, cone) => value + cone.max - cone.min, 0) || 1;
  const scale = (height - gap) / rise;
  const items = [];
  let top = y;
  for (const cone of cones) {
    for (const panel of cone.members) {
      const seam = angle(panel.corners[0]);
      const points = panel.corners.map(point => {
        const wrapped = seam + (angle(point) - seam + turn * 1.5) % turn - turn / 2;
        return [wrapped / turn * width, top + (cone.max - point[2]) * scale];
      });
      const offsets = [0, ...(points.some(([u]) => u < 0) ? [width] : []),
        ...(points.some(([u]) => u > width) ? [-width] : [])];
      for (const [index, offset] of offsets.entries()) {
        items.push(path('panel-' + panel.id + '-' + index,
          points.map(([u, v]) => [x + Math.min(width, Math.max(0, u + offset)), v]),
          { fill: panel[colorKey], stroke: '#283637', strokeWidth: 0.075 }));
      }
    }
    top += (cone.max - cone.min) * scale + gap;
  }
  const omitted = panels.length - cones.reduce((total, cone) => total + cone.members.length, 0);
  items.push(note('strip-caption', x, 173, width, 'Panel unroll · upper cone above lower · angle from south and common elevation scale' +
    (omitted ? ' · ' + number(omitted) + ' panels without four corners omitted' : '')));
  ['S', 'E', 'N', 'W', 'S'].forEach((label, index) => {
    const xx = x + index * width / 4;
    items.push(text('cardinal-' + index, xx - 3, y - 6, 6, label, 3, { bold: true, align: 'center' }),
      line('axis-' + index, xx, y, xx, y + height, ink, 0.26));
  });
  return items;
}

function measurementSheet(title, description, objectId, panels, center, key, colorKey, bands, diagram) {
  const stats = summary(panels, key, bands);
  return page('EWT 01 / FAÇADE ANALYSIS', title, description, [
    view('main', objectId, 8, 39, 191, 93),
    note('main-caption', 10, 131, 166, 'Full façade · perspective'),
    ...diagram,
    ...schedule('bands', 203, 67, [55, 27, 23], ['Range', 'Panels', 'Share'], stats.legend, 4.3),
    ...schedule('stats', 203, 107, [53, 52], ['Statistics', 'Current result'], stats.statistics, 4.3),
    ...strip(panels, center, colorKey),
  ]);
}

function conical(inputs, views) {
  const counts = ['top', 'bot'].map(cone => inputs.filter(item => item.layer?.endsWith('::radial-grid') && item['facade-area'] === cone).length);
  const bay = Array.from({ length: 6 }, (_, index) => [
    rect('bay-' + index, 204 + index * 16, 143, 15.6, 15, '#d7e1e6'),
    text('panel-label-' + index, 204 + index * 16, 148, 15.6, String(index + 1), 3.3, { align: 'center' }),
  ]).flat();
  return page('EWT 01 / DESIGN CONCEPT', 'Conical geometry',
    'Two conical surfaces set the façade geometry. The structural grid provides the reference for the panel divisions.', [
      view('perspective', views.conical, 8, 35, 166, 126),
      view('plan', views['conical-plan'], 181, 35, 128, 98),
      line('upper-leader', 138, 79, 151, 73, muted),
      note('upper-cone', 152, 71, 28, 'Upper cone'),
      line('lower-leader', 143, 110, 153, 116, muted),
      note('lower-cone', 154, 114, 27, 'Lower cone'),
      text('perspective-caption', 10, 161, 150, 'Combined cones and façade bands', 3.4, { bold: true }),
      text('plan-caption', 182, 133, 126, 'Shared radial guides in plan', 3.4, { bold: true }),
      ...bay, line('bay-start', 204, 140, 204, 160, accent, 0.75), line('bay-end', 300, 140, 300, 160, accent, 0.75),
      note('bay-caption', 204, 163, 96, 'Six panel divisions per typical structural bay', { align: 'center' }),
      note('guide-count', 10, 168, 176, 'Rhino radial guides · upper ' + number(counts[0]) + ' · lower ' + number(counts[1])),
    ]);
}

function assembly(views, fins) {
  const types = [
    ['Façade steel beam', 1, 223, 98], ['Mullion', 2, 234, 60], ['Transom', 3, 253, 78],
    ['Glass panel', 4, 93, 73], ['Aluminium cap', 5, 65, 59], ['Shading fin', 6, 100, 96],
    ['Glazed FAO module', 7, 81, 103],
  ];
  const lower = fins.find(item => item.type === 'lower-main-fin' && item.profileAnchor);
  return page('EWT 01 / FAÇADE SYSTEM', 'Curtain wall assembly',
    'Aluminium mullions and transoms support the glazing. External fins shade the curtain wall.', [
      view('exterior', views.detail, 10, 36, 148, 107), view('interior', views['detail-interior'], 162, 36, 148, 107),
      text('exterior-caption', 10, 144, 148, 'Exterior', 3.6, { bold: true }),
      text('interior-caption', 162, 144, 148, 'Interior', 3.6, { bold: true }),
      ...types.flatMap(([label, index, x, y]) => [
        { id: 'badge-' + index, type: 'ellipse', x, y, width: 5.4, height: 5.4, color: ink },
        text('callout-' + index, x, y + 1.15, 5.4, String(index), 3, { color: '#ffffff', align: 'center' }),
        note('tag-' + index, 10 + Math.floor((index - 1) / 3) * 69, 152 + ((index - 1) % 3) * 6, 66, index + '  ' + label),
      ]),
      ...(lower ? [note('lower-fin', 230, 152, 80, 'Lower fin head depth · ' + number(lower.depthTop) + ' mm')] : []),
    ]);
}

function panelization(views) {
  return page('EWT 01 / FAÇADE SYSTEM', 'Panelization',
    'Floor and roof lines, glazing and services zones, and intermediate cuts define the panel courses.', [
      view('west', views['panelization-west'], 10, 38, 146, 48),
      view('perspective', views.panelization, 164, 38, 146, 48),
      note('west-label', 10, 88, 146, 'West elevation'), note('perspective-label', 164, 88, 146, 'Perspective'),
      view('south', views['panelization-south'], 10, 97, 300, 60),
      note('south-label', 10, 158, 140, 'South elevation'),
      ...priorities.flatMap(([, label, color], index) => {
        const x = 10 + index * 103;
        return [line('line-' + index, x, 171, x + 9, 171, color, 0.8), note('priority-' + index, x + 12, 169, 87, label)];
      }),
    ]);
}

function dimensionDiagram(key, limit) {
  const x = 212, y = 39;
  return key === 'heightMm' ? [
    rect('sample', x, y, 17, 21, '#78ab55'),
    line('dimension', x + 22, y, x + 22, y + 21),
    path('arrow-top', [[x + 20, y + 2], [x + 22, y], [x + 24, y + 2]]),
    path('arrow-bottom', [[x + 20, y + 19], [x + 22, y + 21], [x + 24, y + 19]]),
    text('dimension-label', x + 28, y + 8, 65, 'h < ' + number(limit) + ' mm', 4, { bold: true }),
  ] : [
    path('plane', [[x, y], [x + 20, y + 4], [x + 19, y + 23], [x + 2, y + 17]], { fill: '#7eb757' }),
    path('deviation', [[x + 20, y + 4], [x + 24, y + 21], [x + 19, y + 23]], { stroke: muted }),
    text('dimension-label', x + 31, y + 10, 65, 'd < ' + number(limit) + ' mm', 4, { bold: true }),
  ];
}

function glassSheet(views, panels, center) {
  const glazing = panels.filter(item => item.isGlass);
  const counts = new Map();
  for (const item of glazing.filter(item => item.glassFamily)) {
    if (!counts.has(item.glassFamily)) counts.set(item.glassFamily, []);
    counts.get(item.glassFamily).push(item);
  }
  const groups = [...counts.values()].sort((a, b) => b.length - a.length);
  const recurring = groups.filter(group => group.length > 1);
  const repeated = recurring.reduce((count, group) => count + group.length, 0);
  const onlyOne = groups.length - recurring.length;
  const measured = onlyOne + repeated;
  const types = recurring.slice(0, familyColors.length).map(([first, ...rest]) => {
    const { corners, glassColor, glassFamily } = first;
    const [origin, second, , fourth] = corners;
    const bottom = second.map((value, index) => value - origin[index]);
    const length = Math.hypot(...bottom);
    const axis = bottom.map(value => value / length);
    const local = corners.map(point => {
      const delta = point.map((value, index) => value - origin[index]);
      const x = delta.reduce((sum, value, index) => sum + value * axis[index], 0);
      return [x, Math.sqrt(Math.max(0, delta.reduce((sum, value) => sum + value ** 2, 0) - x ** 2))];
    });
    return { count: rest.length + 1, glassFamily, glassColor, local, length,
      height: Math.hypot(...fourth.map((value, index) => value - origin[index])) };
  });
  const scale = 55 / Math.max(1, ...types.flatMap(type => type.local.flatMap(point => point.map(Math.abs))));
  return page('EWT 01 / FAÇADE ANALYSIS', 'Glass panel repetition',
    'Panels are compared within each glazing category using corresponding edges, diagonals and corner angles. Tolerances are 3 mm and 0.1°.', [
      view('perspective', views.glass, 8, 39, 167, 92), note('perspective-caption', 10, 130, 157, 'Full façade · perspective'),
      ...types.map(({ glassFamily, local, glassColor }) => path('outline-' + glassFamily,
        [...local, local[0]].map(([x, y]) => [179 + x * scale, 110 - y * scale]), { stroke: glassColor, strokeWidth: 0.34 })),
      note('aligned', 172, 115, 52, 'Aligned family outlines'),
      text('family-heading', 227, 42, 83, number(repeated) + ' repeated panels', 4, { bold: true }),
      note('family-coverage', 227, 48, 83, number(recurring.length) + ' families · ' + number(onlyOne) + ' single panels'),
      note('family-measured', 227, 53, 83, number(measured) + ' of ' + number(glazing.length) + ' glazed panels measured'),
      ...schedule('family', 227, 59, [20, 17, 23, 23], ['Family', 'Count', 'Base mm', 'Side mm'],
        types.map(({ glassFamily, glassColor, count, length, height }) =>
          ({ color: glassColor, values: [String(glassFamily), number(count), number(length), number(height)] })), 5.5),
      ...strip(panels, center, 'glassColor'),
    ]);
}

function finSheet(views, profiles) {
  const order = ['lower-main-fin', 'rounded-canopy-fin', 'upper-main-fin'];
  const families = order.map(type => profiles.filter(item => item.type === type && item.profileAnchor));
  const samples = families.map(family => family.toSorted((a, b) => a.nominalProfileArea - b.nominalProfileArea)
    [Math.floor(family.length / 2)]);
  const scale = 62 / Math.max(1, ...samples.filter(Boolean).flatMap(sample =>
    sample.profileOutlines.flatMap(outline => outline.map(([, z]) => Math.abs(z)))));
  const types = ['A · Lower full height', 'B · Rounded lower', 'C · Upper roof'];
  const area = fins => fins.reduce((sum, fin) => sum + fin.nominalProfileArea, 0) / 1e6;
  const total = families.reduce((sum, fins) => sum + area(fins), 0);
  const rows = families.map((fins, index) => {
    const exemplar = samples[index];
    const anchor = fins.map(fin => fin.profileAnchor);
    const pitches = anchor.map((point, index) => Math.min(...anchor.filter((_, i) => i !== index)
      .map(other => Math.hypot(point[0] - other[0], point[1] - other[1]) / 1000))).filter(Number.isFinite);
    const range = pitches.length ? number(Math.min(...pitches), 1) + '–' + number(Math.max(...pitches), 1) : '—';
    return { color: exemplar?.color, values: [types[index], number(fins.length), range, number(area(fins), 1),
      total ? number(100 * area(fins) / total, 1) + '%' : '—'] };
  });
  return page('EWT 01 / FAÇADE QUANTITIES', 'Fin depth and spacing',
    'Three shading-fin families follow the lower and upper cones. The overview shows nominal fin profiles across the façade.', [
      view('distribution', views.fins, 9, 43, 171, 105),
      note('distribution-caption', 10, 151, 157, 'Full façade · nominal profiles'),
      ...samples.flatMap((sample, index) => {
        if (!sample) return [];
        const x = 197 + index * 41;
        return [
          ...sample.profileOutlines.map((outline, region) => path('profile-' + index + '-' + region,
            outline.map(([u, z]) => [x + u * scale, 51 - z * scale]), { fill: sample.color, strokeWidth: 0.16 })),
          note('profile-label-' + index, x - 12, 118, 41, types[index]),
          note('depth-' + index, x - 12, 123, 41, number(sample.depthBottom) + ' / ' + number(sample.depthTop) + ' mm'),
        ];
      }),
      ...schedule('fin', 173, 131, [44, 17, 24, 25, 26], ['Family', 'Count', 'Pitch m', 'Area m²', 'Share'], [
        ...rows, { total: true, values: ['Total', number(families.flat().length), '—', number(total, 1), total ? '100%' : '—'] },
      ], 6),
      note('method', 173, 163, 137, 'Profile depths are shown at base and head. Area measures one planar face.'),
      note('pitch-method', 173, 169, 137, 'Pitch is the nearest same-family spacing in plan.' +
        (profiles.some(item => item.diagnostic) ? ' ' + number(profiles.filter(item => item.diagnostic).length) + ' profiles failed.' : '')),
    ]);
}

export function run({ input, config }) {
  const grid = records(input[config.grid], config.grid);
  const inputs = records(input[config.inputs], config.inputs);
  const fins = records(input[config.fins], config.fins);
  const panels = grid.filter(item => item.isPanel);
  const center = inputs.find(item => item.radialCentre)?.radialCentre;
  const heightLimit = panels[0]?.heightReviewLimit ?? 4880;
  const deviationLimit = panels[0]?.deviationReviewLimit ?? 5;
  const views = config.views;
  const sheets = {
    conical: conical(inputs, views),
    detail: assembly(views, fins),
    panelization: panelization(views),
    quantities: page('EWT 01 / FAÇADE QUANTITIES', 'Glazing and cladding',
      'Areas use the trimmed conical panel surfaces. Canopy openings are excluded.', [
        view('south', views['quantities-south'], 10, 36, 300, 64),
        note('south-label', 10, 101, 300, 'South elevation'),
        view('perspective', views.quantities, 10, 108, 148, 57),
        note('perspective-label', 10, 167, 140, 'Perspective'),
        ...schedule('quantity', 165, 109, [63, 24, 32, 26], ['Panel category', 'Count', 'Area m²', 'Share'], quantities(panels), 5.4),
      ]),
    height: measurementSheet('Maximum panel height', 'Height is the greater of the two native vertical side lengths.',
      views.height, panels, center, 'heightMm', 'heightColor', heightBands(heightLimit), dimensionDiagram('heightMm', heightLimit)),
    planarity: measurementSheet('Panel planarity', 'Deviation is measured from the fourth corner to the plane through the other three.',
      views.planarity, panels, center, 'deviationMm', 'deviationColor', deviationBands(deviationLimit),
      dimensionDiagram('deviationMm', deviationLimit)),
    glass: glassSheet(views, panels, center),
    fins: finSheet(views, fins),
    colors: page('EWT 01 / FAÇADE SYSTEM', 'Object type colours',
      'The conical grid and local curtain wall assembly use the material colours assigned by each Model.', [
        view('grid', views['colors-grid'], 10, 37, 148, 126), view('assembly', views.colors, 162, 37, 148, 126),
        text('grid-caption', 10, 166, 148, 'Conical grid', 3.4, { bold: true }),
        text('assembly-caption', 162, 166, 148, 'Detail assembly', 3.4, { bold: true }),
      ]),
  };
  return Object.fromEntries(Object.entries(config.sheets).map(([key, id]) => [id, sheets[key]]));
}
