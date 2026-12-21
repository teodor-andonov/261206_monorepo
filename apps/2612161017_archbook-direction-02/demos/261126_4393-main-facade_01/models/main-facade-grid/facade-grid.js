import { prepareSheet, subdivideSheet } from './subdivide.js';

const modelId = 'main-facade-grid';
const sourceModelId = 'facade-inputs';
const tau = 2 * Math.PI;
const windowScope = 'comparison-window';
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const subtract = (a, b) => a.map((value, i) => value - b[i]);
const signed = (angle) => angle > Math.PI ? angle - tau : angle;

export function validate({ tolerance }) {
  if (!Number.isFinite(tolerance) || tolerance < 0.001 || tolerance > 1) return 'Set the facade modelling tolerance between 0.001 and 1 mm.';
}

function frame(circle) {
  const origin = circle.arcCenter.toArray();
  const x = subtract(circle.start.toArray(), origin).map((value) => value / circle.radius);
  const y = circle.tangentAt(0).toArray();
  return (point) => {
    const offset = subtract(point, origin);
    return [dot(offset, x), dot(offset, y)];
  };
}

function radialAngle({ record, shape }, project, tolerance) {
  const ends = [shape.start, shape.end].map((point) => project(point.toArray()));
  const [near, far] = ends.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const radius = Math.hypot(...far);
  const gap = Math.abs(near[0] * far[1] - near[1] * far[0]) / radius;
  if (radius <= tolerance || gap > tolerance || dot(near, far) < -tolerance * radius || shape.geomType !== 'line') {
    throw new Error('Ambiguous outward radial ray for source ' + record.id + '.');
  }
  return (Math.atan2(far[1], far[0]) + tau) % tau;
}

function prepare(cad, { records, geometry }, tolerance) {
  const role = (layer) => records.filter((record) => record.layer?.split('::').at(-1) === layer);
  const exact = (record) => {
    const shape = geometry[record.id];
    if (!shape) throw new Error('Missing exact geometry for Rhino source ' + record.id + ' (' + record.layer + ').');
    return { record, shape };
  };
  const circles = role('grid-circle');
  if (circles.length !== 1) throw new Error('Expected one shared grid-circle. Found ' + circles.map(({ id }) => id).join(', ') + '.');
  const { shape: circle } = exact(circles[0]);
  if (!(circle instanceof cad.Edge) || circle.geomType !== 'circle' || !circle.isClosed) {
    throw new Error('Expected a closed circle for source ' + circles[0].id + '.');
  }
  const project = frame(circle);
  const areas = new Map();
  for (const layer of ['base-srf', 'radial-grid', 'division-lines']) {
    for (const record of role(layer)) {
      const area = record['facade-area']?.trim();
      if (!area) throw new Error('Missing facade-area on source ' + record.id + '.');
      if (!areas.has(area)) areas.set(area, { bases: [], radials: [], divisions: [] });
      const group = areas.get(area);
      const item = exact(record);
      if (layer === 'base-srf') group.bases.push(item);
      else {
        if (!(item.shape instanceof cad.Edge || item.shape instanceof cad.Wire)) throw new Error('Expected a curve for source ' + record.id + '.');
        if (layer === 'radial-grid') group.radials.push({ ...item, order: radialAngle(item, project, tolerance), axis: 2 });
        else {
          const sequence = record.sequence;
          if (sequence == null || !String(sequence).trim() || !Number.isFinite(Number(sequence))) {
            throw new Error('Missing or invalid division sequence on source ' + record.id + '.');
          }
          group.divisions.push({ ...item, order: Number(sequence), axis: 1 });
        }
      }
    }
  }
  if (!areas.size) throw new Error('No facade-area sources found.');
  for (const [area, { bases, radials, divisions }] of areas) {
    if (bases.length !== 1 || bases[0].shape.faces?.().length !== 1) {
      throw new Error('Expected one single-face base in area ' + area + '. Sources: ' + bases.map(({ record }) => record.id).join(', '));
    }
    for (const family of [radials, divisions]) family.sort((a, b) => a.order - b.order);
    for (const [i, guide] of radials.entries()) {
      const next = radials[(i + 1) % radials.length];
      if (next !== guide && ((next.order - guide.order + tau) % tau) * circle.radius <= tolerance) {
        throw new Error('Tied radial positions in ' + area + ': ' + guide.record.id + ' and ' + next.record.id + '.');
      }
    }
    for (const [i, guide] of divisions.entries()) {
      if (i && guide.order === divisions[i - 1].order) {
        throw new Error('Tied division sequence in ' + area + ': ' + guide.record.id + ' and ' + divisions[i - 1].record.id + '.');
      }
    }
  }
  return { areas, project, radius: circle.radius };
}

