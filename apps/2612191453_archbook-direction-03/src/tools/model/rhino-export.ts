import { openCascade, rhinoModule } from './engines.ts';
import { deleteRhinoHandle } from './rhino-handles.ts';
import { validReference } from '../project/objects/dataset.ts';
import type { OpenCascadeInstance as OC } from 'replicad-opencascadejs';
import type { BrepEdge, Curve, ObjectAttributes, RhinoModule } from 'rhino3dm';
import type { Project } from '../project/objects/project.ts';

const units = { mm: 'Millimeters', cm: 'Centimeters', m: 'Meters', in: 'Inches', ft: 'Feet' } as const;
type Native<T extends keyof OC> = OC[T] extends abstract new (...args: never[]) => infer V ? V : never;
type Point = Native<'gp_Pnt'>;
type Spline = Native<'Geom2d_BSplineCurve'> | Native<'Geom_BSplineCurve'>;
type Shape = Native<'TopoDS_Shape'>;
type Face = Native<'TopoDS_Face'>;
type SurfaceType = ReturnType<Native<'BRepAdaptor_Surface'>['GetType']>;
type Bounds = { UMin: number; UMax: number; VMin: number; VMax: number };
type Own = <T>(value: T) => T;
type RhinoEntry = { step?: string; record: Record<string, unknown> & { id: string }; failure?: string };

function point(rhino: RhinoModule, p: Point) {
  return rhino.Point3d.create(p.X(), p.Y(), p.Z());
}

function knotValues(count: number, knot: (index: number) => number, multiplicity: (index: number) => number) {
  const expanded: number[] = [];
  for (let index = 1; index <= count; index++) {
    const value = knot(index);
    for (let repeat = 0; repeat < multiplicity(index); repeat++) expanded.push(value);
  }
  return expanded.slice(1, -1);
}

function setKnots(knots: { count: number; set(index: number, value: number): void }, values: readonly number[]) {
  if (knots.count !== values.length) throw new Error('Unsupported periodic or unclamped spline representation.');
  values.forEach((value, index) => knots.set(index, value));
}

function nurbsCurve(rhino: RhinoModule, spline: Spline, dimension: 2 | 3, own: Own) {
  if (spline.IsPeriodic()) spline.SetNotPeriodic();
  const curve = own(new rhino.NurbsCurve(dimension, spline.IsRational(), spline.Degree() + 1, spline.NbPoles()));
  setKnots(own(curve.knots), knotValues(spline.NbKnots(), (i) => spline.Knot(i), (i) => spline.Multiplicity(i)));
  const points = own(curve.points);
  for (let i = 1; i <= spline.NbPoles(); i++) {
    const pole = own(spline.Pole(i));
    const p = own(rhino.Point3d.create(pole.X(), pole.Y(), 'Z' in pole ? pole.Z() : 0));
    if (!points.setPoint(i - 1, p, spline.Weight(i))) throw new Error('Unable to write NURBS control point.');
  }
  return curve;
}

function circularFrame(oc: OC, rhino: RhinoModule, evaluate: (value: number) => Point, start: number, own: Own) {
  const first = evaluate(start);
  const quarter = evaluate(start + Math.PI / 2);
  const opposite = evaluate(start + Math.PI);
  const center = own(new oc.gp_Pnt(
    (first.X() + opposite.X()) / 2,
    (first.Y() + opposite.Y()) / 2,
    (first.Z() + opposite.Z()) / 2,
  ));
  const plane = own(rhino.Plane.createFromPoints(own(point(rhino, center)),
    own(point(rhino, first)), own(point(rhino, quarter))));
  return { plane, radius: center.Distance(first) };
}

