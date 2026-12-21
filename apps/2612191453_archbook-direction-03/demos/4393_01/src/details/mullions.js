import { add, cross, memberShell, scale, sectionRing, up } from './member.js';
import { memberCompute } from './compute.js';

export const { controls, run } = memberCompute({
  type: 'mullion', label: 'Mullions', file: 'mullions.js', color: '#477077', match: buildsMullion, build: buildMullion,
  defaults: { inset: 125, depth: 400, width: 200 },
});

export function buildsMullion({ type }) {
  return type === 'vertical edge';
}

export function buildMullion(cad, { start, end, axis, inward }, { inset, depth, width }, tolerance) {
  if (Math.abs(end[2] - start[2]) <= tolerance) throw new Error('The edge cannot define two horizontal cuts.');
  const offset = scale(inward, inset);
  const front = add(start, offset);
  const across = scale(cross(axis, inward), width);
  const section = sectionRing(add(front, scale(across, -0.5)), scale(inward, depth), across, axis);
  return memberShell(cad, section, axis, [{ origin: front, normal: up }, { origin: add(end, offset), normal: up }], tolerance);
}
