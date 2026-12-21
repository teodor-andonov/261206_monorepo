import { add, cross, scale, up } from './member.js';

const subtract = (a, b) => a.map((value, i) => value - b[i]);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross2 = ([x, y], [u, v]) => x * v - y * u;
const length = (v) => Math.hypot(...v);
const mix = (a, b, t) => add(a, scale(subtract(b, a), t));
const plan = ([x, y]) => [x, y, 0];
const tau = 2 * Math.PI;

function unit(v) {
  const magnitude = length(v);
  if (magnitude < 1e-10) throw new Error('A fin profile direction is undefined.');
  return scale(v, 1 / magnitude);
}

export function finElevation(nodes, { topRise }, tolerance) {
  const first = nodes[0].point;
  const { point: origin, normal } = nodes.at(-1);
  const reference = unit(plan(normal));
  const travel = plan(subtract(origin, first));
  const direction = length(travel) > tolerance ? unit(travel) : reference;
  const outward = dot(direction, reference) < 0 ? scale(direction, -1) : direction;
  const across = cross(up, outward);
  const points = nodes.map(({ point }) => subtract(point, origin));
  const projection = Math.max(...points.map((point) => Math.abs(dot(point, across))));
  const rear = points.map((point) => [dot(point, outward), point[2]]);
  const top = rear.at(-1);
  const last = subtract(top, rear.at(-2));
  if (last[1] <= tolerance) throw new Error('The upper guide segment does not rise.');
  const rake = last[0] / last[1];
  rear[rear.length - 1] = [top[0] + rake * topRise, top[1] + topRise];
  const place = ([x, z], offset) => add(origin, add(scale(outward, x), [across[0] * offset, across[1] * offset, z]));
  return { rear, rake, place, across, projection };
}

const line = (a, b, role) => ({ a, b, role });
const lines = (points, role) => points.slice(1).map((point, i) => line(points[i], point, role));

function arc(a, b, center, sweep, role) {
  return { a, b, center, sweep, role };
}

export function at(span, t) {
  if (t === 0) return span.a;
  if (t === 1) return span.b;
  if (!span.center) return mix(span.a, span.b, t);
  const [x, y] = subtract(span.a, span.center);
  const angle = t * span.sweep;
  return add(span.center, [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle)]);
}

export function outlinePoints(outline) {
  return outline.flatMap(span => {
    const segments = span.center ? Math.ceil(Math.abs(span.sweep) / (Math.PI / 24)) : 1;
    return Array.from({ length: segments }, (_, index) => at(span, index / segments));
  });
}

export function measureProfile({ regions, place }) {
  const outlines = regions.map(({ outline }) => outline);
  // Each arc adds a circular segment to the signed area of its chord.
  const area = outlines.reduce((total, outline) => total + Math.abs(outline.reduce((sum, span) => {
    const segment = span.center
      ? length(subtract(span.a, span.center)) ** 2 * (span.sweep - Math.sin(span.sweep))
      : 0;
    return sum + cross2(span.a, span.b) + segment;
  }, 0)) / 2, 0);
  return {
    nominalProfileArea: area,
    profileAnchor: place([0, 0], 0),
    profileOutlines: outlines.map(outlinePoints),
  };
}

function offsetLine(span, inset) {
  const [x, z] = unit(subtract(span.b, span.a));
  const offset = [z * inset, -x * inset];
  return line(add(span.a, offset), add(span.b, offset), 'seam');
}

function crossing(first, second) {
  const a = subtract(first.b, first.a);
  const b = subtract(second.b, second.a);
  const denominator = cross2(a, b);
  if (Math.abs(denominator) < 1e-10 * length(a) * length(b)) return first.b;
  return add(first.a, scale(a, cross2(subtract(second.a, first.a), b) / denominator));
}

