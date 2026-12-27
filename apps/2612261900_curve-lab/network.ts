import { Vector3 as V } from "three";
import { copy, curve, row, type Model, type Row } from "./kernel.ts";
export type Net = { u: number[]; v: number[]; stations: number[][] };
export const single = (r: Row, closed = false): Model => ({
  rows: [r],
  paths: [[0]],
  closed,
});
const eq = (a: V, b: V) => a.distanceToSquared(b) < 1e-12;
function reverse(r: Row) {
  r.p.reverse();
  r.tags.reverse();
  r.radii?.reverse();
}
export function loft(models: Model[]): Model {
  const closed = models[0]?.closed;
  if (
    models.length < 2 ||
    models.some(
      (m) =>
        m.rows.length !== 1 ||
        m.closed !== closed ||
        m.fill ||
        m.rows[0].p.length < 2,
    )
  )
    throw Error(
      "Pick at least two separate open curves or two or more closed loops.",
    );
  const rows = models.map((m) => copy(m).rows[0]);
  for (let i = 1; i < rows.length && !closed; i++) {
    const a = rows[i - 1].p,
      b = rows[i].p;
    if (
      a[0].distanceTo(b[0]) + a.at(-1)!.distanceTo(b.at(-1)!) >
      a[0].distanceTo(b.at(-1)!) + a.at(-1)!.distanceTo(b[0])
    )
      reverse(rows[i]);
  }
  return { rows, paths: [rows.map((_, i) => i)], closed, loft: true };
}
// Insert intersections of straight spans only. Require authored, coincident
// stations for splines so a crossing in the view never welds unrelated curves.
function insertCrossings(rows: Row[]) {
  const spans = rows.flatMap((r, k) =>
    r.p.slice(1).flatMap((b, j) => {
      if (
        (j > 0 && r.tags[j] !== "Sharp") ||
        (j + 2 < r.p.length && r.tags[j + 1] !== "Sharp")
      )
        return [];
      return [{ a: r.p[j], b, k, j, add: [] as V[] }];
    }),
  );
  for (let i = 0; i < spans.length; i++)
    for (let k = i + 1; k < spans.length; k++) {
      const a = spans[i],
        b = spans[k];
      if (a.k === b.k) continue;
      const u = a.b.clone().sub(a.a),
        v = b.b.clone().sub(b.a),
        w = b.a.clone().sub(a.a),
        n = u.clone().cross(v),
        d = n.lengthSq();
      if (d < 1e-14) continue;
      const s = w.clone().cross(v).dot(n) / d,
        t = w.cross(u).dot(n) / d;
      if (s < 0 || s > 1 || t < 0 || t > 1) continue;
      const p = a.a.clone().lerp(a.b, s);
      if (!eq(p, b.a.clone().lerp(b.b, t))) continue;
      for (const e of [a, b])
        if (!eq(p, e.a) && !eq(p, e.b) && !e.add.some((x) => eq(x, p)))
          e.add.push(p.clone());
    }
  for (const s of spans.reverse()) {
    const r = rows[s.k];
    s.add.sort((a, b) => a.distanceTo(s.a) - b.distanceTo(s.a));
    r.p.splice(s.j + 1, 0, ...s.add);
    r.tags.splice(s.j + 1, 0, ...s.add.map(() => "Smooth" as const));
    r.radii?.splice(s.j + 1, 0, ...s.add.map(() => null));
  }
}
export function network(models: Model[]): Model {
  if (
    models.length < 4 ||
    models.some(
      (m) => m.closed || m.rows.length !== 1 || m.rows[0].p.length < 2,
    )
  )
    throw Error(
      "Use four or more open curves. Each curve must span the full grid.",
    );
  const rows = models.map((m) => copy(m).rows[0]);
  insertCrossings(rows);
  function matches(a: number, b: number) {
    return rows[a].p.flatMap((p, i) =>
      rows[b].p.some((q) => eq(p, q)) ? [i] : [],
    );
  }
  const ids = rows.map((_, i) => i);
  const u = ids.filter((i) => i === 0 || !matches(0, i).length),
    v = ids.filter((i) => !u.includes(i));
  if (u.length < 2 || v.length < 2)
    throw Error(
      "Missing crossings. Snap both ends of each curve to the outer grid.",
    );
  for (const family of [u, v])
    for (const a of family)
      for (const b of ids)
        if (a !== b && matches(a, b).length !== (family.includes(b) ? 0 : 1))
          throw Error(
            "Each U curve must share exactly one point with each V curve.",
          );
  for (const [family, first] of [
    [v, u[0]],
    [u, v[0]],
  ] as [number[], number][])
    family.sort((a, b) => matches(first, a)[0] - matches(first, b)[0]);
  const stations: number[][] = [];
  for (const a of ids) {
    const other = u.includes(a) ? v : u;
    let list = other.map((b) => matches(a, b)[0]);
    if (list[0] > list.at(-1)!) {
      reverse(rows[a]);
      list = other.map((b) => matches(a, b)[0]);
    }
    if (
      list[0] ||
      list.at(-1) !== rows[a].p.length - 1 ||
      list.some((t, i) => i && list[i - 1] >= t)
    )
      throw Error(
        "Trim the curves to the outside crossings and check their order.",
      );
    stations[a] = list;
  }
  const m: Model = {
    rows,
    paths: [ids],
    closed: false,
    net: { u, v, stations },
  };
  link(m);
  return m;
}
// Reuse the very same vector at each junction, including after immutable edits.
export function link(m: Model) {
  const net = m.net;
  if (!net) return;
  net.u.forEach((a, i) =>
    net.v.forEach((b, j) => {
      m.rows[b].p[net.stations[b][i]] = m.rows[a].p[net.stations[a][j]];
    }),
  );
}
export function networkGrid(m: Model, control: boolean, N = 16) {
  const { u, v, stations } = m.net!;
  const rails = m.rows.map((r, i) => {
    const f = curve(r.p, r.tags, false, control, r.radii),
      knots = stations[i];
    const fix = knots.map((k) => r.p[k].clone().sub(f(k)));
    return Array.from({ length: (knots.length - 1) * N + 1 }, (_, idx) => {
      const j = Math.min(Math.floor(idx / N), knots.length - 2),
        t = idx / N - j,
        w = t * t * (3 - 2 * t);
      return f(knots[j] + t * (knots[j + 1] - knots[j]))
        .addScaledVector(fix[j], 1 - w)
        .addScaledVector(fix[j + 1], w);
    });
  });
  // Each cell interpolates four rails, subtracting the corner blend once.
  const g = rails[u[0]].map((_, x) => {
    const a = Math.min(Math.floor(x / N), v.length - 2),
      s = x / N - a;
    return rails[v[0]].map((_, y) => {
      const b = Math.min(Math.floor(y / N), u.length - 2),
        t = y / N - b;
      const bottom = rails[u[b]],
        top = rails[u[b + 1]];
      const p = bottom[x].clone().lerp(top[x], t);
      p.addScaledVector(rails[v[a]][y], 1 - s).addScaledVector(
        rails[v[a + 1]][y],
        s,
      );
      return p
        .addScaledVector(bottom[a * N], -(1 - s) * (1 - t))
        .addScaledVector(bottom[(a + 1) * N], -s * (1 - t))
        .addScaledVector(top[a * N], -(1 - s) * t)
        .addScaledVector(top[(a + 1) * N], -s * t);
    });
  });
  return { g, rails };
}
export function canopy() {
  const p = Array.from({ length: 4 }, (_, j) =>
    Array.from(
      { length: 4 },
      (_, i) =>
        new V(
          (i - 1.5) * 56,
          (j - 1.5) * 46,
          27 * Math.cos(i * 1.7 + j * 0.9) + 15 * Math.sin(j * 1.5 - i),
        ),
    ),
  );
  return network(
    [...p, ...p.map((_, i) => p.map((r) => r[i]))].map((r) => single(row(r))),
  );
}
