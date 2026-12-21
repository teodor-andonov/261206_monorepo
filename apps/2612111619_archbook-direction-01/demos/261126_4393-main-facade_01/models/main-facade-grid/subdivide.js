const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));


function bounds(edge) {
  const box = edge.bbox();
  return [box.min.toArray(), box.max.toArray()];
}

function overlaps([min, max], [otherMin, otherMax], tolerance) {
  return min.every((value, i) => value <= otherMax[i] + tolerance && max[i] >= otherMin[i] - tolerance);
}

function contains([min, max], point, tolerance) {
  return point.every((value, i) => value >= min[i] - tolerance && value <= max[i] + tolerance);
}

export function prepareSheet(face, tolerance) {
  const boundary = face.edges().map((shape, index) => ({ shape, box: bounds(shape), support: 'trim-' + index }));
  let parameterSides;
  const seamPoints = new Map();
  return {
    boundary, area: face.area, perimeter: boundary.reduce((length, edge) => length + edge.shape.length, 0),
    cutData: new WeakMap(),
    onPeriodicSeam(points) {
      parameterSides ??= ['u', 'v'].map((axis) => [0, 1].map((t) => face.iso({ [axis]: t })
        .map((shape) => ({ shape, box: bounds(shape) }))));
      const classifications = points.map((point) => {
        const key = point.join(',');
        if (!seamPoints.has(key)) {
          seamPoints.set(key, parameterSides.map((sides) => sides.every((curves) => curves.some(({ shape, box }) =>
            contains(box, point, tolerance) && shape.distanceTo(point) <= tolerance))));
        }
        return seamPoints.get(key);
      });
      return parameterSides.some((_, index) => classifications.every((axes) => axes[index]));
    },
  };
}

// Contract all physical trims to a boundary vertex. A bridge in this graph
// neither returns to a trim nor closes a loop, so it cannot bound a cell.
function pruneCuts(cuts, { boundary, cutData }, tolerance) {
  const vertices = [];
  const buckets = new Map();
  const retained = cuts.map(() => []);
  const links = [];
  function vertex(point) {
    const coordinates = point.map((value) => Math.floor(value / tolerance));
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const key = [coordinates[0] + x, coordinates[1] + y, coordinates[2] + z].join(',');
          const match = buckets.get(key)?.find((entry) => distance(point, entry.point) <= tolerance);
          if (match) return match;
        }
      }
    }
    const entry = { point, links: [], visited: 0 };
    const key = coordinates.join(',');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(entry);
    vertices.push(entry);
    return entry;
  }

  const anchor = { links: [], visited: 0 };
  const data = cuts.map(({ shape }) => {
    if (!cutData.has(shape)) {
      const box = bounds(shape);
      const boundaryStations = boundary.flatMap((trim) => overlaps(box, trim.box, tolerance)
        ? shape.intersectionParams(trim.shape, { tolerance }) : []);
      cutData.set(shape, { box, boundaryStations, pairs: new WeakMap(), length: shape.length });
    }
    return cutData.get(shape);
  });
  const stations = data.map(({ boundaryStations }) => [0, 1, ...boundaryStations]);
  for (const [i, { shape }] of cuts.entries()) {
    for (let j = 0; j < i; j++) {
      if (!overlaps(data[i].box, data[j].box, tolerance)) continue;
      const other = cuts[j].shape;
      let crossings = data[i].pairs.get(other);
      if (!crossings) {
        crossings = shape.intersections(other, { tolerance }).map((point) =>
          [shape.paramAtPoint(point), other.paramAtPoint(point)]);
        data[i].pairs.set(other, crossings);
      }
      for (const [first, second] of crossings) {
        stations[i].push(first);
        stations[j].push(second);
      }
    }
  }

  for (const [i, { shape }] of cuts.entries()) {
    const fractions = stations[i].sort((a, b) => a - b);
    const unique = [0];
    const { length } = data[i];
    for (const t of fractions) {
      if ((t - unique.at(-1)) * length > tolerance && (1 - t) * length > tolerance) unique.push(t);
    }
    unique.push(1);
    const nodes = unique.map((t) => {
      const point = shape.pointAt(t).toArray();
      return boundary.some((trim) => contains(trim.box, point, tolerance) && trim.shape.distanceTo(point) <= tolerance)
        ? anchor : vertex(point);
    });
    for (let j = 1; j < nodes.length; j++) {
      const a = nodes[j - 1];
      const b = nodes[j];
      const link = { a, b, i, start: unique[j - 1], end: unique[j], bridge: false };
      links.push(link);
      a.links.push(link);
      b.links.push(link);
    }
  }

  let visited = 0;
  for (const entry of [anchor, ...vertices]) {
    if (entry.visited) continue;
    entry.visited = ++visited;
    const stack = [{ node: entry, incoming: null, cursor: 0, low: entry.visited }];
    while (stack.length) {
      const current = stack.at(-1);
      const { node, incoming } = current;
      if (current.cursor === node.links.length) {
        stack.pop();
        if (incoming) {
          const parent = stack.at(-1);
          incoming.bridge = current.low > parent.node.visited;
          parent.low = Math.min(parent.low, current.low);
        }
        continue;
      }
      const link = node.links[current.cursor++];
      if (link !== incoming) {
        const next = link.a === node ? link.b : link.a;
        if (next.visited) current.low = Math.min(current.low, next.visited);
        else {
          next.visited = ++visited;
          stack.push({ node: next, incoming: link, cursor: 0, low: next.visited });
        }
      }
    }
  }

  const dangling = new Set();
  for (const { i, start, end, bridge } of links) {
    if (bridge) dangling.add(cuts[i].id);
    else retained[i].push([start, end]);
  }
  const effective = cuts.flatMap((cut, i) => {
    const stretches = [];
    for (const [start, end] of retained[i].sort(([a], [b]) => a - b)) {
      const previous = stretches.at(-1);
      if (previous?.[1] === start) previous[1] = end;
      else stretches.push([start, end]);
    }
    return stretches.map(([start, end]) => start === 0 && end === 1
      ? cut : { ...cut, shape: cut.shape.trim(start, end) });
  });
  return { effective, dangling: [...dangling].sort() };
}

