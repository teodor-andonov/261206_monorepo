import { modelEngine, rhinoModule } from './engines.ts';
import { exactRhinoGeometry, importRhinoGeometry } from './rhino-exact.ts';
import type { Curve, Mesh } from 'rhino3dm';
import { isRecord, type Project } from '../project/objects/project.ts';
import type { DisplayPart } from './display-geometry.ts';
import { deleteRhinoHandle } from './rhino-handles.ts';

const unitToMillimetres = [
  ['Millimeters', 1], ['Centimeters', 10], ['Meters', 1000], ['Inches', 25.4], ['Feet', 304.8],
] as const;
const millimetresByUnit = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
type Point = [number, number, number];
type ConvertPoint = (point: unknown) => Point;

function point(p: unknown): Point {
  if (!isRecord(p)) throw new Error('Invalid Rhino point.');
  const x = p.X ?? p.x, y = p.Y ?? p.y, z = p.Z ?? p.z;
  if (typeof x !== 'number' || typeof y !== 'number' || typeof z !== 'number') throw new Error('Invalid Rhino point coordinates.');
  return [x, y, z];
}

function curveLines(curve: Curve, convert: ConvertPoint, tolerance: number) {
  const domain = curve.domain;
  const start = 't0' in domain && typeof domain.t0 === 'number' ? domain.t0 : domain.T0;
  const end = 't1' in domain && typeof domain.t1 === 'number' ? domain.t1 : domain.T1;
  const at = (t: number) => convert(curve.pointAt(t));
  const lines: number[] = [];
  const linear = curve.isLinear();
  function append(a: number, first: Point, b: number, last: Point, depth: number) {
    if (!linear && depth < 10) {
      const fractions = [0.25, 0.5, 0.75];
      const samples = fractions.map((t) => at(a + (b - a) * t));
      if (samples.some((sample, index) => Math.hypot(...sample.map((value, axis) =>
        value - (first[axis] + fractions[index] * (last[axis] - first[axis])))) > tolerance)) {
        const middle = (a + b) / 2;
        append(a, first, middle, samples[1], depth + 1);
        append(middle, samples[1], b, last, depth + 1);
        return;
      }
    }
    lines.push(...first, ...last);
  }
  append(start, at(start), end, at(end), 0);
  return lines;
}

