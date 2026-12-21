import { add, scale, subtract } from './member.js';

export function mix(a, b, fraction) {
  return add(a, scale(subtract(b, a), fraction));
}

export function atHeight(bottom, top, height) {
  const rise = top[2] - bottom[2];
  if (!(rise > 1e-8)) throw new Error('The grid side must rise from bottom to top.');
  return mix(bottom, top, (height - bottom[2]) / rise);
}

export function gridQuad({ corners }) {
  if (corners?.length !== 4) throw new Error('The detail needs four ordered grid corners.');
  return corners;
}

export function quadFace(cad, [a, b, c, d]) {
  return cad.nurbsSurface([[a, d], [b, c]], null, [1, 1]);
}

export function shellFromFaces(cad, loops, tolerance) {
  const faces = [];
  try {
    for (const loop of loops) {
      if (loop.length === 4) {
        faces.push(quadFace(cad, loop));
      } else {
        const wire = new cad.Wire(loop.map((point, index) => cad.Line(point, loop[(index + 1) % loop.length])));
        try {
          faces.push(cad.makeFace(wire));
        } finally {
          wire.dispose();
        }
      }
    }
    return cad.stitch(faces, { tolerance });
  } finally {
    for (const face of faces) face.dispose();
  }
}

export function shellBetweenProfiles(cad, first, second, tolerance) {
  const loops = first.slice(1).map((point, index) => [first[index], point, second[index + 1], second[index]]);
  return shellFromFaces(cad, loops, tolerance);
}
