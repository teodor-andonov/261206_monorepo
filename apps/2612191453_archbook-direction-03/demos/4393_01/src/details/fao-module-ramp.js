import { gridQuad, mix, shellFromFaces } from './detail-surfaces.js';
import { add, cross, dot, edgeFrame, scale, subtract, unit, up } from './member.js';
import { buildTransom } from './transoms.js';
import { detailCompute } from './compute.js';
import { faoCells } from './fao-module-facade.js';

export const { controls, run } = detailCompute({
  type: 'ramp-fao', label: 'Ramp FAO', file: 'fao-module-ramp.js', color: '#7d7da9',
  defaults: { jambInset: 150, sillOffset: 100, topInset: 100, backSplitHeight: 2000, inset: 125,
    depth: 100, height: 100, endSetback: 100 },
  jobs: (records, dimensions, tolerance) => faoCells(records, 'top').map(cell => ({
    sources: [cell],
    parts: cad => rampFaoParts(cell, dimensions, tolerance).map(({ build, role, ...values }) => ({
      ...values, role, suffix: role, shape: build(cad),
    })),
  })),
});

// Invert the elevation projection of the bilinear cell to get the skin depth at an aperture corner.
function skinPoint([bl, br, tr, tl], [x, z]) {
  let u = x / br[0];
  let v = z / ((tl[1] + tr[1]) / 2);
  for (let step = 0; step < 8; step++) {
    const bottom = mix(bl, br, u);
    const top = mix(tl, tr, u);
    const point = mix(bottom, top, v);
    const dx = x - point[0];
    const dz = z - point[1];
    if (Math.hypot(dx, dz) < 1e-6) return point;
    const du = mix(subtract(br, bl), subtract(tr, tl), v);
    const dv = subtract(top, bottom);
    const determinant = du[0] * dv[1] - du[1] * dv[0];
    if (Math.abs(determinant) < 1e-8) break;
    u += (dx * dv[1] - dz * dv[0]) / determinant;
    v += (du[0] * dz - du[1] * dx) / determinant;
  }
  throw new Error('The grid face cannot be projected into the door elevation.');
}

function surroundLoops(outline, skin, back, toWorld) {
  const loops = [];
  for (const [index, point] of outline.entries()) {
    const next = (index + 1) % outline.length;
    loops.push([point, outline[next], skin[next], skin[index]].map(toWorld));
    const atSkin = Math.abs(skin[index][2]) > 1e-6;
    const nextAtSkin = Math.abs(skin[next][2]) > 1e-6;
    if (atSkin || nextAtSkin) {
      const reveal = [skin[index], skin[next]];
      if (nextAtSkin) reveal.push(back[next]);
      if (atSkin) reveal.push(back[index]);
      loops.push(reveal.map(toWorld));
    }
  }
  return loops;
}

export function rampFaoParts(cell, { jambInset, sillOffset, topInset, backSplitHeight, ...transom }, tolerance) {
  const corners = gridQuad(cell);
  const [origin, rightCorner] = corners;
  const [dx, dy] = subtract(rightCorner, origin);
  const horizontal = unit([dx, dy, 0]);
  const depth = cross(horizontal, up);
  const local = (point) => {
    const delta = subtract(point, origin);
    return [dot(delta, horizontal), delta[2], dot(delta, depth)];
  };
  const toWorld = ([x, z, d]) => add(add(add(origin, scale(horizontal, x)), scale(up, z)), scale(depth, d));
  const outline = corners.map(local);
  const left = jambInset;
  const right = outline[1][0] - jambInset;
  const sill = Math.max(outline[0][1], outline[1][1]) + sillOffset;
  const head = Math.min(outline[2][1], outline[3][1]) - topInset;
  const split = sill + backSplitHeight;
  if (right - left <= tolerance || head - split <= tolerance) {
    throw new Error('The ramp door or its transom does not fit in the grid cell.');
  }

  const back = [[left, sill, 0], [right, sill, 0], [right, head, 0], [left, head, 0]];
  for (const [index, [x, z]] of outline.entries()) {
    const [nextX, nextZ] = outline[(index + 1) % outline.length];
    const length = Math.hypot(nextX - x, nextZ - z);
    if (back.some(([u, v]) => (nextX - x) * (v - z) - (nextZ - z) * (u - x) <= tolerance * length)) {
      throw new Error('The ramp door falls outside the grid cell in elevation.');
    }
  }
  const skin = back.map((point) => skinPoint(outline, point));
  const mid = [[left, split, 0], [right, split, 0]];
  const [bottomLeft, bottomRight, topRight, topLeft] = back;
  const backLoops = [[bottomLeft, bottomRight, mid[1], mid[0]], [mid[0], mid[1], topRight, topLeft]]
    .map((loop) => loop.map(toWorld));
  const revealLoops = surroundLoops(outline, skin, back, toWorld);
  const outward = dot(add(cell.cornerNormals[0], cell.cornerNormals[1]), depth) >= 0 ? depth : scale(depth, -1);
  const guide = { endpoints: mid.map(toWorld), endpointNormals: [outward, outward] };
  return [
    { role: 'door-back', build: (cad) => shellFromFaces(cad, backLoops, tolerance) },
    { role: 'surround', build: (cad) => shellFromFaces(cad, revealLoops, tolerance) },
    { role: 'transom', elevation: origin[2] + split,
      build: (cad) => buildTransom(cad, edgeFrame(guide, tolerance), transom, tolerance) },
  ];
}
