import type { Brep, BrepVertex, ControlPoint, Curve, GeometryBase, Point3d, RhinoModule, Surface } from 'rhino3dm';

type Own = <T>(value: T) => T;
type Vector = [number, number, number];
type Convert = (point: Point3d) => Vector;
type Spline<T extends readonly number[]> = { degree: number; knots: number[]; points: T[]; weights: number[] | null };
export type ExactRhinoGeometry =
  | { kind: 'brep'; data: string }
  | { kind: 'line'; points: [Vector, Vector] }
  | { kind: 'polyline'; points: Vector[] }
  | { kind: 'arc'; center: Vector; start: Vector; tangent: Vector; angle: number }
  | ({ kind: 'nurbs' } & Spline<Vector>);

function using<T>(callback: (own: Own) => T): T {
  const release: (() => void)[] = [];
  function own<T>(value: T): T {
    if (value && typeof value === 'object' && 'delete' in value && typeof value.delete === 'function') {
      const destroy = value.delete;
      release.push(() => destroy.call(value));
    }
    return value;
  }
  try { return callback(own); }
  finally { for (const dispose of release.reverse()) dispose(); }
}

function fullKnots(list: Iterable<number>, degree: number, own: Own) {
  const knots = [...own(list)];
  // OpenNURBS stores two fewer knots than the standard B-spline definition.
  if (knots[0] !== knots[degree - 1] || knots.at(-1) !== knots.at(-degree)) {
    throw new Error('Unclamped Rhino NURBS are unsupported.');
  }
  return [knots[0], ...knots, knots[knots.length - 1]];
}

function controlPoint<T extends readonly number[]>(rhino: RhinoModule, point: ControlPoint, convert: (point: Point3d) => T, own: Own) {
  return { point: convert(own(rhino.ControlPoint.location(point))), weight: rhino.ControlPoint.weight(point) };
}

function spline<T extends readonly number[]>(rhino: RhinoModule, curve: Curve, convert: (point: Point3d) => T,
  own: Own, reverse = false): Spline<T> {
  const nurbs = own(curve.toNurbsCurve());
  if (!nurbs || (reverse && !nurbs.reverse())) throw new Error('Cannot extract Rhino NURBS curve.');
  const controls = own(nurbs.points);
  const poles = Array.from({ length: controls.count }, (_, i) => controlPoint(rhino, own(controls.get(i)), convert, own));
  return {
    degree: nurbs.degree, knots: fullKnots(nurbs.knots, nurbs.degree, own),
    points: poles.map(({ point }) => point), weights: nurbs.isRational ? poles.map(({ weight }) => weight) : null,
  };
}

function uniqueKnots(knots: readonly number[]) {
  const pairs: [number, number][] = [];
  for (const knot of knots) {
    const last = pairs.at(-1);
    if (last?.[0] === knot) last[1]++;
    else pairs.push([knot, 1]);
  }
  return pairs;
}

function brepCurve({ degree, knots, points, weights }: Spline<readonly number[]>) {
  const pairs = uniqueKnots(knots);
  return [7, Number(Boolean(weights)), 0, degree, points.length, pairs.length,
    ...points.flatMap((point, i) => weights ? [...point, weights[i]] : point), ...pairs.flat()].join(' ');
}

function brepSurface(rhino: RhinoModule, surface: Surface, convert: Convert, own: Own) {
  // Trim UVs are defined on this surface. Converting a surface whose NURBS
  // representation changes its UV parameterization would move the trims.
  if (!(surface instanceof rhino.NurbsSurface)) throw new Error('Expected a Rhino NURBS surface with unchanged trim coordinates.');
  const uKnots = uniqueKnots(fullKnots(surface.knotsU, surface.degree(0), own));
  const vKnots = uniqueKnots(fullKnots(surface.knotsV, surface.degree(1), own));
  const controls = own(surface.points);
  const weights = surface.isRational ? 1 : 0;
  const poles = [];
  for (let u = 0; u < controls.countU; u++) {
    for (let v = 0; v < controls.countV; v++) {
      const pole = controlPoint(rhino, own(controls.getControlPoint(u, v)), convert, own);
      poles.push(...pole.point);
      if (weights) poles.push(pole.weight);
    }
  }
  return [9, weights, weights, 0, 0, surface.degree(0), surface.degree(1),
    controls.countU, controls.countV, uKnots.length, vKnots.length, ...poles, ...uKnots.flat(), ...vKnots.flat()].join(' ');
}

