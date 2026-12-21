const areaOf = record => record['facade-area'];
const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
const interpolate = (a, b, t) => a.map((value, i) => value + (b[i] - value) * t);

function validVector(vector) {
  return vector?.length === 3 && vector.every(Number.isFinite);
}

export function hasTag(record, tag) {
  return record.tags?.includes(tag);
}

export function verticalEdges(records, area) {
  return records.filter((record) => record.type === 'vertical edge' && areaOf(record) === area);
}

function groupBy(records, keyOf) {
  const groups = new Map();
  for (const record of records) {
    const key = keyOf(record);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(record);
  }
  return groups.values();
}

function guide(source, points, normals, tolerance, links) {
  if (points?.length !== 2 || !points.every(validVector) ||
      normals?.length !== 2 || !normals.every(validVector)) {
    throw new Error('The source needs two guide points with paired normals.');
  }
  const order = points[0][2] <= points[1][2] ? [0, 1] : [1, 0];
  const [bottom, top] = order.map((i) => ({ point: points[i], normal: normals[i], link: links?.[i] }));
  if (top.point[2] - bottom.point[2] <= tolerance || (links && order[0] !== 0)) {
    throw new Error('The guide must rise from bottom to top.');
  }
  return { source, bottom, top };
}

function traceGroup(segments, tolerance) {
  const successor = new Map();
  const predecessors = new Set();
  for (const current of segments) {
    const matches = segments.filter((next) => current !== next &&
      current.top.link === next.bottom.link && distance(current.top.point, next.bottom.point) <= tolerance);
    const [next] = matches;
    if (matches.length > 1 || predecessors.has(next)) throw new Error('The guide branches at a grid junction.');
    if (next) {
      successor.set(current, next);
      predecessors.add(next);
    }
  }
  return segments.filter((segment) => !predecessors.has(segment)).map((root) => {
    const sources = [root.source];
    const nodes = [root.bottom, root.top];
    for (let next = successor.get(root); next; next = successor.get(next)) {
      sources.push(next.source);
      nodes.push(next.top);
    }
    return { sources, nodes };
  });
}

function trace(records, makeGuide, tolerance, slot) {
  const segments = [];
  const results = [];
  for (const record of records) {
    try {
      segments.push(makeGuide(record));
    } catch (error) {
      results.push({ sources: [record], slot, error });
    }
  }
  try {
    return results.concat(traceGroup(segments, tolerance).map((run) => ({ ...run, slot })));
  } catch (error) {
    return results.concat({ sources: segments.map(({ source }) => source), slot, error });
  }
}

export function edgeRuns(edges, tolerance) {
  return Array.from(groupBy(edges, ({ u }) => u)).flatMap((group) =>
    trace(group, (edge) => guide(edge, edge.endpoints, edge.endpointNormals, tolerance), tolerance));
}

function boundaryKey(links) {
  return JSON.stringify(links.map(ref => ref.elementId).sort());
}

export function interiorRuns(cells, count, tolerance) {
  return Array.from(groupBy(cells, ({ u }) => u)).flatMap((group) =>
    Array.from({ length: count }, (_, index) => {
      const slot = index + 1;
      const t = slot / (count + 1);
      return trace(group, (cell) => {
        const { corners, cornerNormals } = cell;
        const [bottom, , top] = cell.edges;
        const pairs = [[0, 1], [3, 2]];
        const at = (values) => pairs.map(([a, b]) => interpolate(values[a], values[b], t));
        return guide(cell, at(corners), at(cornerNormals), tolerance, [boundaryKey(bottom), boundaryKey(top)]);
      }, tolerance, slot);
    }).flat());
}
