import { cross, dot, subtract as delta } from '../details/member.js';

const distance = (a, b) => Math.hypot(...delta(a, b));

const glazing = new Set([
  'glazing_fao', 'glazing_fritted', 'glazing_ground-floor',
  'glazing_ground-doors', 'glazing_regular', 'glazing_shadow-box',
]);
export const glassCategory = cell => cell.tags?.find(tag => glazing.has(tag));

export const familyColors = ['#247277', '#7c659f', '#bd7842', '#557db2',
  '#b96176', '#6d8c51', '#9e783e', '#4d8fa0'];
const lengthTolerance = 3;
const angleTolerance = 0.1;

function signature(points) {
  const lengths = points.map((point, i) => distance(point, points[(i + 1) % 4]));
  if (lengths.some(length => length <= 0)) return undefined;
  lengths.push(distance(points[0], points[2]), distance(points[1], points[3]));
  const angles = points.map((point, i) => {
    const before = delta(points[(i + 3) % 4], point), after = delta(points[(i + 1) % 4], point);
    return Math.atan2(Math.hypot(...cross(before, after)), dot(before, after)) * 180 / Math.PI;
  });
  return { lengths, angles };
}

function matches(a, b) {
  return a.lengths.every((value, i) => Math.abs(value - b.lengths[i]) <= lengthTolerance) &&
    a.angles.every((value, i) => Math.abs(value - b.angles[i]) <= angleTolerance);
}

export function groupGlass(cells) {
  const families = [];
  const widthBuckets = new Map();
  const excluded = [];
  for (const cell of cells.toSorted((a, b) => a.id.localeCompare(b.id, 'en-GB', { numeric: true }))) {
    const mark = cell.corners?.length === 4 ? signature(cell.corners) : undefined;
    if (!mark) { excluded.push(cell); continue; }
    // Bottom and top stay oriented. A left/right reflection gives the same shape.
    const mirrored = signature([1, 0, 3, 2].map(i => cell.corners[i]));
    const bucket = Math.floor(mark.lengths[0] / lengthTolerance);
    const category = glassCategory(cell);
    const key = value => category + ':' + value;
    const candidates = [bucket - 1, bucket, bucket + 1].flatMap(value => widthBuckets.get(key(value)) ?? []);
    const family = candidates.find(candidate => matches(mark, candidate.mark) || matches(mirrored, candidate.mark));
    if (family) family.cells.push(cell);
    else {
      const next = { mark, cells: [cell] };
      const candidatesAtWidth = widthBuckets.get(key(bucket)) ?? [];
      candidatesAtWidth.push(next);
      widthBuckets.set(key(bucket), candidatesAtWidth);
      families.push(next);
    }
  }
  return { families: families.sort((a, b) => b.cells.length - a.cells.length), excluded };
}