// Encode one Rhino sheet in OCCT's ASCII BREP exchange format. Keep both
// trims on a seam and share the same oriented edge and endpoint vertices.
function sheet(rhino: RhinoModule, brep: Brep, convert: Convert, scale: number, tolerance: number, own: Own) {
  const faces = own(brep.faces);
  if (faces.count !== 1) throw new Error('Only single-face Rhino B-reps are supported for exact input.');
  const face = own(faces.get(0));
  const surface = brepSurface(rhino, own(face.underlyingSurface()), convert, own);
  const loops = own(face.loops);
  type Vertex = { tolerance: number; point: Vector };
  type Trim = { index: number; range: [number, number]; reverse: boolean };
  type Edge = { curve: number; range: [number, number]; tolerance: number; start: Vertex; end: Vertex; trims: Trim[] };
  type Wire = { edge: Edge; reverse: boolean }[];
  const curves2d: Spline<[number, number]>[] = [];
  const curves3d: string[] = [];
  const vertices = new Map<number, Vertex>();
  const edges = new Map<number, Edge>();
  const wires: Wire[] = [];
  const addVertex = (vertex: BrepVertex) => {
    let data = vertices.get(vertex.vertexIndex);
    if (!data) {
      data = {
        tolerance: Math.max(tolerance, vertex.tolerance * scale),
        point: convert(own(vertex.location)),
      };
      vertices.set(vertex.vertexIndex, data);
    }
    return data;
  };
  for (let i = 0; i < loops.count; i++) {
    const loop = own(loops.get(i));
    if (![rhino.BrepLoopType.Outer, rhino.BrepLoopType.Inner].includes(loop.loopType)) {
      throw new Error('Unsupported Rhino trim loop type.');
    }
    const trims = own(loop.trims);
    const wire: Wire = [];
    for (let j = 0; j < trims.count; j++) {
      const trim = own(trims.get(j));
      const source = own(trim.edge);
      if (!source) throw new Error('Rhino trims without a 3D edge are unsupported.');
      const reverse = trim.isReversed();
      const trimCurve = spline(rhino, trim, (p): [number, number] => [p.X, p.Y], own, reverse);
      curves2d.push(trimCurve);
      let edge = edges.get(source.edgeIndex);
      if (!edge) {
        const curve = spline(rhino, source, convert, own);
        curves3d.push(brepCurve(curve));
        edge = {
          curve: curves3d.length, range: [curve.knots[0], curve.knots[curve.knots.length - 1]],
          tolerance: Math.max(tolerance, source.tolerance * scale),
          start: addVertex(own(source.startVertex)), end: addVertex(own(source.endVertex)), trims: [],
        };
        edges.set(source.edgeIndex, edge);
      }
      edge.trims.push({ index: curves2d.length, range: [trimCurve.knots[0], trimCurve.knots[trimCurve.knots.length - 1]], reverse });
      wire.push({ edge, reverse });
    }
    wires.push(wire);
  }

  const count = vertices.size + edges.size + wires.length + 1;
  const shapes: string[] = [];
  const number = new Map<object, number>();
  const addShape = (key: object, type: string, data: string, flags: string, children = '') => {
    number.set(key, count - shapes.length);
    shapes.push([type, data, flags, children + '*'].join('\n'));
  };
  const ref = (key: object, reverse = false) => (reverse ? '-' : '+') + number.get(key) + ' 0 ';
  for (const vertex of vertices.values()) {
    addShape(vertex, 'Ve', [vertex.tolerance, vertex.point.join(' '), '0 0'].join('\n'), '0101101');
  }
  for (const edge of edges.values()) {
    const [forward, backward] = edge.trims.sort((a, b) => Number(a.reverse) - Number(b.reverse));
    let trimData = '2 ' + forward.index + ' 1 0 ' + forward.range.join(' ');
    if (backward) {
      if (edge.trims.length !== 2 || forward.reverse || !backward.reverse) throw new Error('Unsupported shared Rhino edge.');
      // OCCT uses one range for both seam trims. Reparameterize the reversed
      // trim affinely when its Rhino interval differs (without moving its poles).
      const [lo, hi] = backward.range;
      const [start, end] = forward.range;
      const trim = curves2d[backward.index - 1];
      trim.knots = trim.knots.map((knot) => start + (knot - lo) / (hi - lo) * (end - start));
      trimData = '3 ' + forward.index + ' ' + backward.index + ' C0 1 0 ' + forward.range.join(' ');
    }
    // Rhino does not require the 3D edge and its UV curves to share
    // parameters. Leave the OCCT SameParameter and SameRange flags clear.
    addShape(edge, 'Ed', [edge.tolerance + ' 0 0 0', '1 ' + edge.curve + ' 0 ' + edge.range.join(' '), trimData, '0'].join('\n'),
      '0101000', ref(edge.start) + ref(edge.end, true));
  }
  for (const wire of wires) addShape(wire, 'Wi', '', '0101100', wire.map(({ edge, reverse }) => ref(edge, reverse)).join(''));
  addShape(face, 'Fa', '0 ' + tolerance + ' 1 0\n', '1101000', wires.map((wire) => ref(wire)).join(''));
  return ['DBRep_DrawableShape', '', 'CASCADE Topology V3, (c) Open Cascade', 'Locations 0',
    'Curve2ds ' + curves2d.length, ...curves2d.map(brepCurve), 'Curves ' + curves3d.length, ...curves3d,
    'Polygon3D 0', 'PolygonOnTriangulations 0', 'Surfaces 1', surface, 'Triangulations 0', '',
    'TShapes ' + count, ...shapes, '', ref(face, face.orientationIsReversed), ''].join('\n');
}