export async function readRhino(bytes: Uint8Array | undefined, projectUnits: Project['units'], upAxis: Project['upAxis'],
  companions: Readonly<Record<string, string>> = {}) {
  if (!bytes) throw new Error('The Rhino Model needs a .3dm source path in its file setting.');
  const rhino = await rhinoModule();
  const document = rhino.File3dm.fromByteArray(bytes);
  if (!document) throw new Error('Unable to open Rhino geometry.');
  try {
    const units = document.settings.modelUnitSystem;
    const unit = unitToMillimetres.find(([key]) => rhino.UnitSystem[key] === units);
    if (!unit) throw new Error('Unsupported Rhino model units. Set the units explicitly in Rhino.');
    const scale = unit[1] / (millimetresByUnit[projectUnits] ?? 1);
    const convert: ConvertPoint = (p) => {
      const [x, y, z] = point(p).map((value) => value * scale);
      return upAxis === 'Y' ? [x, z, -y] : [x, y, z];
    };
    const settings = document.settings;
    const tolerance = Math.max(1e-7, settings.modelAbsoluteTolerance * scale);
    deleteRhinoHandle(settings);
    const records = [];
    const objects = document.objects;
    const layers = document.layers;
    const layerInfo = new Map<string, { name: string; index: number; parent: string }>();
    for (const layer of layers) {
      layerInfo.set(layer.id, { name: layer.name, index: layer.index, parent: layer.parentLayerId });
      deleteRhinoHandle(layer);
    }
    const layerPaths = new Map([...layerInfo.values()].map((layer) => {
      const names = [layer.name];
      const visited = new Set<string>();
      let parent = layer.parent;
      while (!visited.has(parent)) {
        const entry = layerInfo.get(parent);
        if (!entry) break;
        visited.add(parent);
        names.unshift(entry.name);
        parent = entry.parent;
      }
      return [layer.index, { name: layer.name, path: names.join('::') }] as const;
    }));
    let index = 0;
    for (const item of objects) {
      index++;
      const geometry = item.geometry;
      const attributes = item.attributes;
      const id = String(attributes.objectId);
      const metadata: Record<string, string> = {};
      for (const entry of attributes.getUserStrings()) {
        if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
          Object.defineProperty(metadata, entry[0], { value: entry[1], enumerable: true, configurable: true });
        }
      }
      const layer = layerPaths.get(attributes.layerIndex);
      let native: ReturnType<typeof exactRhinoGeometry> | undefined;
      let exactError: string | undefined;
      if (!Object.hasOwn(companions, id)) {
        try { native = exactRhinoGeometry(rhino, geometry, convert, scale, tolerance); }
        catch (error) { exactError = error instanceof Error ? error.message : String(error); }
      }
      const meshes: Mesh[] = [];
      const boundaries = [];
      if (geometry instanceof rhino.Mesh) meshes.push(geometry);
      if (geometry instanceof rhino.Brep) {
        const faces = geometry.faces;
        for (let face = 0; face < faces.count; face++) {
          const nativeFace = faces.get(face);
          const mesh = nativeFace.getMesh(rhino.MeshType.Render) ?? nativeFace.getMesh(rhino.MeshType.Any);
          if (mesh) meshes.push(mesh);
        }
        const edges = geometry.edges;
        for (let index = 0; index < edges.count; index++) {
          const edge = edges.get(index);
          if (edge.adjacentFaces().length !== 0) boundaries.push(...curveLines(edge, convert, scale));
        }
      }
      const parts: DisplayPart[] = [];
      for (const mesh of meshes) {
        const positions: number[] = [];
        const indices: number[] = [];
        for (let vertex = 0; vertex < mesh.vertices.count; vertex++) positions.push(...convert(mesh.vertices.get(vertex)));
        for (let face = 0; face < mesh.faces.count; face++) {
          const value = mesh.faces.get(face);
          const coordinates: readonly unknown[] = Array.isArray(value) ? value : [value.A, value.B, value.C, value.D];
          const [a, b, c, d] = coordinates;
          if (typeof a !== 'number' || typeof b !== 'number' || typeof c !== 'number') throw new Error('Invalid Rhino mesh face.');
          indices.push(a, b, c);
          if (typeof d === 'number' && d !== c && d >= 0) indices.push(a, c, d);
        }
        parts.push({ positions: Float32Array.from(positions), indices: Uint32Array.from(indices),
          ...(geometry instanceof rhino.Brep && { inferEdges: false }) });
      }
      if (geometry instanceof rhino.Brep && !parts.length && companions[id]) {
        const engine = await modelEngine('replicad');
        const shape = await engine.importStep(companions[id]);
        try { parts.push({ ...engine.mesh(shape, 0.5), lines: undefined, inferEdges: false }); }
        finally { shape.delete(); }
      }
      let diagnostic = exactError;
      if (!parts.length && native?.kind === 'brep') {
        try {
          const engine = await modelEngine('smlib');
          const shape = importRhinoGeometry(engine.cad, native);
          if (!(shape instanceof engine.cad.Shape)) {
            for (const part of shape) part.dispose();
            throw new Error('Expected a single Rhino B-rep.');
          }
          try { parts.push({ ...engine.mesh(shape, 0.5), lines: undefined }); }
          finally {
            if ('dispose' in shape && typeof shape.dispose === 'function') shape.dispose();
          }
        } catch (error) {
          diagnostic = 'Surface preview unavailable: ' + (error instanceof Error ? error.message : String(error));
        }
      }
      if (boundaries.length) {
        if (!parts.length && !diagnostic) diagnostic = 'Surface preview unavailable. Showing Rhino B-rep edges.';
        parts.push({ lines: Float32Array.from(boundaries), boundary: true });
      }
      if (geometry instanceof rhino.Curve) {
        parts.push({ lines: Float32Array.from(curveLines(geometry, convert, scale)) });
      }
      if (geometry instanceof rhino.Point) parts.push({ points: Float32Array.from(convert(geometry.location)) });
      if (!parts.length && companions[id]) {
        const engine = await modelEngine('replicad');
        const shape = await engine.importStep(companions[id]);
        try { parts.push(engine.mesh(shape, 0.5)); }
        finally { shape.delete(); }
      }
      if (!parts.length && !diagnostic) diagnostic = 'No supported preview geometry.';
      const record = {
        id, name: attributes.name || 'Reference ' + index, role: 'input',
        type: geometry.constructor.name, layer: layer?.path,
        groups: (attributes.getGroupList() ?? []).map(String),
        parts, diagnostic, native, exactError,
      };
      const userText = Object.fromEntries(Object.entries(metadata).filter(([key]) =>
        Object.hasOwn(record, key) || ['shape', 'modelId', 'rhinoGuid', 'stepSource', 'userText', 'attributes', 'relationships', 'provenance'].includes(key)));
      const properties = Object.fromEntries(Object.entries(metadata).filter(([key]) => !Object.hasOwn(userText, key)));
      records.push({ ...properties, ...record, ...(Object.keys(userText).length && { userText }) });
    }
    return records;
  } finally {
    deleteRhinoHandle(document);
  }
}
