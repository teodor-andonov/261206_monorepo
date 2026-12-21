import { hasTag, interiorRuns } from './fin-guides.js';
import { finElevation, taperedProfile } from './fin-profile.js';

export const upperSmallFin = {
  type: 'upper-small-fin',
  label: 'Upper small fins',
  parameter: 'upperSmallFin',
  file: 'fins-upper-small.js',
  runs(records, dimensions, tolerance) {
    const cells = records.filter((cell) => cell.type === 'grid cell' &&
      cell['facade-area'] === 'top' && cell.corners &&
      (hasTag(cell, 'cladding_profiled-alum') || hasTag(cell, 'mep')));
    return interiorRuns(cells, dimensions.interiorCount, tolerance);
  },
  profile(nodes, dimensions, tolerance) {
    return taperedProfile(finElevation(nodes, dimensions, tolerance), dimensions, tolerance);
  },
};