export function exactRhinoGeometry(rhino: RhinoModule, geometry: GeometryBase, convert: Convert, scale: number, tolerance: number) {
  return using<ExactRhinoGeometry>((own) => {
    if (geometry instanceof rhino.Brep) return { kind: 'brep', data: sheet(rhino, geometry, convert, scale, tolerance, own) };
    if (geometry instanceof rhino.LineCurve || (geometry instanceof rhino.NurbsCurve && geometry.degree === 1 && geometry.spanCount === 1)) {
      return { kind: 'line', points: [convert(own(geometry.pointAtStart)), convert(own(geometry.pointAtEnd))] };
    }
    if (geometry instanceof rhino.PolylineCurve) {
      return { kind: 'polyline', points: Array.from({ length: geometry.pointCount }, (_, i) => convert(own(geometry.point(i)))) };
    }
    if (geometry instanceof rhino.ArcCurve) {
      const arc = own(geometry.arc);
      const domain = own(geometry.domain);
      return {
        kind: 'arc', center: convert(own(rhino.Arc.center(arc))), start: convert(own(geometry.pointAtStart)),
        tangent: convert(own(geometry.tangentAt(domain.T0))), angle: geometry.angleDegrees,
      };
    }
    if (geometry instanceof rhino.NurbsCurve) return { kind: 'nurbs', ...spline(rhino, geometry, convert, own) };
    throw new Error('Unsupported Rhino exact geometry type: ' + geometry.constructor.name + '.');
  });
}

export function importRhinoGeometry(cad: typeof import('@classcad/smlibwasm'), geometry: ExactRhinoGeometry) {
  switch (geometry.kind) {
    case 'brep': return cad.fromBrep(geometry.data, { strict: true });
    case 'line': return cad.Line(...geometry.points);
    case 'polyline': return cad.Polyline(geometry.points);
    case 'nurbs': return cad.Edge.fromNurbs(geometry);
    case 'arc': {
      const x = new cad.Vector(geometry.start).sub(geometry.center);
      const normal = x.cross(geometry.tangent);
      return cad.CenterArc([0, 0], x.length, 0, geometry.angle, new cad.Plane(geometry.center, x, normal));
    }
  }
}