function revolutionSurface(oc: OC, rhino: RhinoModule, adapt: Native<'BRepAdaptor_Surface'>,
  type: SurfaceType, { UMin, UMax, VMin, VMax }: Bounds, own: Own) {
  const at = (u: number, v: number) => own(adapt.Value(u, v));
  const { plane } = circularFrame(oc, rhino, (u) => at(u, (VMin + VMax) / 2), UMin, own);
  const origin = own(rhino.Plane.pointAt(plane, 0, 0)), normal = own(rhino.Plane.normal(plane));
  const end = own(rhino.Point3d.create(origin.X + normal.X, origin.Y + normal.Y, origin.Z + normal.Z));
  const axis = own(rhino.Line.create(origin, end));
  const profilePoint = (v: number) => own(point(rhino, at(UMin, v)));
  let profile: Curve;
  if (type === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder || type === oc.GeomAbs_SurfaceType.GeomAbs_Cone) {
    const line = own(rhino.Line.create(profilePoint(VMin), profilePoint(VMax)));
    profile = own(new rhino.LineCurve(line, VMin, VMax));
  } else {
    const meridian = circularFrame(oc, rhino, (v) => at(UMin, v), VMin, own);
    const circle = own(rhino.Circle.create(meridian.plane, meridian.radius));
    const arc = own(rhino.Arc.create(circle, Math.min(VMax - VMin, 2 * Math.PI)));
    profile = own(new rhino.ArcCurve(arc, VMin, VMax));
  }
  // Rotation starts from the meridian at UMin. Retain the STEP angles as
  // the surface domain so the original 2D trim curves still apply.
  const surface = own(rhino.RevSurface.create(profile, axis, 0, Math.min(UMax - UMin, 2 * Math.PI)));
  if (!surface?.setDomain(0, own(rhino.Interval.create(UMin, UMax)))) {
    throw new Error('Could not preserve the parameter domain of the Rhino surface of revolution.');
  }
  return surface;
}

function makeSurface(oc: OC, rhino: RhinoModule, face: Face, own: Own) {
  const native = own(oc.BRep_Tool.Surface(face));
  if (!(native instanceof oc.Geom_BSplineSurface)) {
    const adapt = own(new oc.BRepAdaptor_Surface(face, true));
    const type = adapt.GetType();
    const kinds = oc.GeomAbs_SurfaceType;
    const bounds = oc.BRepTools.UVBounds(face);
    if ([kinds.GeomAbs_Cylinder, kinds.GeomAbs_Cone, kinds.GeomAbs_Sphere, kinds.GeomAbs_Torus].some(kind => kind === type)) {
      return revolutionSurface(oc, rhino, adapt, type, bounds, own);
    }
    if (type !== kinds.GeomAbs_Plane) {
      const name = Object.entries(kinds).find(([, value]) => value === type)?.[0].replace('GeomAbs_', '');
      throw new Error('Unsupported STEP face surface type: ' + (name ?? String(type)));
    }
    const { UMin, UMax, VMin, VMax } = bounds;
    const result = own(rhino.NurbsSurface.create(3, false, 2, 2, 2, 2));
    if (!result) throw new Error('Unable to construct a planar Rhino surface.');
    setKnots(own(result.knotsU), [UMin, UMax]);
    setKnots(own(result.knotsV), [VMin, VMax]);
    const points = own(result.points);
    for (const [i, u] of [UMin, UMax].entries()) {
      for (const [j, v] of [VMin, VMax].entries()) {
        points.setControlPoint(i, j, own(point(rhino, own(adapt.Value(u, v)))));
      }
    }
    return result;
  }

  let source = native;
  if (source.IsUPeriodic() || source.IsVPeriodic()) {
    const { UMin, UMax, VMin, VMax } = oc.BRepTools.UVBounds(face);
    // Clamp a copy to the trimmed domain while retaining its UV coordinates.
    const copy = own(source.Copy());
    if (!(copy instanceof oc.Geom_BSplineSurface)) throw new Error('Unable to copy a STEP spline surface.');
    source = copy;
    source.Segment(UMin, UMax, VMin, VMax);
  }
  const nu = source.NbUPoles(), nv = source.NbVPoles();
  const result = own(rhino.NurbsSurface.create(3, source.IsURational() || source.IsVRational(),
    source.UDegree() + 1, source.VDegree() + 1, nu, nv));
  if (!result) throw new Error('Unable to construct a Rhino spline surface.');
  setKnots(own(result.knotsU), knotValues(source.NbUKnots(), (i) => source.UKnot(i), (i) => source.UMultiplicity(i)));
  setKnots(own(result.knotsV), knotValues(source.NbVKnots(), (i) => source.VKnot(i), (i) => source.VMultiplicity(i)));
  const points = own(result.points);
  for (let u = 1; u <= nu; u++) {
    for (let v = 1; v <= nv; v++) {
      const p = own(point(rhino, own(source.Pole(u, v))));
      points.setControlPoint(u - 1, v - 1, own(rhino.ControlPoint.create(p, source.Weight(u, v))));
    }
  }
  return result;
}