function cutsFor(cad, base, guides, tolerance) {
  const box = base.bbox();
  const min = box.min.toArray();
  const max = box.max.toArray();
  return guides.flatMap(({ record, shape, axis }) => {
    try {
      const bounds = shape.bbox();
      const reach = Math.ceil(Math.max(bounds.max.toArray()[axis] - min[axis], max[axis] - bounds.min.toArray()[axis])) + 10;
      const direction = [0, Number(axis === 1), Number(axis === 2)];
      const cutter = cad.extrude(shape, reach, { direction, both: true });
      try {
        return base.intersectionCurves(cutter).filter((curve) => curve.length > tolerance).map((shape) => ({ id: record.id, shape }));
      } finally { cutter.dispose(); }
    } catch (error) {
      throw new Error('Could not intersect guide ' + record.id + ': ' + error.message, { cause: error });
    }
  });
}

function facePoints(edges) {
  const remaining = new Set(edges);
  const loops = [];
  while (remaining.size) {
    const edge = remaining.values().next().value;
    remaining.delete(edge);
    const [first, second] = edge.ends;
    const loop = [first, second];
    let last = second;
    while (last !== first) {
      const next = [...remaining].find(({ ends }) => ends.includes(last));
      if (!next) {
        const degree = new Map();
        for (const { ends } of edges) for (const end of ends) degree.set(end, (degree.get(end) ?? 0) + 1);
        const odd = [...degree].filter(([, count]) => count % 2);
        throw new Error('Open grid cell boundary at ' + last.point.join(', ') + '. Unpaired junctions: ' +
          odd.map(([end, count]) => end.point.join(', ') + ' (' + count + ')').join('; ') + '.');
      }
      remaining.delete(next);
      last = next.ends.find((end) => end !== last);
      if (last !== first) loop.push(last);
    }
    loops.push(loop);
  }
  return loops;
}

