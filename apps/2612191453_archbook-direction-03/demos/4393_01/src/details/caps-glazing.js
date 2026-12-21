import { hasTag, verticalEdges } from './fin-guides.js';
import { add, cross, edgeFrame, scale, subtract, unit } from './member.js';
import { shellBetweenProfiles } from './detail-surfaces.js';
import { detailCompute } from './compute.js';

export const { controls, run } = detailCompute({
  type: 'glazing-cap', label: 'Glazing caps', file: 'caps-glazing.js', color: '#92aab5',
  defaults: { width: 100, offset: 15, returnDepth: 15, excludedCourse: 11 },
  jobs: (records, dimensions, tolerance) => glazingCapSources(records, dimensions).map(edge => ({
    sources: [edge], parts: cad => [{ shape: buildGlazingCap(cad, edge, dimensions, tolerance) }],
  })),
});

export function glazingCapSources(records, { excludedCourse }) {
  return verticalEdges(records, 'bot').filter((edge) =>
    edge.v !== excludedCourse && !hasTag(edge, 'entrance-canopy') &&
    !Object.values(edge.sourcePriority ?? {}).some((value) => String(value).trim().toLowerCase() === 'a'));
}

export function buildGlazingCap(cad, edge, { width, offset, returnDepth }, tolerance) {
  const { start, end, normals } = edgeFrame(edge, tolerance);
  const centres = [start, end].map((point, index) => add(point, scale(normals[index], offset)));
  const axis = unit(subtract(centres[1], centres[0]));
  const [bottom, top] = centres.map((centre, index) => {
    const normal = normals[index];
    const half = scale(unit(cross(axis, normal)), width / 2);
    const left = subtract(centre, half);
    const right = add(centre, half);
    const back = scale(normal, returnDepth);
    return [subtract(left, back), left, right, subtract(right, back)];
  });
  return shellBetweenProfiles(cad, bottom, top, tolerance);
}