function pointKey(point, tolerance) {
  return point.map((value) => Math.round(value / (tolerance / 10))).join(',');
}

export function subdivideSheet(cad, face, cuts, tolerance, include = () => true, prepared) {
  const sheet = prepared ?? prepareSheet(face, tolerance);
  const { boundary } = sheet;
  const { effective, dangling } = pruneCuts(cuts, sheet, tolerance);
  const faces = effective.length ? face.split(effective.map(({ shape }) => shape)) : [face];
  const edges = new Map();
  const native = new Map();
  const seams = new Map();
  const parents = faces.map((_, index) => index);
  function root(index) {
    while (index !== parents[index]) index = parents[index];
    return index;
  }
  const hosts = effective.map((cut) => ({ ...cut, box: bounds(cut.shape), support: cut.id }));
  const fragments = faces.map((shape, index) => {
    const samples = [];
    const keys = shape.edges().map((edge) => {
      const endpoints = [edge.start.toArray(), edge.end.toArray()];
      const key = endpoints.map((point) => pointKey(point, tolerance)).sort().join('/');
      const existing = native.get(key)?.find((item) => item.edge.equals(edge));
      if (existing) {
        samples.push(...existing.points);
        seams.get(existing.key)?.push(index);
        return seams.has(existing.key) ? null : existing.key;
      }
      const midpoint = edge.pointAt(0.5).toArray();
      const points = [...endpoints, midpoint];
      samples.push(...points);
      const shapeKey = key + '/' + pointKey(midpoint, tolerance);
      if (!native.has(key)) native.set(key, []);
      native.get(key).push({ edge, key: shapeKey, points });
      const perimeter = edge.faces().length === 1;
      const candidates = perimeter ? boundary : hosts;
      const matches = candidates.filter((host) => points.every((point) => contains(host.box, point, tolerance))
        && host.shape.distanceTo(midpoint) <= tolerance);
      if (!matches.length) {
        if (!perimeter && sheet.onPeriodicSeam(points)) {
          seams.set(shapeKey, [index]);
          return null;
        }
        throw new Error('Unmatched subdivision boundary at ' + midpoint.join(', ') + '.');
      }
      if (edges.has(shapeKey)) throw new Error('Overlapping subdivision edges at ' + midpoint.join(', ') + '.');
      edges.set(shapeKey, {
        endpoints, perimeter, arcLength: edge.length,
        sources: [...new Set(matches.flatMap(({ id }) => id ? [id] : []))].sort(),
        supports: matches.map(({ support }) => support),
        cells: [],
      });
      return shapeKey;
    }).filter(Boolean);
    return { shape, keys, included: include(samples) };
  });
  for (const adjacent of seams.values()) {
    if (adjacent.length !== 2 || adjacent[0] === adjacent[1]) throw new Error('Expected two fragments at a periodic seam.');
    parents[root(adjacent[1])] = root(adjacent[0]);
  }
  const groups = new Map();
  for (const [index, fragment] of fragments.entries()) {
    const cell = root(index);
    if (!groups.has(cell)) groups.set(cell, []);
    groups.get(cell).push(fragment);
  }
  const cells = [...groups.values()].map((group) => {
    const retained = group.every(({ included }) => included);
    const keys = [...new Set(group.flatMap((fragment) => fragment.keys))].sort();
    const area = retained || !prepared ? group.reduce((sum, { shape }) => sum + shape.area, 0) : 0;
    return { retained, keys, area, key: keys.join('|') };
  }).sort((a, b) => a.key.localeCompare(b.key));
  const coverageError = prepared ? 0 : Math.abs(cells.reduce((sum, cell) => sum + cell.area, 0) - sheet.area);
  if (coverageError > tolerance * Math.max(tolerance, sheet.perimeter)) {
    throw new Error('Subdivision changed sheet area by ' + coverageError + ' mm².');
  }
  for (const [index, cell] of cells.entries()) {
    for (const key of cell.keys) edges.get(key).cells.push(index);
  }
  const ordered = [...edges].sort(([a], [b]) => a.localeCompare(b));
  for (const [key, edge] of ordered) {
    if (edge.cells.length !== (edge.perimeter ? 1 : 2)) {
      throw new Error('Unexpected incidence at ' + edge.endpoints[0].join(', ') +
        ' for guide(s) ' + edge.sources.join(', ') + '.');
    }
  }
  return { cells, edges: ordered, dangling, coverageError };
}