function cellGeometry(cad, edges, loops, tolerance, unwrap) {
  const perimeter = (nodes) => nodes.reduce((sum, { point }, index) =>
    sum + Math.hypot(...subtract(point, nodes[(index + 1) % nodes.length].point)), 0);
  const loop = loops.reduce((outer, nodes) => perimeter(nodes) > perimeter(outer) ? nodes : outer);
  const cross = ([a, b, c], [x, y, z]) => [b * z - c * y, c * x - a * z, a * y - b * x];
  const supportedBy = (node, neighbor) => edges.find(({ ends }) => ends.includes(node) && ends.includes(neighbor))?.supports ?? [];
  const corners = loop.filter((node, index) => {
    const previous = loop.at(index - 1);
    const next = loop[(index + 1) % loop.length];
    const before = subtract(previous.point, node.point);
    const after = subtract(next.point, node.point);
    // A periodic seam can split a curved guide into two edges with different
    // chords. Both pieces still form one logical side of the four-point cell.
    if (dot(before, after) < 0 && supportedBy(node, previous).some((support) => supportedBy(node, next).includes(support))) return false;
    return dot(before, after) >= 0 || Math.hypot(...cross(before, after)) > tolerance * Math.max(Math.hypot(...before), Math.hypot(...after));
  });
  if (loops.length !== 1 || corners.length !== 4) {
    const shape = cad.Polyline(loop.map(({ point }) => point), { close: true });
    const lines = loop.flatMap(({ point }, index) => [...point, ...loop[(index + 1) % loop.length].point]);
    const diagnostic = loops.length === 1 ? 'Irregular facade cell published as a closed outline.'
      : 'Irregular facade cell published as an outer outline. Inner loops are omitted.';
    return { shape, parts: [{ lines: Float32Array.from(lines) }], normals: loop.map(({ normal }) => normal), diagnostic };
  }
  const sideHeights = corners.map(({ uv }, index) => Math.abs(uv[1] - corners[(index + 1) % 4].uv[1]));
  const firstPair = sideHeights[0] + sideHeights[2] <= sideHeights[1] + sideHeights[3] ? 0 : 1;
  const pair = (index) => [corners[index], corners[(index + 1) % 4]];
  const lowerFirst = corners[firstPair].uv[1] + corners[(firstPair + 1) % 4].uv[1] <=
    corners[(firstPair + 2) % 4].uv[1] + corners[(firstPair + 3) % 4].uv[1];
  const bottom = pair(firstPair + (lowerFirst ? 0 : 2));
  if (unwrap(bottom[1].uv[0], bottom[0].uv[0]) < bottom[0].uv[0]) bottom.reverse();
  const [bl, br] = bottom;
  const next = (node, other) => {
    const index = corners.indexOf(node);
    return [corners.at(index - 1), corners[(index + 1) % 4]].find((candidate) => candidate !== other);
  };
  const tr = next(br, bl);
  const tl = next(bl, br);
  const cornersInOrder = [bl, br, tr, tl];
  const shape = cad.nurbsSurface([[bl.point, tl.point], [br.point, tr.point]], null, [1, 1]);
  const positions = [];
  const indices = [];
  const segments = 2;
  for (let j = 0; j <= segments; j++) {
    for (let i = 0; i <= segments; i++) {
      const u = i / segments, v = j / segments;
      positions.push(...bl.point.map((x, axis) => (1 - v) * ((1 - u) * x + u * br.point[axis]) +
        v * ((1 - u) * tl.point[axis] + u * tr.point[axis])));
      if (i < segments && j < segments) {
        const a = j * (segments + 1) + i, b = a + 1, d = a + segments + 1, c = d + 1;
        indices.push(a, b, c, a, c, d);
      }
    }
  }
  const lines = cornersInOrder.flatMap(({ point }, index) => [...point, ...cornersInOrder[(index + 1) % 4].point]);
  return { shape, corners: cornersInOrder.map(({ point }) => point), normals: cornersInOrder.map(({ normal }) => normal),
    parts: [{ positions: Float32Array.from(positions), indices: Uint32Array.from(indices), lines: Float32Array.from(lines), inferEdges: false }] };
}

