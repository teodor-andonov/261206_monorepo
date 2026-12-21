import { edgeRuns, hasTag, verticalEdges } from './fin-guides.js';
import { finElevation, roundedProfile } from './fin-profile.js';
import { finCompute } from './compute.js';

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

export const { controls, run } = finCompute(roundedCanopyFin, {
  width: 200, depthBottom: 1000, depthTop: 2000, topRise: 100, frontInset: 100, startRise: 500, radius: 1500,
}, '#6f7b99');
