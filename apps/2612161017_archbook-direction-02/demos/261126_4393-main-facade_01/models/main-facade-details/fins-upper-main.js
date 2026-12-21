import { edgeRuns, verticalEdges } from './fin-guides.js';
import { finElevation, roofProfile } from './fin-profile.js';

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
