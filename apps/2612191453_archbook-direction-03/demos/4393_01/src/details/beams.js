import { add, horizontalSection, memberShell, mitres, scale, sectionRing } from './member.js';
import { memberCompute } from './compute.js';

export const { controls, run } = memberCompute({
  type: 'beam', label: 'Beams', file: 'beams.js', color: '#467b91', match: buildsBeam, build: buildBeam,
  defaults: { datumInset: 125, inset: 750, depth: 500, height: 500, topDrop: 250 },
});

export function buildsBeam({ type, tags }) {
  return type === 'horizontal edge' && tags?.includes('facade-beams');
}

export function buildBeam(cad, frame, { datumInset, inset, depth, height, topDrop }, tolerance) {
  const { start, axis, inward } = frame;
  const { run, rise } = horizontalSection(frame, depth);
  const front = add(start, scale(inward, inset));
  const top = start[2] + inward[2] * datumInset - topDrop;
  const bottomFront = add(front, scale(rise, top - height - front[2]));
  const section = sectionRing(bottomFront, run, scale(rise, height), axis);
  return memberShell(cad, section, axis, mitres(frame, 0), tolerance);
}
