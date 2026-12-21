import type { ModelContents } from 'archbook';
import type { Edge, Shell } from '@classcad/smlibwasm';
import type { measure } from './facade-geometry.ts';

export type Models<Values extends object> = Record<string, ModelContents<Values>>;
export type Boundary = { geometry: readonly Edge[] };
export type HostSurface = { geometry: readonly Shell[] };
export type GridEdge = Boundary & {
  direction: 'horizontal' | 'vertical';
  floor: number;
  bay: number;
  outward: [number, number, number];
  lengthMm: number;
};
export type Cell = ReturnType<typeof measure> & {
  floor: number;
  bay: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  jointOverride?: number;
};
export type ClassifiedCell = Cell & {
  panelClass: string;
  glazingLimitMm: number;
  planarityColor: string;
  glazed: boolean;
};
export type PanelSchedule = Pick<ClassifiedCell, 'floor' | 'bay' | 'widthMm' | 'heightMm' | 'areaM2' | 'panelClass' | 'glazed'> & {
  joint: number;
  cellPlanarityMm: number;
};
export type FrameSchedule = { memberType: string; widthMm: number; depthMm: number };
