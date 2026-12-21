import type { Edge, Part, Shape, ShapeList, Shell, Wire } from '@classcad/smlibwasm';
import type { AnyShape } from 'replicad';
import type { RhinoModule } from 'rhino3dm';

export type Geometry = Shape | AnyShape;
export type ObjectReference = { objectId: string; elementId?: string };
export type PropertyType = 'number' | 'text' | 'boolean' | 'data' | 'object' | 'element' | 'file' | 'geometry';
export type PropertyDefinition = PropertyType | { type: PropertyType; label?: string };
export interface ModelContents<Values extends object = Record<string, unknown>> {
  schema: Readonly<Record<string, PropertyDefinition>>;
  elements: readonly { id: string; values: Readonly<Values> }[];
}

type Dimensions = { width: number; height: number };
export type CanvasItem = { id: string; x: number; y: number; scale?: number; [property: string]: unknown } & (
  { type: 'line'; x2: number; y2: number } |
  ({ type: 'rect' | 'ellipse' } & Dimensions) |
  { type: 'text'; text: string } |
  { type: 'path'; points: readonly (readonly [number, number])[] } |
  ({ type: 'image'; file: string } & Dimensions) |
  { type: 'table'; headers: readonly unknown[]; rows: readonly (readonly unknown[])[] } |
  ({ type: 'view' | 'canvas'; ref: ObjectReference } & Dimensions) |
  { type: 'group'; items: readonly CanvasItem[] }
);
export interface CanvasContents {
  items: readonly CanvasItem[];
  width?: number;
  height?: number;
}

export type ComputeResult = Readonly<Record<string, ModelContents | CanvasContents>>;
type Field = { key: string; label?: string; required?: boolean };
export type TableColumn = { key: string; label?: string; type: 'text' | 'number' | 'boolean'; required?: boolean };
export type ComputeControl =
  | { type: 'group'; label?: string; controls: ComputeControls }
  | (Field & (
    { type: 'object'; objectType?: 'Model' | 'Compute' | 'View' | 'Canvas'; collection?: 'list' | 'map';
      intent?: 'read' | 'write'; default?: string | readonly string[] | Record<string, string> } |
    { type: 'number'; default?: number; min?: number; max?: number; step?: number } |
    { type: 'boolean'; default?: boolean } |
    { type: 'text'; default?: string } |
    { type: 'options'; options: readonly (string | number | boolean |
      { value: string | number | boolean; label?: string })[]; default?: string | number | boolean } |
    { type: 'file'; suffix?: string; default?: string } |
    { type: 'element'; default?: ObjectReference } |
    { type: 'selection'; default?: readonly ObjectReference[] } |
    { type: 'table'; columns?: readonly TableColumn[]; default?: readonly Record<string, unknown>[]; [property: string]: unknown } |
    { type: 'action' | 'feedback' }
  ));
export type ComputeControls = readonly ComputeControl[];

type Point = [number, number, number];
type RhinoCurve =
  | { kind: 'line'; points: [Point, Point] }
  | { kind: 'polyline'; points: Point[] }
  | { kind: 'arc'; center: Point; start: Point; tangent: Point; angle: number }
  | { kind: 'nurbs'; degree: number; knots: number[]; points: Point[]; weights: number[] | null };
type RhinoBrep = { kind: 'brep'; data: string };
type DisplayPart = {
  positions?: Float32Array; indices?: Uint32Array; lines?: Float32Array; points?: Float32Array;
  inferEdges?: boolean; boundary?: boolean;
};
interface RhinoRecord {
  [property: string]: unknown;
  id: string;
  name: string;
  layer?: string;
  groups: string[];
  parts: DisplayPart[];
  native?: RhinoCurve | RhinoBrep;
  diagnostic?: string;
  exactError?: string;
}
interface SmlibEngine {
  name: 'smlib';
  cad: typeof import('@classcad/smlibwasm');
  own<T extends Shape>(shape: T, tolerance?: number): T;
  importRhino(geometry: Exclude<RhinoCurve, { kind: 'polyline' }>): Edge;
  importRhino(geometry: RhinoCurve | RhinoBrep): Edge | Wire | Part | Shell | ShapeList<Part | Shell>;
  importStep(data: string | Uint8Array): Edge | Wire | Part | Shell | ShapeList<Part | Shell>;
  exportStep(shapes: readonly Shape[], names?: readonly string[]): string;
  mesh(shape: Shape, tolerance: number): DisplayPart;
}
interface ReplicadEngine {
  name: 'replicad';
  cad: typeof import('replicad');
  own<T extends AnyShape>(shape: T, tolerance?: number): T;
  importStep(data: string | Uint8Array): Promise<AnyShape>;
  exportStep(shapes: readonly AnyShape[], names?: readonly string[]): Promise<string>;
  mesh(shape: AnyShape, tolerance: number): DisplayPart;
}

export type ProjectUnits = 'mm' | 'cm' | 'm' | 'in' | 'ft';
export type ProjectUpAxis = 'Y' | 'Z';
export interface ComputeCad {
  engine(name: 'smlib'): Promise<SmlibEngine>;
  engine(name: 'replicad'): Promise<ReplicadEngine>;
  rhino(): Promise<RhinoModule>;
  readRhino(bytes: Uint8Array | undefined, units: ProjectUnits, upAxis: ProjectUpAxis,
    companions?: Readonly<Record<string, string>>): Promise<RhinoRecord[]>;
  readStepCompanion(file: { name: string; data: string; sidecar: unknown }): Promise<Record<string, string>>;
}

interface Files {
  get(path: string): string | Uint8Array | undefined;
}

interface InputsContext<Config, Inputs> {
  config: Config;
  input: Readonly<Inputs>;
}
export interface ComputeContext<Config = Record<string, unknown>, Inputs = ComputeResult>
  extends InputsContext<Config, Inputs> {
  targets: readonly string[];
  files: Files & { has(path: string): boolean };
  cad: ComputeCad;
  project: Readonly<{ units: ProjectUnits; upAxis: ProjectUpAxis }>;
}
export interface ComputeActionContext<Config = Record<string, unknown>, Inputs = ComputeResult>
  extends InputsContext<Config, Inputs> {
  selection: readonly ObjectReference[];
  stage: string;
  files: Files;
}
export interface ComputeActionResult<Config = Record<string, unknown>> {
  kind: 'action-result';
  parameters: Config;
  feedback?: string;
}