function explore<T extends Shape>(oc: OC, shape: Shape, enumName: keyof OC['TopAbs_ShapeEnum'],
  cast: (shape: Shape) => T, own: Own) {
  const enumeration = oc.TopAbs_ShapeEnum;
  const explorer = own(new oc.TopExp_Explorer(shape, enumeration[enumName], enumeration.TopAbs_SHAPE));
  const items: T[] = [];
  for (; explorer.More(); explorer.Next()) items.push(own(cast(own(explorer.Current()))));
  return items;
}

function convertEdgeCurve(oc: OC, rhino: RhinoModule, geom: Native<'Geom_Curve'>, first: number, last: number, own: Own, reverse = false) {
  const clipped = own(new oc.Geom_TrimmedCurve(geom, first, last, true, true));
  if (reverse) clipped.Reverse();
  const spline = own(oc.GeomConvert.CurveToBSplineCurve(clipped));
  return nurbsCurve(rhino, spline, 3, own);
}

function convertStandaloneCurve(oc: OC, rhino: RhinoModule, shape: Shape, own: Own) {
  const edges = explore(oc, shape, 'TopAbs_EDGE', item => oc.TopoDS.Edge(item), own);
  if (!edges.length) throw new Error('STEP object does not contain any supported faces or curves.');
  const curves = edges.map((edge) => {
    if (oc.BRep_Tool.Degenerated(edge)) throw new Error('Degenerate edge cannot be exported as a Rhino curve.');
    const { returnValue, First, Last } = oc.BRep_Tool.Curve(edge);
    const reversed = edge.Orientation() === oc.TopAbs_Orientation.TopAbs_REVERSED;
    return convertEdgeCurve(oc, rhino, own(returnValue), First, Last, own, reversed);
  });
  let curve: Curve = curves[0];
  if (curves.length > 1) {
    const joined = own(new rhino.PolyCurve());
    for (const segment of curves) {
      if (!joined.appendSegment(segment)) throw new Error('Could not append a Rhino curve segment.');
    }
    if (joined.hasGap) throw new Error('STEP curve segments do not form a continuous Rhino curve.');
    curve = joined;
  }
  if (!curve.isValid) throw new Error('Converted Rhino curve is invalid: ' + curve.isValidWithLog()[1]);
  return curve;
}

