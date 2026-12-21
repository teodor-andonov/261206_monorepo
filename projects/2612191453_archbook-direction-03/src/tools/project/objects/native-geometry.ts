import { modelEngine, rhinoModule, type ReplicadEngine, type SmlibEngine } from '../../model/engines.ts';
import { readRhino } from '../../model/rhino-source.ts';
import { readStepCompanion } from '../../model/step-companion.ts';
import { geometryOf } from './dataset.ts';
import type { Shape } from '@classcad/smlibwasm';
import type { AnyShape } from 'replicad';
import type { DisplayPart } from '../../model/display-geometry.ts';
import type { Project } from './project.ts';
import type { Snapshot } from './snapshots.ts';

const millimetres = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
type State = { snapshots: ReadonlyMap<string, Snapshot> };
type Retained = State & {
  stages: ReadonlyMap<string, State & { good?: { preceding: ReadonlyMap<string, Snapshot>; outputs: ReadonlyMap<string, Snapshot> } }>;
};
type Owned = (
  { name: 'smlib'; engine: SmlibEngine; shape: Shape } |
  { name: 'replicad'; engine: ReplicadEngine; shape: AnyShape }
) & { tolerance: number; display?: DisplayPart };
type Smlib = SmlibEngine & { own<T extends Shape>(shape: T, tolerance?: number): T };
type Replicad = ReplicadEngine & { own<T extends AnyShape>(shape: T, tolerance?: number): T };

export function createNativeGeometry() {
  const owned = new Map<unknown, Owned>();
  let smlib: Promise<Smlib> | undefined;
  let replicad: Promise<Replicad> | undefined;

  function checkTolerance(tolerance: number) {
    if (!(Number.isFinite(tolerance) && tolerance > 0)) throw new Error('Mesh tolerance must be positive.');
  }

  function engine(name: 'smlib'): Promise<Smlib>;
  function engine(name: 'replicad'): Promise<Replicad>;
  function engine(name: string): Promise<Smlib | Replicad>;
  async function engine(name: string) {
    if (name === 'smlib') {
      return smlib ??= modelEngine(name).then(engine => Object.freeze({
        ...engine,
        own<T extends Shape>(shape: T, tolerance = 0.5) {
          if (!(shape instanceof engine.cad.Shape)) throw new Error('Expected native smlib geometry.');
          checkTolerance(tolerance);
          if (!owned.has(shape)) owned.set(shape, { name, engine, shape, tolerance });
          return shape;
        },
      }));
    }
    if (name === 'replicad') {
      return replicad ??= modelEngine(name).then(engine => Object.freeze({
        ...engine,
        own<T extends AnyShape>(shape: T, tolerance = 0.5) {
          if (!(shape instanceof engine.cad.Shape)) throw new Error('Expected native replicad geometry.');
          checkTolerance(tolerance);
          if (!owned.has(shape)) owned.set(shape, { name, engine, shape, tolerance });
          return shape;
        },
      }));
    }
    throw new Error('Unsupported engine: ' + name);
  }

  const api = {
    engine,
    rhino: rhinoModule,
    readRhino,
    readStepCompanion,
  };

  function prune(...roots: (Retained | undefined)[]) {
    const keep = new Set<unknown>();
    const seen = new Set<Snapshot>();
    function visit(state: Snapshot) {
      if (seen.has(state)) return;
      seen.add(state);
      for (const dependent of state.references.values()) visit(dependent);
      const data = state.data;
      if ('elements' in data) {
        for (const element of data.elements) {
          for (const body of geometryOf(data, element)) keep.add(body);
        }
      }
    }
    for (const result of roots) {
      if (!result) continue;
      for (const state of result.snapshots.values()) visit(state);
      for (const stage of result.stages.values()) {
        for (const state of stage.snapshots.values()) visit(state);
        for (const state of stage.good?.preceding.values() ?? []) visit(state);
        for (const state of stage.good?.outputs.values() ?? []) visit(state);
      }
    }
    for (const [key, entry] of owned) {
      if (keep.has(key)) continue;
      owned.delete(key);
      const { shape } = entry;
      if ('dispose' in shape && typeof shape.dispose === 'function') shape.dispose();
      else if ('delete' in shape && typeof shape.delete === 'function') shape.delete();
    }
  }

  function display(shape: unknown) {
    const entry = owned.get(shape);
    if (!entry) throw new Error('Native geometry is no longer available.');
    entry.display ??= entry.name === 'smlib' ? entry.engine.mesh(entry.shape, entry.tolerance) :
      entry.engine.mesh(entry.shape, entry.tolerance);
    return entry.display;
  }

  async function step(shapes: readonly unknown[], names?: readonly string[],
    project: Pick<Project, 'units' | 'upAxis'> = { units: 'mm', upAxis: 'Z' }) {
    const entries = shapes.map(shape => owned.get(shape));
    const first = entries[0];
    const mixed = () => new Error('Select native geometry from a single CAD engine for STEP export.');
    if (!first) throw mixed();
    const scale = millimetres[project.units];
    const rotate = project.upAxis === 'Y';
    if (first.name === 'smlib') {
      const { cad, exportStep } = first.engine;
      const bodies = entries.map(entry => {
        if (entry?.name !== 'smlib') throw mixed();
        return entry.shape;
      });
      if (scale === 1 && !rotate) return exportStep(bodies, names);
      return cad.scope(() => exportStep(bodies.map(shape => {
        const scaled = scale === 1 ? shape : shape.scale(scale);
        return rotate ? scaled.rotate(cad.X, 90) : scaled;
      }), names));
    }
    const { exportStep } = first.engine;
    const bodies = entries.map(entry => {
      if (entry?.name !== 'replicad') throw mixed();
      return entry.shape;
    });
    if (scale === 1 && !rotate) return exportStep(bodies, names);
    const transformed: AnyShape[] = [];
    try {
      for (const shape of bodies) {
        const index = transformed.push(shape.clone()) - 1;
        if (scale !== 1) transformed[index] = transformed[index].scale(scale);
        if (rotate) transformed[index] = transformed[index].rotate(90, [0, 0, 0], [1, 0, 0]);
      }
      return await exportStep(transformed, names);
    } finally {
      for (const shape of transformed) shape.delete();
    }
  }

  return { api: Object.freeze(api), owns: (shape: unknown) => owned.has(shape), display, prune, step };
}
