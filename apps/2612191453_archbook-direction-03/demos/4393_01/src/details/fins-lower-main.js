import { edgeRuns, hasTag, verticalEdges } from './fin-guides.js';
import { finElevation, taperedProfile } from './fin-profile.js';
import { finCompute } from './compute.js';

export const lowerMainFin = {
  type: 'lower-main-fin',
  label: 'Lower main fins',
  parameter: 'lowerMainFin',
  file: 'fins-lower-main.js',
  runs(records, dimensions, tolerance) {
    const edges = verticalEdges(records, 'bot').filter((edge) =>
      !hasTag(edge, 'canopy-fins') && !hasTag(edge, 'entrance-canopy') &&
      Object.values(edge.sourcePriority ?? {}).some((value) => String(value).trim().toLowerCase() === 'a'));
    return edgeRuns(edges, tolerance);
  },
  profile(nodes, dimensions, tolerance) {
    return taperedProfile(finElevation(nodes, dimensions, tolerance), dimensions, tolerance);
  },
};

export const { controls, run } = finCompute(lowerMainFin, {
  width: 200, depthBottom: 200, depthTop: 2000, topRise: 100, frontInset: 100,
}, '#a36652');