function convertBrep(oc: OC, rhino: RhinoModule, faceShapes: readonly Face[], own: Own) {
  const reversed = oc.TopAbs_Orientation.TopAbs_REVERSED;
  const forward = oc.TopAbs_Orientation.TopAbs_FORWARD;
  const brep = own(new rhino.Brep());
  const vertices = own(brep.vertices), edges = own(brep.edges), faces = own(brep.faces);
  const loops = own(brep.loops), trims = own(brep.trims);
  const vertexPositions: number[][] = [];
  const knownEdges: { source: Native<'TopoDS_Edge'>; rhinoEdge: BrepEdge }[] = [];
  const vertexAt = (pt: Point, tolerance: number) => {
    const coordinates = [pt.X(), pt.Y(), pt.Z()];
    let index = vertexPositions.findIndex((other) => Math.hypot(...other.map((value, axis) => value - coordinates[axis])) < 1e-7);
    if (index < 0) {
      index = vertexPositions.push(coordinates) - 1;
      own(vertices.add(own(point(rhino, pt)), tolerance));
    }
    return index;
  };
  for (const face of faceShapes) {
    const reverseFace = face.Orientation() === reversed;
    face.Orientation(forward);
    const surface = makeSurface(oc, rhino, face, own);
    const rhinoFace = own(faces.add(brep.addSurface(surface)));
    rhinoFace.orientationIsReversed = reverseFace;
    const outer = own(oc.BRepTools.OuterWire(face));
    for (const wire of explore(oc, face, 'TopAbs_WIRE', item => oc.TopoDS.Wire(item), own)) {
      const loopType = wire.IsSame(outer) ? rhino.BrepLoopType.Outer : rhino.BrepLoopType.Inner;
      const loop = own(loops.add(loopType, rhinoFace));
      for (const edge of explore(oc, wire, 'TopAbs_EDGE', item => oc.TopoDS.Edge(item), own)) {
        const reverseEdge = edge.Orientation() === reversed;
        const pcurve = own(new oc.BRepAdaptor_Curve2d(edge, face));
        const trimmed = own(new oc.Geom2d_TrimmedCurve(own(pcurve.Curve()), pcurve.FirstParameter(), pcurve.LastParameter(), true, true));
        if (reverseEdge) trimmed.Reverse();
        const trimCurve = nurbsCurve(rhino, own(oc.Geom2dConvert.CurveToBSplineCurve(trimmed)), 2, own);
        const trimIndex = brep.addTrimCurve(trimCurve);
        if (oc.BRep_Tool.Degenerated(edge)) {
          const [sourceVertex] = explore(oc, edge, 'TopAbs_VERTEX', item => oc.TopoDS.Vertex(item), own);
          const index = vertexAt(own(oc.BRep_Tool.Pnt(sourceVertex)), oc.BRep_Tool.Tolerance(sourceVertex));
          const vertex = own(vertices.get(index));
          const iso = surface.isIsoparametric(trimCurve);
          own(trims.addSingularTrim(vertex, loop, iso, trimIndex)).setTolerances(1e-7, 1e-7);
          continue;
        }
        let known = knownEdges.find((entry) => edge.IsSame(entry.source));
        if (!known) {
          const { returnValue, First, Last } = oc.BRep_Tool.Curve(edge);
          const geom = own(returnValue);
          const converted = convertEdgeCurve(oc, rhino, geom, First, Last, own);
          const tolerance = oc.BRep_Tool.Tolerance(edge);
          const start = vertexAt(own(geom.Value(First)), tolerance);
          const end = vertexAt(own(geom.Value(Last)), tolerance);
          const rhinoEdge = own(edges.add(start, end, brep.addEdgeCurve(converted), tolerance));
          known = { source: edge, rhinoEdge };
          knownEdges.push(known);
        }
        own(trims.add(known.rhinoEdge, reverseEdge, loop, trimIndex)).setTolerances(1e-7, 1e-7);
      }
    }
  }
  brep.setTolerancesBoxesAndFlags(false, false, false, false, true, true, true, true);
  if (!brep.isValid) throw new Error('Converted Rhino BRep is invalid: ' + brep.isValidWithLog()[1]);
  return brep;
}

function writeUserText(attributes: ObjectAttributes, value: object, prefix = '') {
  for (const [key, field] of Object.entries(value)) {
    const path = prefix ? prefix + '__' + key : key;
    if (field && typeof field === 'object' && !Array.isArray(field) && !validReference(field, 'object') && !validReference(field, 'element') && Object.keys(field).length) {
      writeUserText(attributes, field, path);
    } else if (field !== undefined) {
      attributes.setUserString(path, typeof field === 'string' ? field : JSON.stringify(field));
    }
  }
}

