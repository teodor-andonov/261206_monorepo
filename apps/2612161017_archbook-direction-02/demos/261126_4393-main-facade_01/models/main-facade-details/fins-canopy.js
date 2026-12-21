import { edgeRuns, hasTag, verticalEdges } from './fin-guides.js';
import { finElevation, roundedProfile } from './fin-profile.js';

export const roundedCanopyFin = {
  type: 'rounded-canopy-fin',
  label: 'Rounded canopy fins',
  parameter: 'roundedCanopyFin',
  file: 'fins-canopy.js',
  runs(records, dimensions, tolerance) {
    return edgeRuns(verticalEdges(records, 'bot').filter((edge) => hasTag(edge, 'canopy-fins')), tolerance);
  },
  profile(nodes, dimensions, tolerance) {
    return roundedProfile(finElevation(nodes, dimensions, tolerance), dimensions, tolerance);
  },
};
