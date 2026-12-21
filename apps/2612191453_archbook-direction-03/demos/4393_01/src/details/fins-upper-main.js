import { edgeRuns, verticalEdges } from './fin-guides.js';
import { finElevation, roofProfile } from './fin-profile.js';
import { finCompute } from './compute.js';

export const upperMainFin = {
  type: 'upper-main-fin',
  label: 'Upper main fins',
  parameter: 'upperMainFin',
  file: 'fins-upper-main.js',
  runs(records, dimensions, tolerance) {
    return edgeRuns(verticalEdges(records, 'top'), tolerance);
  },
  profile(nodes, dimensions, tolerance) {
    return roofProfile(finElevation(nodes, dimensions, tolerance), dimensions, tolerance);
  },
};

export const { controls, run } = finCompute(upperMainFin, {
  width: 200, depthBottom: 200, depthTop: 3500, topRise: 100, frontInset: 100, roofReturn: 7500, roofHeight: 1250,
}, '#b68755');