function insetFront(front, preceding, following, inset, tolerance) {
  const seam = front.map((span) => {
    if (!span.center) return offsetLine(span, inset);
    const shrink = (point) => add(point, scale(unit(subtract(span.center, point)), inset));
    if (length(subtract(span.a, span.center)) <= inset + tolerance) throw new Error('The front inset exceeds the fillet radius.');
    return arc(shrink(span.a), shrink(span.b), span.center, span.sweep, 'seam');
  });
  for (let i = 1; i < seam.length; i++) {
    const a = seam[i - 1], b = seam[i];
    const joint = a.center ? a.b : b.center ? b.a : crossing(a, b);
    a.b = b.a = joint;
  }
  seam[0].a = crossing(preceding, seam[0]);
  seam.at(-1).b = crossing(seam.at(-1), following);
  return seam;
}

function reversed(span) {
  return span.center ? arc(span.b, span.a, span.center, -span.sweep, span.role) : line(span.b, span.a, span.role);
}

function withPanels(elevation, before, front, after, settings, tolerance, roofCuts = []) {
  const { rear } = elevation;
  const levels = rear.slice(1, -1).map(([, z]) => z);
  if (roofCuts.length) levels.push(rear.at(-1)[1]);
  const regions = [{ outline: [...before, ...front, ...after], joined: true }];
  if (settings.frontInset) {
    const preceding = before.at(-1);
    const following = after[0];
    const seam = insetFront(front, preceding, following, settings.frontInset, tolerance);
    const start = seam[0].a, end = seam.at(-1).b;
    regions.splice(0, 1,
      { outline: [...before.slice(0, -1), { ...preceding, b: start }, ...seam, { ...following, a: end }, ...after.slice(1)] },
      { outline: [{ ...preceding, a: start }, ...front, { ...following, b: end }, ...seam.toReversed().map(reversed)], joined: true });
  }
  return { ...elevation, regions, levels, roofCuts };
}

export function taperedProfile(elevation, settings, tolerance) {
  const { rear } = elevation;
  const { depthBottom, depthTop } = settings;
  const start = rear[0][1], finish = rear.at(-1)[1];
  const front = rear.map(([x, z]) => [x + depthBottom + (depthTop - depthBottom) * (z - start) / (finish - start), z]);
  return withPanels(elevation, [...lines(rear, 'rear'), line(rear.at(-1), front.at(-1), 'top')],
    lines(front.toReversed(), 'front'), [line(front[0], rear[0], 'bottom')], settings, tolerance);
}

function checkDepth(rear, base, tip, tolerance) {
  for (const [x, z] of rear) {
    const [outer] = mix(base, tip, (z - base[1]) / (tip[1] - base[1]));
    if (outer - x <= tolerance) throw new Error('The straight front crosses the rear guide.');
  }
}

export function roofProfile(elevation, settings, tolerance) {
  const { rear, rake } = elevation;
  const { depthBottom, depthTop, roofReturn, roofHeight } = settings;
  const [headX, headZ] = rear.at(-1);
  const base = add(rear[0], [depthBottom, 0]);
  const inner = [headX - roofReturn, headZ];
  const tip = [headX + depthTop, headZ + roofHeight];
  checkDepth(rear, base, tip, tolerance);
  const before = [...lines(rear, 'rear'), line(rear.at(-1), inner, 'underside'),
    ...lines([inner, add(inner, [0, roofHeight]), tip], 'top')];
  const roofCuts = [
    { point: [headX, headZ], normal: unit([1, -rake]) },
    { point: [headX - roofReturn / 2, headZ], normal: [1, 0] },
  ];
  return withPanels(elevation, before, [line(tip, base, 'front')], [line(base, rear[0], 'bottom')],
    settings, tolerance, roofCuts);
}

