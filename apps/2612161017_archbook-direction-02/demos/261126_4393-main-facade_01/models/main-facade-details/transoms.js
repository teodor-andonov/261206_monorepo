import { add, horizontalSection, memberShell, mitres, scale, sectionRing } from './member.js';

export function buildsTransom({ type, boundary, cells }) {
  if (type !== 'horizontal edge') return false;
  // A true upper trim has cells only below. A scope cut is not an authored perimeter.
  const [below, above] = cells;
  return boundary !== 'perimeter' || !below.length || above.length > 0;
}

export function buildTransom(cad, frame, { inset, depth, height, endSetback }, tolerance) {
  const { start, axis, inward } = frame;
  const { run, rise } = horizontalSection(frame, depth);
  const front = add(start, scale(inward, inset));
  const bottomFront = add(front, scale(rise, -height / 2));
  const section = sectionRing(bottomFront, run, scale(rise, height), axis);
  return memberShell(cad, section, axis, mitres(frame, endSetback), tolerance);
}
