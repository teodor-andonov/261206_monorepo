import { isRecord } from '../project/objects/project.ts';

export type DisplayPart = {
  positions?: Float32Array;
  indices?: Uint32Array;
  lines?: Float32Array;
  points?: Float32Array;
  inferEdges?: boolean;
  boundary?: boolean;
};

export function isDisplayPart(value: unknown): value is DisplayPart {
  return isRecord(value) &&
    (value.positions !== undefined || value.lines !== undefined || value.points !== undefined) &&
    (value.positions === undefined) === (value.indices === undefined) &&
    (value.positions === undefined || value.positions instanceof Float32Array) &&
    (value.indices === undefined || value.indices instanceof Uint32Array) &&
    (value.lines === undefined || value.lines instanceof Float32Array) &&
    (value.points === undefined || value.points instanceof Float32Array) &&
    (value.inferEdges === undefined || typeof value.inferEdges === 'boolean') &&
    (value.boundary === undefined || typeof value.boundary === 'boolean');
}