export function roundedProfile(elevation, settings, tolerance) {
  const { rear } = elevation;
  const { startRise, depthBottom, depthTop, radius } = settings;
  const cutZ = rear[0][1] + startRise;
  const next = rear.findIndex(([, z]) => z > cutZ + tolerance);
  if (next === -1 || cutZ >= rear.at(-1)[1] - settings.topRise - tolerance) {
    throw new Error('The canopy start rise reaches the end of the guide.');
  }
  const [a, b] = rear.slice(next - 1, next + 1);
  const start = mix(a, b, (cutZ - a[1]) / (b[1] - a[1]));
  const retained = [start, ...rear.slice(next)];
  const corner = add(start, [depthBottom, 0]);
  const tip = add(rear.at(-1), [depthTop, 0]);
  checkDepth(retained, corner, tip, tolerance);

  const incoming = unit(subtract(tip, corner));
  const outgoing = unit(subtract(start, corner));
  const halfAngle = Math.acos(Math.max(-1, Math.min(1, dot(incoming, outgoing)))) / 2;
  const setback = radius / Math.tan(halfAngle);
  if (!Number.isFinite(setback) || setback >= Math.min(length(subtract(tip, corner)), depthBottom) - tolerance) {
    throw new Error('The R' + radius + ' canopy fillet does not fit the elevation profile.');
  }
  const center = add(corner, scale(unit(add(incoming, outgoing)), radius / Math.sin(halfAngle)));
  const entry = add(corner, scale(incoming, setback));
  const exit = add(corner, scale(outgoing, setback));
  const round = arc(entry, exit, center, 2 * halfAngle - Math.PI, 'front');
  const rearLines = lines(retained, 'rear');
  const before = [...rearLines.slice(1), line(retained.at(-1), tip, 'top')];
  const front = [line(tip, entry, 'front'), round, line(exit, start, 'front')];
  return withPanels({ ...elevation, rear: retained }, before, front, [rearLines[0]], settings, tolerance);
}

function arcIntersections(span, { point, normal }) {
  const [x, y] = subtract(span.a, span.center);
  const ratio = dot(subtract(point, span.center), normal) / Math.hypot(x, y);
  if (Math.abs(ratio) >= 1) return [];
  const angle = Math.acos(ratio);
  const start = Math.atan2(y, x);
  const direction = Math.atan2(normal[1], normal[0]);
  return [-angle, angle].map((theta) => {
    const delta = direction + theta - start;
    const wrapped = ((delta % tau) + tau) % tau;
    return (span.sweep < 0 && wrapped > 0 ? wrapped - tau : wrapped) / span.sweep;
  });
}

// The outline is clockwise. Keep coincident outer edges only on their interior side.
export function clipOutline(outline, cut, tolerance) {
  const signed = (point) => dot(subtract(point, cut.point), cut.normal);
  const retained = [];
  for (const span of outline) {
    const start = signed(span.a), end = signed(span.b);
    if (!span.center && Math.abs(start) < tolerance && Math.abs(end) < tolerance) {
      const [x, z] = subtract(span.b, span.a);
      if (dot([z, -x], cut.normal) > 0) retained.push(span);
      continue;
    }
    const roots = span.center ? arcIntersections(span, cut) : [start / (start - end)];
    const stops = [0, ...roots.filter((t) => t > 1e-9 && t < 1 - 1e-9).sort((a, b) => a - b), 1];
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1], b = stops[i];
      if (signed(at(span, (a + b) / 2)) < -1e-8) continue;
      const startPoint = at(span, a), endPoint = at(span, b);
      if (length(subtract(endPoint, startPoint)) <= 1e-7) continue;
      retained.push(span.center ? arc(startPoint, endPoint, span.center, span.sweep * (b - a), span.role)
        : line(startPoint, endPoint, span.role));
    }
  }
  const closed = retained.flatMap((span, index) => {
    const next = retained[(index + 1) % retained.length];
    return length(subtract(next.a, span.b)) > 1e-7 ? [span, line(span.b, next.a, 'seam')] : [span];
  });
  const area = closed.reduce((sum, span) => {
    const sector = span.center ? length(subtract(span.a, span.center)) ** 2 * (span.sweep - Math.sin(span.sweep)) : 0;
    return sum + cross2(span.a, span.b) + sector;
  }, 0);
  return Math.abs(area) > tolerance ** 2 ? closed : [];
}