function recordsFor(cad, area, base, face, group, project, grid, tolerance, scope, objectRef, fileRef) {
  const ref = id => objectRef(modelId, id);
  const sourceRef = id => objectRef(sourceModelId, id);
  const provenance = { file: fileRef('facade-grid.js'), function: 'build' };
  const result = [];
  const layer = area === 'bot' ? 'bottom-cone' : 'top-cone';
  const cellEdges = grid.cells.map(() => []);
  const junctions = new Map();
  const junctionTolerance = tolerance;
  function junction(point) {
    const [x, y, z] = point.map((value) => Math.floor(value / junctionTolerance));
    let nearest;
    let limit = junctionTolerance;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          for (const node of junctions.get([x + dx, y + dy, z + dz].join(',')) ?? []) {
            const distance = Math.hypot(...subtract(point, node.point));
            if (distance <= limit) {
              nearest = node;
              limit = distance;
            }
          }
        }
      }
    }
    if (nearest) return nearest;
    const node = { point, uv: face.uvAt(point), normal: face.normalAt(point).toArray() };
    const key = [x, y, z].join(',');
    if (!junctions.has(key)) junctions.set(key, []);
    junctions.get(key).push(node);
    return node;
  }
  const { radials, divisions } = group;
  const priorities = new Map([...radials, ...divisions].map(({ record }) => [record.id, record.priority]));
  const radialIds = new Set(radials.map(({ record }) => record.id));
  const courses = new Map(divisions.map(({ record }, index) => [record.id, index + 1]));
  const lastCourse = courses.size + 1;
  const edgeRecords = [];
  const ordinals = { cell: 0, 'horizontal-edge': 0, 'vertical-edge': 0 };
  // The comparison window numbers a subset independently of the full grid.
  const prefix = scope ? scope + '/' + area : area;
  const nextId = (type) => prefix + '-' + type + '_' + ordinals[type]++;
  const slots = (n) => Array.from({ length: n }, () => []);
  const round = (value) => Math.round(value * 1e6) / 1e6;

  // The authored base surface is oriented as seen from outside: local X / U
  // points right, local Y / V points up, and local Z is the outward normal.
  // Keep U/V tied to the surface and the complete set of guides in both scopes.
  const at = (u, v) => face.positionAt(u, v).toArray();
  const periodic = Math.hypot(...subtract(at(0, 0.5), at(1, 0.5))) <= tolerance;
  const unwrap = (u, origin) => periodic ? u - Math.round(u - origin) : u;
  const uScale = Math.hypot(...subtract(at(0.501, 0.5), at(0.499, 0.5)));
  const vScale = Math.hypot(...subtract(at(0.5, 0.501), at(0.5, 0.499)));
  const angle = (point) => Math.atan2(...project(point).reverse());
  const uDirection = Math.sign(signed((angle(at(0.51, 0.5)) - angle(at(0.49, 0.5)) + tau) % tau)) || 1;
  const radialAngles = radials.map(({ order }) => (uDirection * order + tau) % tau).sort((a, b) => a - b);
  function gridU(point) {
    const position = (uDirection * angle(point) + tau) % tau;
    const first = radialAngles[0];
    let index = radialAngles.findLastIndex((value) => value <= position);
    if (index < 0) index = radialAngles.length - 1;
    const next = radialAngles[index + 1] ?? first + tau;
    const adjusted = position < first ? position + tau : position;
    const value = index + (adjusted - radialAngles[index]) / (next - radialAngles[index]);
    return round(value) % radialAngles.length;
  }
  function lowerU(values) {
    const origin = values[0];
    const period = radialAngles.length;
    const nearest = values.map((value) => value - Math.round((value - origin) / period) * period);
    return round((Math.min(...nearest) + period) % period);
  }

  for (const [, edge] of grid.edges) {
    const incident = edge.cells.filter((cell) => grid.cells[cell].retained);
    if (!incident.length) continue;
    const boundary = edge.perimeter ? 'perimeter' : incident.length === 2 ? 'interior' : 'scope';
    const priority = Object.fromEntries(edge.sources.filter((source) => priorities.get(source) != null)
      .map((source) => [source, priorities.get(source)]));
    const sources = edge.perimeter ? [base.id, ...edge.sources] : edge.sources;
    const ends = edge.endpoints.map(junction);
    for (const node of ends) node.u ??= gridU(node.point);
    const [first, second] = ends;
    const du = unwrap(second.uv[0], first.uv[0]) - first.uv[0];
    const dv = second.uv[1] - first.uv[1];
    const course = edge.sources.map((source) => courses.get(source)).find(Number.isFinite);
    const horizontal = course !== undefined ||
      (!edge.sources.some((source) => radialIds.has(source)) && Math.abs(du * uScale) >= Math.abs(dv * vScale));
    const type = horizontal ? 'horizontal-edge' : 'vertical-edge';
    const id = nextId(type);
    if (horizontal) {
      const trimCourse = first.uv[1] + second.uv[1] < 1 ? 0 : lastCourse;
      for (const node of ends) {
        if (course !== undefined) node.course = course;
        else if (edge.perimeter && Math.abs(node.uv[1] - Number(trimCourse > 0)) < 1e-5) node.course ??= trimCourse;
      }
    }
    const points = ends.map(({ point }) => point);
    const record = {
      id, name: id, type: type.replace('-', ' '), layer: layer + '::' + type, shape: cad.Line(...points),
      parts: [{ lines: Float32Array.from(points.flat()) }],
      'facade-area': area, assignmentKind: 'edge', boundary, length: Math.hypot(...subtract(...points)), endpoints: points,
      arcLength: edge.arcLength,
      endpointNormals: ends.map(({ normal }) => normal), sourcePriority: priority,
      derivedFrom: sources.map(sourceRef), cells: slots(2),
      provenance,
    };
    const item = { record, sources, ends, supports: edge.supports, horizontal };
    for (const cell of incident) cellEdges[cell].push(item);
    edgeRecords.push(item);
  }

  // On each radial, interpolate trim and seam vertices between known
  // course junctions. Numeric course positions stay ordered through a trim.
  const rails = new Map();
  for (const node of new Set(edgeRecords.flatMap(({ ends }) => ends))) {
    if (node.course === undefined) continue;
    if (!rails.has(node.u)) rails.set(node.u, []);
    rails.get(node.u).push([node.uv[1], node.course]);
  }
  for (const anchors of rails.values()) anchors.sort(([a], [b]) => a - b);
  function localV(node) {
    if (node.course !== undefined) return node.course;
    const position = node.uv[1];
    const anchors = rails.get(node.u) ?? rails.get(Math.round(node.u) % radials.length) ?? [];
    const next = anchors.findIndex(([v]) => v >= position);
    const [lowerV, lowerCourse] = (next < 0 ? anchors.at(-1) : anchors[next - 1]) ?? [0, 0];
    const [upperV, upperCourse] = anchors[next] ?? [1, lastCourse];
    if (upperV === lowerV) return lowerCourse;
    return round(lowerCourse + (upperCourse - lowerCourse) * (position - lowerV) / (upperV - lowerV));
  }

  for (const [index, cell] of grid.cells.entries()) {
    if (!cell.retained) continue;
    const edges = cellEdges[index];
    const loops = facePoints(edges);
    const id = nextId('cell');
    const edgeSlots = slots(4);
    const boundaries = loops.map((loop) => {
      const uv = loop.map(({ uv }) => [unwrap(uv[0], loop[0].uv[0]), uv[1]]);
      const area = uv.reduce((sum, [u, v], i) => {
        const [x, y] = uv[(i + 1) % uv.length];
        return sum + u * y - v * x;
      }, 0);
      return { loop, uv, area };
    }).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
    for (const [loopIndex, { loop, uv, area }] of boundaries.entries()) {
      const direction = (area >= 0 ? 1 : -1) * (loopIndex === 0 ? 1 : -1);
      for (const [i, first] of loop.entries()) {
        const j = (i + 1) % loop.length;
        const second = loop[j];
        const edge = edges.find(({ ends }) => ends.includes(first) && ends.includes(second));
        const [du, dv] = subtract(uv[j], uv[i]);
        const slot = edge.horizontal ? (direction * du >= 0 ? 0 : 2) : (direction * dv >= 0 ? 1 : 3);
        edgeSlots[slot].push(ref(edge.record.id));
        edge.record.cells[slot === 0 || slot === 3 ? 1 : 0].push(ref(id));
      }
    }
    const { shape, parts, corners, normals, diagnostic } = cellGeometry(cad, edges, loops, tolerance, unwrap);
    const sources = [...new Set(edges.flatMap((edge) => edge.sources))].filter((source) => source !== base.id).sort();
    const nodes = boundaries[0].loop;
    result.push({
      id, name: id, type: 'grid cell', layer: layer + '::grid-cell', shape, parts, diagnostic,
      'facade-area': area, assignmentKind: 'cell', u: lowerU(nodes.map(({ u }) => u)),
      v: Math.min(...nodes.map(localV)), sourceSurfaceArea: cell.area,
      ...(!diagnostic && { area: shape.area, corners }), cornerNormals: normals,
      sourcePriority: Object.fromEntries(sources.filter((source) => priorities.get(source) != null).map((source) => [source, priorities.get(source)])),
      edges: edgeSlots, derivedFrom: [base.id, ...sources].map(sourceRef),
      provenance,
    });
  }
  for (const { record, ends } of edgeRecords) {
    record.u = lowerU(ends.map(({ u }) => u));
    record.v = Math.min(...ends.map(localV));
    result.push(record);
  }
  for (const source of grid.dangling) {
    result.push({ id: prefix + '-dangling-' + source, type: 'diagnostic', 'facade-area': area,
      derivedFrom: [sourceRef(source)], diagnostic: 'Ignored a dangling cut from Rhino guide ' + source + ' in area ' + area + '.' });
  }
  return result;
}

