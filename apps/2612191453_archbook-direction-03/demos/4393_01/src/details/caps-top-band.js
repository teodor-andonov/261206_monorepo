import { add, cross, dot, scale, subtract, unit, up } from './member.js';
import { mix, shellBetweenProfiles } from './detail-surfaces.js';
import { cappingCells, cappingDimensions, cappingProfiles } from './cladding-capping.js';
import { detailCompute } from './compute.js';

export function bandSeams(records, cells) {
  const sides = new Map();
  for (const cell of cells) {
    for (const [side, slot] of [[0, 3], [1, 1]]) {
      const [edge] = cell.edges[slot];
      if (cell.edges[slot].length !== 1) continue;
      if (!sides.has(edge.elementId)) sides.set(edge.elementId, []);
      sides.get(edge.elementId).push({ cell, side });
    }
  }
  return records.flatMap((edge) => {
    if (edge.type !== 'vertical edge') return [];
    const pair = sides.get(edge.id);
    return pair?.length === 2 && pair[0].side !== pair[1].side ? [{ edge, pair }] : [];
  });
}

export const { controls, run } = detailCompute({
  type: 'bottom-band-seam-cap', label: 'Band caps', file: 'caps-top-band.js', color: '#ac836a',
  defaults: { ...cappingDimensions, width: 100, offset: 15, returnDepth: 15 },
  jobs: (records, dimensions, tolerance) => bandSeams(records, cappingCells(records)).map(({ edge, pair }) => ({
    sources: [edge, ...pair.map(({ cell }) => cell)],
    parts: cad => [{ shape: buildBandCap(cad, pair, dimensions, dimensions, tolerance) }],
  })),
});

export function buildBandCap(cad, pair, band, { width, offset, returnDepth }, tolerance) {
  const sections = pair.map(({ cell, side }) => {
    const profiles = cappingProfiles(cell, band);
    return { seam: profiles[side], far: profiles[1 - side] };
  });
  const ends = [1, 2].map((index) => {
    const [first, second] = sections.map(({ seam }) => seam[index]);
    if (Math.hypot(...subtract(first, second)) > tolerance) {
      throw new Error('The capping panel fronts do not meet along the shared seam.');
    }
    const front = mix(first, second, 0.5);
    const datum = index === 1 ? 0 : 3;
    const inwardPoint = mix(sections[0].seam[datum], sections[1].seam[datum], 0.5);
    const outward = unit(subtract(front, inwardPoint));
    const rims = sections.map(({ seam, far }) => subtract(far[index], seam[index]));
    return { centre: add(front, scale(outward, offset)), outward, rims };
  });
  const across = unit(cross(up, add(ends[0].outward, ends[1].outward)));
  const half = scale(across, width / 2);
  const axis = subtract(ends[1].centre, ends[0].centre);
  if (axis[2] <= tolerance) throw new Error('The seam cap must rise from bottom to top.');
  const alongRise = scale(axis, 1 / axis[2]);
  const profiles = ends.map(({ centre, outward, rims }) => {
    const [leftRim, rightRim] = [...rims].sort((a, b) => dot(a, across) - dot(b, across));
    const shift = (rim) => scale(alongRise, rim[2] * width / (2 * Math.hypot(rim[0], rim[1])));
    const left = add(subtract(centre, half), shift(leftRim));
    const right = add(add(centre, half), shift(rightRim));
    const back = scale(outward, returnDepth);
    return [subtract(left, back), left, right, subtract(right, back)];
  });
  return shellBetweenProfiles(cad, ...profiles, tolerance);
}