export async function exportRhino(entries: Iterable<RhinoEntry> | AsyncIterable<RhinoEntry>,
  unit: Project['units'], upAxis: Project['upAxis'], report: (progress: { phase: string }) => void = () => {}) {
  const rhino = await rhinoModule();
  const document = new rhino.File3dm();
  const layers = document.layers;
  const layerIndexes = new Map<string, { index: number; id: string }>();
  function layerIndex(path: string) {
    const segments = path.split('::').filter(Boolean);
    let parent: { index: number; id: string } | undefined;
    let key = '';
    for (const name of segments) {
      key = key ? key + '::' + name : name;
      if (!layerIndexes.has(key)) {
        const color = { r: 0, g: 0, b: 0, a: 255 };
        const index = parent ? layers.addLayer(name, color, parent.id) : layers.addLayer(name, color);
        if (index < 0) throw new Error('Could not create Rhino layer ' + key);
        const saved = layers.findIndex(index);
        try { layerIndexes.set(key, { index, id: saved.id }); }
        finally { deleteRhinoHandle(saved); }
      }
      parent = layerIndexes.get(key);
    }
    return parent?.index;
  }
  const failures = [];
  let exportedCount = 0;
  try {
    document.settings.modelUnitSystem = rhino.UnitSystem[units[unit] ?? 'Millimeters'];
    for await (const { step, record, failure } of entries) {
      const { id } = record;
      const name = typeof record.name === 'string' ? record.name : undefined;
      if (failure) {
        failures.push({ id, name, message: failure });
        continue;
      }
      const owned: unknown[] = [];
      const own: Own = value => { owned.push(value); return value; };
      const objects = own(document.objects);
      try {
        if (!step) throw new Error('Native STEP geometry is required for 3DM export.');
        const { oc, replicad } = await openCascade();
        const shape = own(await replicad.importSTEP(new Blob([step])));
        const faces = explore(oc, shape.wrapped, 'TopAbs_FACE', item => oc.TopoDS.Face(item), own);
        const geometry = faces.length ? convertBrep(oc, rhino, faces, own) : convertStandaloneCurve(oc, rhino, shape.wrapped, own);
        if (upAxis === 'Y') {
          const axis = own(rhino.Vector3d.create(1, 0, 0));
          const origin = own(rhino.Point3d.create(0, 0, 0));
          const rotation = own(rhino.Transform.rotation(Math.PI / 2, axis, origin));
          if (!geometry.transform(rotation)) throw new Error('Could not convert project Y-up geometry to Rhino Z-up.');
        }
        const attributes = own(new rhino.ObjectAttributes());
        attributes.name = name ?? id;
        const { color } = record;
        if (typeof color === 'string' && /^#[\da-f]{6}$/i.test(color)) {
          const [r, g, b] = [1, 3, 5].map(index => parseInt(color.slice(index, index + 2), 16));
          attributes.colorSource = rhino.ObjectColorSource.ColorFromObject;
          attributes.objectColor = { r, g, b, a: 255 };
        }
        const index = typeof record.layer === 'string' ? layerIndex(record.layer) : undefined;
        if (index !== undefined) attributes.layerIndex = index;
        writeUserText(attributes, record);
        const objectId = geometry instanceof rhino.Brep ? objects.addBrep(geometry, attributes) : objects.addCurve(geometry, attributes);
        if (!objectId || objectId === '00000000-0000-0000-0000-000000000000') {
          throw new Error('Could not add the geometry to the Rhino document.');
        }
        exportedCount++;
      } catch (error) {
        failures.push({ id, name, message: error instanceof Error ? error.message : String(error) });
      } finally {
        for (const value of owned.reverse()) deleteRhinoHandle(value);
      }
    }
    if (!exportedCount) return { exportedCount, failures };
    const options = new rhino.File3dmWriteOptions();
    try {
      options.version = 8;
      report({ phase: 'Writing 3DM archive' });
      const data = document.toByteArray(options);
      if (!data?.length) throw new Error('Could not serialize the Rhino document.');
      return { data, exportedCount, failures };
    } finally {
      deleteRhinoHandle(options);
    }
  } finally {
    deleteRhinoHandle(layers);
    deleteRhinoHandle(document);
  }
}
