import { edgeRuns, hasTag, verticalEdges } from './fin-guides.js';
import { finElevation, taperedProfile } from './fin-profile.js';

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
