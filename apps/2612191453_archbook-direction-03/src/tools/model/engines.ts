import { importRhinoGeometry } from './rhino-exact.ts';
import type { Edge, Shape } from '@classcad/smlibwasm';
import type { AnyShape } from 'replicad';
import type { OpenCascadeInstance } from 'replicad-opencascadejs';
import type { RhinoModule } from 'rhino3dm';
import type { DisplayPart } from './display-geometry.ts';

let cascade: Promise<{ oc: OpenCascadeInstance; replicad: typeof import('replicad') }> | undefined;
let rhino: Promise<RhinoModule> | undefined;
let smlib: Promise<typeof import('@classcad/smlibwasm')> | undefined;

export function openCascade() {
  return cascade ??= Promise.all([import('replicad'), import('replicad-opencascadejs')]).then(async ([replicad, factory]) => {
    const oc = await factory.default();
    replicad.setOC(oc);
    return { oc, replicad };
  });
}

export function rhinoModule() {
  return rhino ??= import('rhino3dm').then(({ default: factory }) => factory());
}

function curvePreview(edges: Iterable<Edge>, tolerance: number) {
  const lines: number[] = [];
  for (const edge of edges) {
    const start = edge.start.toArray();
    const end = edge.end.toArray();
    if (edge.geomType === 'line') {
      lines.push(...start, ...end);
      continue;
    }
    // Start with several spans so an inflection or a closed endpoint pair
    // cannot make the entire curve look flat to a single midpoint check.
    function appendSpan(from: number, a: readonly number[], to: number, b: readonly number[], depth: number) {
      const middle = (from + to) / 2;
      const point = edge.pointAt(middle).toArray();
      const deviation = Math.hypot(...point.map((value, axis) => value - (a[axis] + b[axis]) / 2));
      if (deviation > tolerance && depth < 7) {
        appendSpan(from, a, middle, point, depth + 1);
        appendSpan(middle, point, to, b, depth + 1);
      } else {
        lines.push(...a, ...b);
      }
    }
    let last = start;
    for (let span = 1; span <= 4; span++) {
      const next = span === 4 ? end : edge.pointAt(span / 4).toArray();
      appendSpan((span - 1) / 4, last, span / 4, next, 0);
      last = next;
    }
  }
  return { lines: Float32Array.from(lines) };
}

async function smlibEngine() {
  const cad = await (smlib ??= import('@classcad/smlibwasm'));
  const isCurve = (shape: Shape) => shape instanceof cad.Edge || shape instanceof cad.Wire;
  return {
    name: 'smlib' as const,
    cad,
    importRhino: (geometry: Parameters<typeof importRhinoGeometry>[1]) => importRhinoGeometry(cad, geometry),
    importStep(data: string | Uint8Array) {
      const { bodies, curves } = cad.fromStepModel(data);
      if (!bodies.length && curves.length === 1) return curves[0].shape;
      for (const { shape } of curves) shape.dispose();
      if (!bodies.length) throw new Error('STEP input must contain a body or a single standalone curve.');
      return bodies.length === 1 ? bodies[0] : bodies;
    },
    exportStep: (shapes: readonly Shape[], names?: readonly string[]) => {
      if (!names) return cad.toStep(shapes);
      const named: (InstanceType<typeof cad.StepCurve> | InstanceType<typeof cad.Part> | InstanceType<typeof cad.Shell>)[] = [];
      try {
        for (const [index, shape] of shapes.entries()) {
          if (isCurve(shape)) named.push(new cad.StepCurve(names[index], shape));
          else if (shape instanceof cad.Part || shape instanceof cad.Shell) named.push(shape.named(names[index]));
          else throw new Error('Expected a native body or curve for named STEP export.');
        }
        return cad.toStep(named, { assembly: true, name: 'Archbook' });
      } finally {
        for (const item of named) if (!(item instanceof cad.StepCurve)) item.dispose();
      }
    },
    mesh(shape: Shape, tolerance: number): DisplayPart {
      if (shape instanceof cad.Wire) return curvePreview(shape.edges(), tolerance);
      if (shape instanceof cad.Edge) return curvePreview([shape], tolerance);
      const mesh = shape.mesh(tolerance, 0.25);
      try {
        return {
          positions: Float32Array.from(mesh.vertices),
          indices: Uint32Array.from(mesh.triangles),
          ...curvePreview(shape instanceof cad.Part || shape instanceof cad.Shell || shape instanceof cad.Face ?
            shape.edges({ seams: true }) : shape.edges(), tolerance),
          inferEdges: false,
        };
      } finally {
        mesh.dispose();
      }
    },
  };
}

async function replicadEngine() {
  const { replicad: cad } = await openCascade();
  return {
    name: 'replicad' as const,
    cad,
    importStep: (data: string | Uint8Array) => cad.importSTEP(new Blob([typeof data === 'string' ? data : new Uint8Array(data)])),
    exportStep: async (shapes: readonly AnyShape[], names?: readonly string[]) => {
      if (!names && shapes.length === 1 && 'blobSTEP' in shapes[0]) return shapes[0].blobSTEP().text();
      return cad.exportSTEP(shapes.map((shape, index) => ({ shape, name: names?.[index] }))).text();
    },
    mesh(shape: AnyShape, tolerance: number): DisplayPart {
      const mesh = shape.mesh({ tolerance, angularTolerance: 0.25 });
      return {
        positions: Float32Array.from(mesh.vertices),
        indices: Uint32Array.from(mesh.triangles),
        lines: Float32Array.from(shape.meshEdges({ tolerance }).lines),
      };
    },
  };
}

export type SmlibEngine = Awaited<ReturnType<typeof smlibEngine>>;
export type ReplicadEngine = Awaited<ReturnType<typeof replicadEngine>>;
export function modelEngine(name: 'smlib'): Promise<SmlibEngine>;
export function modelEngine(name: 'replicad'): Promise<ReplicadEngine>;
export function modelEngine(name: string): Promise<SmlibEngine | ReplicadEngine>;
export async function modelEngine(name: string) {
  if (name === 'smlib') return smlibEngine();
  if (name === 'replicad') return replicadEngine();
  throw new Error('Unsupported engine: ' + name);
}
