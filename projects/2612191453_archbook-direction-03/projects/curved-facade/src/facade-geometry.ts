import type { Edge, Face } from '@classcad/smlibwasm';

type Axis = 'u' | 'v';

export function isoEdge(face: Face, axis: Axis, parameter: number) {
  const curves = face.iso({ [axis]: parameter });
  if (curves.length !== 1) throw new Error('Expected one continuous facade grid curve.');
  return curves[0];
}

export function surfacePatch(cad: typeof import('@classcad/smlibwasm'), face: Face,
  u0: number, u1: number, v0: number, v1: number) {
  return cad.ruled(isoSegment(face, 'v', v0, u0, u1), isoSegment(face, 'v', v1, u0, u1));
}

export function isoSegment(face: Face, axis: Axis, fixed: number, start: number, end: number) {
  const edge = isoEdge(face, axis, fixed);
  // Numeric Edge.trim arguments are arc-length fractions. Use points on
  // the host so adjacent cells and transverse members share UV endpoints.
  const at = (value: number) => axis === 'v' ? face.positionAt(value, fixed) : face.positionAt(fixed, value);
  return edge.trim(at(start), at(end));
}

export function localFrame(face: Face) {
  const origin = face.positionAt(0.5, 0.5);
  const span = face.positionAt(1, 0.5).sub(face.positionAt(0, 0.5));
  const up = face.positionAt(0.5, 1).sub(face.positionAt(0.5, 0));
  // For this Z-up facade, increasing U runs left-to-right as seen from the street.
  const normal = face.normalAt(origin);
  const outward = normal.dot(span.cross(up)) < 0 ? normal.mul(-1) : normal;
  const along = span.sub(outward.mul(span.dot(outward))).normalized();
  return { origin, along, outward, up: outward.cross(along).normalized() };
}

const round = (value: number, digits: number) => Number(value.toFixed(digits));

export function measure(face: Face, { origin, along, up, outward } = localFrame(face)) {
  const mean = (first: Edge, last: Edge) => (first.length + last.length) / 2;
  let deviation = 0;
  // Compare 81 surface samples with the tangent plane at the patch centre.
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 8; j++) {
      deviation = Math.max(deviation, Math.abs(face.positionAt(i / 8, j / 8).sub(origin).dot(outward)));
    }
  }
  return {
    areaM2: round(face.area / 1e6, 4),
    widthMm: round(mean(isoEdge(face, 'v', 0), isoEdge(face, 'v', 1)), 1),
    heightMm: round(mean(isoEdge(face, 'u', 0), isoEdge(face, 'u', 1)), 1),
    azimuthDeg: round((Math.atan2(outward.x, outward.y) * 180 / Math.PI + 360) % 360, 1),
    tiltDeg: round(Math.asin(outward.z) * 180 / Math.PI, 1),
    planarityMm: round(deviation, 2),
    planeOrigin: origin.toArray(),
    planeX: along.toArray(),
    planeY: up.toArray(),
  };
}
