const ink = '#111111';
const number = (value, digits = 0) => new Intl.NumberFormat('en-GB', { maximumFractionDigits: digits }).format(value);

const label = (id, x, y, width, text, options = {}) => ({
  id, name: id, type: 'text', x, y, width, height: 7, text,
  size: 3.2, color: ink, ...options,
});

function publish(record, color, objectRef, fields = {}) {
  return { id: record.id, name: record.name, type: record.type, color, parts: record.parts,
    u: record.u, v: record.v, source: objectRef(record.modelId, record.id), ...fields };
}

const components = [
  { type: 'beam', name: 'Façade steel beam', color: '#53565a', view: 'interior', focus: [0.52, 0.71] },
  { type: 'mullion', name: 'Mullion', color: '#777e83', view: 'interior', focus: [0.62, 0.37] },
  { type: 'transom', name: 'Transom', color: '#707980', view: 'interior', focus: [0.39, 0.48] },
  { type: 'grid cell', name: 'Glazing', color: '#9cb1c0', view: 'exterior', focus: [0.57, 0.35] },
  { type: 'glazing-cap', name: 'Aluminium cap', color: '#a9aeb0', view: 'exterior', focus: [0.36, 0.58] },
  { type: 'lower-main-fin', name: 'Shading fin', color: '#b8babc', view: 'exterior', focus: [0.72, 0.66] },
];

function detailCenter(record) {
  const lows = [Infinity, Infinity, Infinity];
  const highs = [-Infinity, -Infinity, -Infinity];
  for (const part of record.parts ?? []) {
    const points = part.positions ?? part.lines;
    if (!points?.length) continue;
    for (let i = 0; i < points.length; i += 3) {
      for (let axis = 0; axis < 3; axis++) {
        lows[axis] = Math.min(lows[axis], points[i + axis]);
        highs[axis] = Math.max(highs[axis], points[i + axis]);
      }
    }
  }
  const center = lows.map((low, axis) => (low + highs[axis]) / 2);
  if (center.every(Number.isFinite)) return center;
}

const dot = (a, b) => a.reduce((sum, coordinate, index) => sum + coordinate * b[index], 0);
const sub = (a, b) => a.map((coordinate, index) => coordinate - b[index]);
const cross = ([x, y, z], [i, j, k]) => [y * k - z * j, z * i - x * k, x * j - y * i];
const unit = v => v.map(coordinate => coordinate / Math.hypot(...v));

function screenPosition(point, { camera, rect }) {
  const forward = unit(sub(camera.target, camera.position));
  const right = unit(cross(forward, camera.up));
  const up = cross(right, forward);
  const fromEye = sub(point, camera.position);
  const depth = dot(fromEye, forward);
  const height = 2 * depth * Math.tan(camera.fov * Math.PI / 360);
  const width = height * rect.width / rect.height;
  return [0.5 + dot(fromEye, right) / width, 0.5 - dot(fromEye, up) / height];
}

function badge(id, x, y, value) {
  const diameter = 4.8;
  return [
    { id, name: 'Component ' + value, type: 'ellipse', x, y, width: diameter, height: diameter, color: '#111111', zIndex: 2 },
    label(id + '-number', x, y, diameter, String(value),
      { height: diameter, size: 3.1, color: '#ffffff', align: 'center', verticalAlign: 'middle', bold: true, zIndex: 3 }),
  ];
}

const lower = record => record['facade-area'] === 'bot';

function sectionFins(details, period, bayCount, direction) {
  const offset = (u, origin) => ((u - origin) % period + period) % period;
  const fins = details.filter(record => lower(record) && record.type === 'lower-main-fin' &&
    record.profileAnchor && Number.isInteger(record.u));
  const byBay = new Map(fins.map(record => [record.u, record]));
  const pairs = fins.flatMap(start => {
    const end = byBay.get((start.u + bayCount) % period);
    if (!end) return [];
    const heading = unit(start.profileAnchor.slice(0, 2).map((value, axis) => value + end.profileAnchor[axis]));
    return [{ start, end, score: dot(heading, direction) }];
  }).sort((a, b) => b.score - a.score);
  if (!pairs.length) throw new Error('No lower cone span of ' + bayCount + ' bays has main fins at both ends.');
  const { start, end } = pairs[0];
  return { start, end, distance: u => offset(u, start.u) };
}