function subdivideArea(cad, base, radials, divisions, project, radius, tolerance, include, report) {
  const sectorSize = 24;
  const face = base.faces()[0];
  const guideCuts = new Map();
  for (const cut of cutsFor(cad, base, [...radials, ...divisions], tolerance)) {
    if (!guideCuts.has(cut.id)) guideCuts.set(cut.id, []);
    guideCuts.get(cut.id).push(cut);
  }
  report('Subdividing facade');
  const cuts = (guides) => guides.flatMap(({ record }) => guideCuts.get(record.id) ?? []);
  if (radials.length <= sectorSize) return subdivideSheet(cad, face, cuts([...radials, ...divisions]), tolerance, include);

  // Each pair of neighbouring sectors shares one of the authored radial cuts.
  // Retain only the cells in the sector before detaching faces from the split.
  const cells = [];
  const merged = new Map();
  const dangling = new Set();
  const sheet = prepareSheet(face, tolerance);
  const angleTolerance = tolerance / radius;
  for (let start = 0; start < radials.length; start += sectorSize) {
    report('Finding grid junctions', Math.floor(start / sectorSize) + 1, Math.ceil(radials.length / sectorSize));
    const stop = Math.min(start + sectorSize, radials.length);
    const boundary = radials[stop % radials.length];
    const from = radials[start].order;
    const span = (boundary.order - from + tau) % tau;
    const within = (points) => points.every((point) => {
      const [x, y] = project(point);
      const offset = (Math.atan2(y, x) - from + tau) % tau;
      return offset <= span + angleTolerance || offset >= tau - angleTolerance;
    });
    const guides = [...radials.slice(start, stop), boundary, ...divisions];
    const grid = subdivideSheet(cad, face, cuts(guides), tolerance, (shape) => within(shape) && include(shape), sheet);
    const indices = new Map();
    for (const [index, cell] of grid.cells.entries()) {
      if (!cell.retained) continue;
      indices.set(index, cells.length);
      cells.push(cell);
    }
    for (const [key, edge] of grid.edges) {
      const adjacent = edge.cells.filter((index) => indices.has(index)).map((index) => indices.get(index));
      if (!adjacent.length) continue;
      const existing = merged.get(key);
      if (existing) existing.cells.push(...adjacent);
      else merged.set(key, { ...edge, cells: adjacent });
    }
    for (const id of grid.dangling) dangling.add(id);
  }
  const coverageError = Math.abs(cells.reduce((sum, cell) => sum + cell.area, 0) - sheet.area);
  if (coverageError > tolerance * sheet.perimeter) {
    throw new Error('Sector subdivision changed facade coverage by ' + coverageError + ' mm².');
  }
  const edges = [...merged].sort(([a], [b]) => a.localeCompare(b));
  for (const [, edge] of edges) {
    if (edge.cells.length !== (edge.perimeter ? 1 : 2)) {
      throw new Error('Sector boundary has unexpected incidence for source ' + edge.sources.join(', ') + '.');
    }
  }
  return { cells, edges, dangling: [...dangling].sort(), coverageError };
}

