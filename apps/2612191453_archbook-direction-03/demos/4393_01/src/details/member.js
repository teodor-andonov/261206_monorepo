const epsilon = 1e-8;
export const up = [0, 0, 1];
export const add = (a, b) => a.map((value, i) => value + b[i]);
export const subtract = (a, b) => a.map((value, i) => value - b[i]);
export const scale = (v, factor) => v.map((value) => value * factor);
export const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
export const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];

export function unit(vector, message = 'The detail cannot define a direction.') {
  const length = Math.hypot(...vector);
  if (!(length > epsilon)) throw new Error(message);
  return scale(vector, 1 / length);
}

export function edgeFrame({ endpoints, endpointNormals }, tolerance) {
  const vector = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
  if (endpoints?.length !== 2 || !endpoints.every(vector) ||
      endpointNormals?.length !== 2 || !endpointNormals.every(vector)) {
    throw new Error('The grid edge needs two exact endpoints and two ordered normals.');
  }
  const [start, end] = endpoints;
  const length = Math.hypot(...subtract(end, start));
  if (length <= tolerance) throw new Error('The grid edge is too short.');
  const axis = scale(subtract(end, start), 1 / length);
  const normals = endpointNormals.map((normal) => unit(normal, 'The grid edge has a zero normal.'));
  const outward = scale(add(...normals), 0.5);
  const inward = unit(subtract(scale(axis, dot(axis, outward)), outward), 'The edge normal cannot define a section.');
  return { start, end, axis, inward, normals };
}

export function horizontalSection({ axis, inward }, depth) {
  const horizontal = unit(cross(up, axis), 'The edge cannot define a level section.');
  const rise = cross(axis, inward);
  const projectedDepth = dot(horizontal, inward);
  if (Math.abs(projectedDepth) < epsilon || Math.abs(rise[2]) < epsilon) {
    throw new Error('The facade normal cannot define the depth and global Z height.');
  }
  return { run: scale(horizontal, depth / projectedDepth), rise: scale(rise, 1 / rise[2]) };
}

export function sectionRing(origin, a, b, axis) {
  const ring = [origin, add(origin, a), add(add(origin, a), b), add(origin, b)];
  return dot(cross(a, b), axis) < 0 ? ring.reverse() : ring;
}

export function mitres({ start, end, axis, normals }, setback) {
  return [start, end].map((endpoint, index) => {
    const tangent = unit(cross(normals[index], up), 'The endpoint normal has no usable plan direction.');
    const intoSpan = Math.sign(dot(tangent, axis)) * (index === 0 ? 1 : -1);
    return { origin: add(endpoint, scale(tangent, setback * intoSpan)), normal: tangent };
  });
}

export function memberShell(cad, section, axis, planes, tolerance) {
  const cuts = planes.map(({ origin, normal }) => {
    const denominator = dot(axis, normal);
    if (Math.abs(denominator) < epsilon) throw new Error('An end plane cannot cut the member rails.');
    return (corner) => dot(subtract(origin, corner), normal) / denominator;
  });
  const rails = section.map((corner) => {
    const [start, end] = cuts.map((cut) => cut(corner));
    if (end - start <= tolerance) throw new Error('The end cuts overlap or leave no usable span.');
    return [add(corner, scale(axis, start)), add(corner, scale(axis, end))];
  });
  const sides = [];
  try {
    for (const [index, [start, end]] of rails.entries()) {
      const [nextStart, nextEnd] = rails[(index + 1) % rails.length];
      sides.push(cad.nurbsSurface([[start, end], [nextStart, nextEnd]], null, [1, 1]));
    }
    const [shell, report] = cad.stitch(sides, { tolerance, report: true });
    if (report.sewnEdges === 4 && report.openEdges === 8) return shell;
    shell.dispose();
    throw new Error('The four member sides did not form one open shell.');
  } finally {
    for (const side of sides) side.dispose();
  }
}
