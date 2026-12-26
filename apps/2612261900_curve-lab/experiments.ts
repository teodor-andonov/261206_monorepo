import { Vector3 as V } from "three";
import { curve } from "./kernel.ts";
import { example } from "./examples.ts";

export const experiments = [
  "Rounded cube",
  "Three radii",
  "Y pipe",
  "Surface split",
];
export type Patch = { id: number; lines: V[][]; faces: V[][] };
export type Study = { patches: Patch[]; deviation?: number };
function patch(
  id: number,
  n: number,
  m: number,
  f: (i: number, j: number) => V,
): Patch {
  const g = Array.from({ length: n + 1 }, (_, i) =>
    Array.from({ length: m + 1 }, (_, j) => f(i / n, j / m)),
  );
  const faces: V[][] = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++)
      faces.push([g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]]);
  return {
    id,
    faces,
    lines: [g[0], g[n], g.map((a) => a[0]), g.map((a) => a[m])],
  };
}
export const edge = (i: number, s: number[]) =>
  4 * i + (s[(i + 1) % 3] > 0 ? 2 : 0) + (s[(i + 2) % 3] > 0 ? 1 : 0);
const signs = [-1, 1];
const corners = signs.flatMap((x) =>
  signs.flatMap((y) => signs.map((z) => [x, y, z])),
);
// Each corner is parameterised by the positive octant. Along any side
// the opposite edge's radius is constant and the boundary lies on its cylinder.
export function corner(s: number[], r: number[], n: number[]) {
  const p = n.map((a, i) => {
    const j = (i + 1) % 3,
      k = (i + 2) % 3,
      u = n[j] ** 2,
      v = n[k] ** 2;
    const offset =
      u + v ? ((1 - a) * (u * r[edge(k, s)] + v * r[edge(j, s)])) / (u + v) : 0;
    return s[i] * (60 - offset);
  });
  return new V(...p);
}
export function box(r: number[]): Study {
  const patches: Patch[] = [],
    N = 16;
  const at = (s: number[], a: number[]) =>
    corner(
      s,
      r,
      a.map((t) => t / Math.hypot(...a)),
    );
  for (const s of corners) {
    const faces: V[][] = [];
    const pt = (i: number, j: number) => at(s, [i, j, N - i - j]);
    for (let i = 0; i < N; i++)
      for (let j = 0; j < N - i; j++) {
        faces.push([pt(i, j), pt(i + 1, j), pt(i, j + 1)]);
        if (i + j < N - 1)
          faces.push([pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)]);
      }
    patches.push({ id: -2, lines: [], faces });
  }
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3,
      k = (i + 2) % 3;
    for (const s of corners.filter((t) => t[i] === 1)) {
      const b = s.slice();
      b[i] = -1;
      patches.push(
        patch(edge(i, s), N, 1, (u, t) => {
          const n = [0, 0, 0];
          n[j] = u;
          n[k] = 1 - u;
          return at(s, n).lerp(at(b, n), t);
        }),
      );
    }
    for (const a of signs)
      patches.push(
        patch(-1, 1, 1, (u, v) => {
          const s = [a, a, a],
            n = [0, 0, 0];
          n[i] = 1;
          s[j] = u * 2 - 1;
          s[k] = v * 2 - 1;
          return at(s, n);
        }),
      );
  }
  return { patches };
}
// Each ray owns two half tubes. Neighbouring halves terminate at
// the same ellipse in the bisector plane, including the two crotch poles.
export function pipe(
  angle: number,
  radius: number,
  wall: number,
  flare: number,
): Study {
  const angles = [
    -Math.PI / 2,
    Math.PI / 2 - (angle * Math.PI) / 360,
    Math.PI / 2 + (angle * Math.PI) / 360,
  ];
  const patches: Patch[] = [];
  angles.forEach((a, i) => {
    const axis = new V(Math.cos(a), 0, Math.sin(a)),
      lateral = new V(-Math.sin(a), 0, Math.cos(a));
    for (const side of [-1, 1]) {
      const gap =
        (side * (angles[(i + side + 3) % 3] - a) + Math.PI * 2) % (Math.PI * 2);
      const at = (u: number, t: number, r: number) => {
        const h = Math.sin(u * Math.PI),
          d = (h * r) / Math.tan(gap / 2);
        const w = r + flare * 4 * t * (1 - t);
        return axis
          .clone()
          .multiplyScalar(d + (105 - d) * t)
          .addScaledVector(lateral, side * h * w)
          .add(new V(0, w * Math.cos(u * Math.PI), 0));
      };
      for (const r of [radius, radius - wall]) {
        const p = patch(r === radius ? i : -3, 24, 14, (u, t) => at(u, t, r));
        p.lines = p.lines.slice(2);
        patches.push(p);
      }
      patches.push(patch(-1, 24, 1, (u, v) => at(u, 1, radius - wall * v)));
    }
  });
  return { patches };
}
export function splitSurface(
  cut: number,
  rebuild: boolean,
  lift: number,
  bulge: number,
): Study {
  const m = example("Canopy");
  m.rows[1].p[2].z += bulge;
  const profiles = m.rows.map((r) => curve(r.p, r.tags, false, true));
  const tags = m.rows.map((r) => r.across);
  let deviation = 0;
  const patches = [0, 1].map((side) => {
    const p = patch(side, 48, 24, (u, t) => {
      const ps = profiles.map((f) => f(4 * u)),
        source = curve(ps, tags, false, true);
      const v = side ? cut + (1 - cut) * t : cut * t,
        base = source(v * 2);
      const seam = source(cut * 2).add(
        new V(0, 0, lift * Math.sin(Math.PI * u)),
      );
      const result = rebuild
        ? curve(
            side ? [seam, ps[2]] : [ps[0], seam],
            ["Sharp", "Sharp"],
            false,
            true,
          )(t)
        : base;
      deviation = Math.max(deviation, base.distanceTo(result));
      return result;
    });
    return p;
  });
  return { patches, deviation };
}