function finHead(fin, records) {
  const outward = unit(fin.profileAnchor.slice(0, 2));
  let best, distance = -Infinity;
  for (const record of records) {
    if (record.finAssemblyId !== fin.finAssemblyId) continue;
    for (const part of record.parts ?? []) {
      const points = part.positions ?? part.lines;
      if (!points) continue;
      for (let i = 0; i < points.length; i += 3) {
        if (points[i + 2] < fin.profileAnchor[2]) continue;
        const point = [points[i], points[i + 1], points[i + 2]];
        const reach = dot(point.slice(0, 2), outward);
        if (reach <= distance) continue;
        best = point;
        distance = reach;
      }
    }
  }
  return best ?? fin.profileAnchor;
}

export function build({ inputs, objectRef, parameters }) {
  const grid = inputs.grid.records.filter(lower);
  const glazing = grid.filter(record =>
    record.type === 'grid cell' && record.tags?.some(tag => tag.startsWith('glazing_')));
  const edges = new Map(grid.filter(record => record.assignmentKind === 'edge')
    .map(record => [objectRef(record.modelId, record.id).$ref, record.type]));
  const details = inputs.details.records.filter(lower);
  const period = inputs.source.records.filter(record => lower(record) && record.layer?.split('::').at(-1) === 'radial-grid').length;
  const { bayCount, direction } = parameters;
  const section = sectionFins(details, period, bayCount, direction);
  const colors = new Map(components.map(({ type, color }) => [type, color]));
  const visible = [...details, ...glazing].flatMap(record => {
    if (!colors.has(record.type) || !Number.isFinite(record.u)) return [];
    const distance = section.distance(record.u);
    const side = record.type === 'lower-main-fin' || edges.get(record.derivedFrom?.[0]?.$ref) === 'vertical edge';
    if (distance >= bayCount && !(side && distance === bayCount)) return [];
    const center = detailCenter(record);
    return center ? [{ record, center }] : [];
  });
  const records = visible.map(({ record }) => publish(record, colors.get(record.type), objectRef));
  // Callouts are placed on the saved composition. Its camera and paper rects
  // are also passed as computation parameters so the anchors follow the Model.
  const views = new Map(parameters.calloutViews.map(view => [view.id, view]));
  const elements = components.flatMap(({ type, name, view: id, focus }, i) => {
    const index = i + 1;
    const x = 10 + i % 3 * 62;
    const y = 158 + Math.floor(i / 3) * 8;
    const pageKey = [...badge('key-' + index, x, y, index), label('key-name-' + index, x + 6.5, y + 0.7, 54, name)];
    const view = views.get(id);
    const candidates = visible.filter(({ record }) => record.type === type)
      .map(({ center }) => screenPosition(center, view))
      .filter(([u, v]) => u > 0.08 && u < 0.92 && v > 0.08 && v < 0.92)
      .sort((a, b) => Math.hypot(...sub(a, focus)) - Math.hypot(...sub(b, focus)));
    if (!candidates.length) return pageKey;
    const [[u, v]] = candidates;
    const { rect } = view;
    return [...pageKey, ...badge('callout-' + index,
      rect.x + u * rect.width - 2.4, rect.y + v * rect.height - 2.4, index)];
  });
  const exterior = views.get('exterior');
  const heads = [section.start, section.end].map(fin => ({
    fin, position: screenPosition(finHead(fin, details), exterior),
  })).sort((a, b) => b.position[0] - a.position[0]);
  const [{ fin, position: [u, v] }] = heads;
  const x = exterior.rect.x + exterior.rect.width * u;
  const y = exterior.rect.y + exterior.rect.height * v;
  const noteX = 130;
  const noteY = Math.max(45, y + 1);
  if (u > 0 && u < 1 && v > 0 && v < 1) {
    const left = Math.min(x, noteX - 5) - 0.5;
    const top = Math.min(y, noteY) - 0.5;
    elements.push({ id: 'head-depth-leader', name: 'Lower main fin head leader', type: 'path',
      x: left, y: top, width: Math.max(x, noteX) - left + 0.5, height: Math.max(y, noteY + 2) - top + 0.5,
      zIndex: 1, d: 'M' + (x - left) + ',' + (y - top) + 'L' + (noteX - 5 - left) + ',' + (noteY + 2 - top)
        + 'H' + (noteX - 1 - left), color: 'none', stroke: ink, strokeWidth: 0.22 });
  }
  elements.push(
    label('head-depth', noteX, noteY, 40, 'Lower main fin\nHead projection ' + number(fin.depthTop, 1) + ' mm',
      { height: 11, size: 2.8, zIndex: 2 }),
    label('bay-scope', 201, 158, 105, bayCount + ' façade bays between the outer fins'),
  );
  return { records, elements };
}