export function build({ cad, inputs, parameters, scope, objectRef, fileRef, report = () => {} }) {
  const { tolerance } = parameters;
  const { areas, project, radius } = prepare(cad, inputs.source, tolerance);
  if (scope && scope !== windowScope) throw new Error('Unknown facade build scope: ' + scope);
  const output = [];
  for (const [area, group] of [...areas].sort(([a], [b]) => a.localeCompare(b))) {
    const { record, shape: base } = group.bases[0];
    const divisions = group.divisions;
    let radials = group.radials;
    let include = () => true;
    if (scope) {
      const ordered = [...radials].sort((a, b) => signed(a.order) - signed(b.order));
      const centre = ordered.reduce((best, guide, index) =>
        Math.abs(signed(guide.order)) < Math.abs(signed(ordered[best].order)) ? index : best, 0);
      const first = Math.max(0, Math.min(centre - 3, ordered.length - 7));
      radials = ordered.slice(first, first + 7);
      if (radials.length < 7) throw new Error('Expected seven radial guides for the evaluation in ' + area + '.');
      const lower = signed(radials[0].order) - tolerance / radius;
      const upper = signed(radials.at(-1).order) + tolerance / radius;
      include = (points) => points.every((point) => {
        const [x, y] = project(point);
        const angle = Math.atan2(y, x);
        return angle >= lower && angle <= upper;
      });
    }
    try {
      report('Intersecting guides · ' + area);
      const grid = subdivideArea(cad, base, radials, divisions, project, radius, tolerance, include, report);
      report('Creating four-point surfaces · ' + area);
      output.push(...recordsFor(cad, area, record, base.faces()[0], group, project, grid, tolerance, scope, objectRef, fileRef));
    } catch (error) {
      throw new Error('Subdivision failed in area ' + area + ' on base ' + record.id + ': ' + error.message, { cause: error });
    }
  }
  return output;
}
