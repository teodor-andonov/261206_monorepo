import { Vector3 as V } from "three";
export type Tag = "Sharp" | "Smooth" | "Arc";
export type Row = {
  radii?: (number | null)[];
  acrossRadius?: number;
  p: V[];
  tags: Tag[];
  across: Tag;
};
export type Model = {
  net?: import("./network.ts").Net;
  loft?: boolean;
  radius?: number;
  pavilion?: boolean;
  fill?: { start: number; divide: boolean; z: number; tag: Tag };
  rows: Row[];
  paths: number[][];
  closed: boolean;
};
export const row = (
  p: V[],
  tag: Tag = "Smooth",
  across: Tag = "Smooth",
): Row => ({ p, tags: p.map(() => tag), across });
export function copy(m: Model): Model {
  const points = new Map<V, V>();
  return {
    ...m,
    ...(m.fill ? { fill: { ...m.fill } } : {}),
    paths: m.paths.map((a) => [...a]),
    rows: m.rows.map((r) => ({
      ...r,
      ...(r.radii ? { radii: [...r.radii] } : {}),
      p: r.p.map((x) => {
        if (!points.has(x)) points.set(x, x.clone());
        return points.get(x)!;
      }),
      tags: [...r.tags],
    })),
  };
}
const sub = (a: V, b: V) => a.clone().sub(b),
  mix = (a: V, b: V, t: number) => a.clone().lerp(b, t);
const eps = 1e-8;
type Eval = (t: number) => V;
const line =
  (a: V, b: V): Eval =>
  (t) =>
    mix(a, b, t);
// Circle through a and b starting in direction d. Use the perpendicular bisector to locate its centre.
function circle(a: V, b: V, d: V): Eval {
  const v = sub(b, a),
    n = d.clone().cross(v);
  if (n.length() < eps * v.length() || v.length() < eps || !n.lengthSq())
    return line(a, b);
  n.normalize();
  const y = n.clone().cross(d).normalize(),
    r = v.lengthSq() / (2 * y.dot(v));
  const angle = 2 * Math.atan2(v.dot(y), v.dot(d));
  return (t) =>
    a
      .clone()
      .addScaledVector(d, r * Math.sin(angle * t))
      .addScaledVector(y, 2 * r * Math.sin((angle * t) / 2) ** 2);
}
function biarc(a: V, b: V, d: V, e: V): Eval {
  const v = sub(b, a),
    h = v.dot(d.clone().add(e)),
    k = 2 * (1 - d.dot(e));
  const denom = h + Math.sqrt(Math.max(0, h * h + k * v.lengthSq()));
  if (denom < eps) return line(a, b);
  const j = mix(a, b, 0.5).addScaledVector(
    sub(d, e),
    (0.5 * v.lengthSq()) / denom,
  );
  const left = circle(a, j, d),
    right = circle(b, j, e.clone().negate());
  return (t) => (t < 0.5 ? left(t * 2) : right(2 - 2 * t));
}

// Adjacent rounded nodes share a span equally. A sharp endpoint uses no setback.
export function limit(p: V[], tags: Tag[], closed: boolean, i: number) {
  const n = p.length,
    prev = (i + n - 1) % n,
    next = (i + 1) % n;
  if (n < 3 || (!closed && (i === 0 || i === n - 1))) return 0;
  const a = sub(p[prev], p[i]),
    b = sub(p[next], p[i]);
  if (Math.min(a.length(), b.length()) < eps) return 0;
  const t = Math.tan(a.angleTo(b) / 2);
  if (t < eps || t > 1e7) return 0;
  const share = (k: number) =>
    tags[k] === "Sharp" || (!closed && (k === 0 || k === n - 1)) ? 1 : 0.5;
  return Math.min(a.length() * share(prev), b.length() * share(next)) * t;
}
// Given two endpoints and a through-point, preserve the chord, plane and arc side.
// The radius constraint moves the middle point onto the desired circle.
export function resizeThrough(a: V, b: V, c: V, r: number) {
  const mid = mix(a, c, 0.5),
    x = sub(c, a),
    half = x.length() / 2;
  if (half < eps || r < half || !Number.isFinite(r)) return;
  x.normalize();
  const y = sub(b, mid);
  y.addScaledVector(x, -y.dot(x));
  if (y.length() < eps) return;
  const big = sub(b, a).dot(sub(b, c)) > 0,
    h = Math.sqrt((r - half) * (r + half));
  return mid.addScaledVector(
    y.normalize(),
    big ? r + h : (half * half) / (r + h),
  );
}
export function curve(
  p: V[],
  tags: Tag[],
  closed: boolean,
  control: boolean,
  radii: (number | null)[] = [],
): Eval {
  const n = p.length,
    count = closed ? n : n - 1;
  if (n < 2) return () => p[0]?.clone() ?? new V();
  const nodes = p.map((b, i) => {
    const a = p[(i + n - 1) % n],
      c = p[(i + 1) % n],
      u = sub(b, a),
      v = sub(c, b),
      l = u.length(),
      r = v.length();
    const tag =
      (!closed && (i === 0 || i === n - 1)) || Math.min(l, r) < eps
        ? "Sharp"
        : tags[i];
    const s = Math.sqrt(l),
      q = Math.sqrt(r);
    const tangent =
      tag === "Sharp"
        ? new V()
        : tag === "Arc"
          ? u
              .clone()
              .divideScalar(l * l)
              .addScaledVector(v, 1 / (r * r))
              .normalize()
          : u
              .clone()
              .multiplyScalar(q / s)
              .addScaledVector(v, s / q)
              .divideScalar(s + q);
    const start = mix(a, b, 0.5),
      end = mix(b, c, 0.5);
    let round: Eval = (t) => mix(mix(start, b, t), mix(b, end, t), t);
    if (tag === "Sharp")
      round = (t) => (t < 0.5 ? mix(start, b, 2 * t) : mix(b, end, 2 * t - 1));
    let circular = false;
    if (tag === "Arc" && control) {
      const max = limit(p, tags, closed, i);
      if (max > 0) {
        const cut =
          Math.min(max, radii[i] ?? max) / Math.tan(sub(a, b).angleTo(v) / 2);
        const from = mix(b, a, cut / l),
          to = mix(b, c, cut / r);
        round = circle(from, to, u.normalize());
        circular = true;
      } else
        round = (t) =>
          t < 0.5 ? mix(start, b, t * 2) : mix(b, end, 2 * t - 1);
    }
    return { tag, tangent, round, circular };
  });
  const spans = Array.from({ length: count }, (_, i): Eval => {
    const j = (i + 1) % n,
      a = p[i],
      b = p[j],
      x = nodes[i],
      y = nodes[j];
    if (control) {
      if (!x.circular && !y.circular)
        return (t) => (t < 0.5 ? x.round(0.5 + t) : y.round(t - 0.5));
      const start = x.tag === "Sharp" ? a : x.round(1),
        end = y.tag === "Sharp" ? b : y.round(0);
      const lo = x.tag === "Sharp" ? 0 : 0.25,
        hi = y.tag === "Sharp" ? 1 : 0.75;
      return (t) =>
        t < lo
          ? x.round(0.5 + (0.5 * t) / lo)
          : t > hi
            ? y.round((0.5 * (t - hi)) / (1 - hi))
            : mix(start, end, (t - lo) / (hi - lo));
    }
    const v = sub(b, a),
      l = v.length();
    if (l < eps) return line(a, b);
    if (x.tag === "Arc" && y.tag === "Arc")
      return biarc(a, b, x.tangent, y.tangent);
    if (x.tag === "Arc" && y.tag === "Sharp") return circle(a, b, x.tangent);
    if (y.tag === "Arc" && x.tag === "Sharp") {
      const f = circle(b, a, y.tangent.clone().negate());
      return (t) => f(1 - t);
    }
    const slope = (o: typeof x) =>
      o.tag === "Sharp"
        ? v
        : o.tangent.clone().multiplyScalar(o.tag === "Arc" ? l : Math.sqrt(l));
    const d = slope(x),
      e = slope(y);
    return (t) =>
      mix(a, b, t * t * (3 - 2 * t))
        .addScaledVector(d, t * (1 - t) ** 2)
        .addScaledVector(e, -t * t * (1 - t));
  });
  return (t) => {
    const i = Math.max(0, Math.min(count - 1, Math.floor(t)));
    return spans[i](Math.min(1, Math.max(0, t - i)));
  };
}
export function grid(m: Model, path: number[], control: boolean, steps = 16) {
  const spans = (i: number) => m.rows[i].p.length - (m.closed ? 0 : 1);
  const width = Math.max(0, ...path.map(spans));
  const profiles = path.map((i) =>
    curve(m.rows[i].p, m.rows[i].tags, m.closed, control, m.rows[i].radii),
  );
  const tags = path.map((i) => m.rows[i].across);
  return Array.from(
    {
      length: steps * width + 1,
    },
    (_, i) => {
      const f = curve(
        profiles.map((g, k) =>
          g(((i / steps) * spans(path[k])) / (width || 1)),
        ),
        tags,
        false,
        control,
        path.map((i) => m.rows[i].acrossRadius ?? null),
      );
      return Array.from({ length: steps * (path.length - 1) + 1 }, (_, j) =>
        f(j / steps),
      );
    },
  );
}

// Two halves of a loop form opposite rails with collapsed ends.
// A division inserts a third rail with one editable height, keeping both ends on the perimeter.
export function fillGrid(m: Model, control: boolean, N = 16) {
  const { start, divide, z, tag } = m.fill!,
    r = m.rows[0],
    n = r.p.length,
    f = curve(r.p, r.tags, true, control, r.radii);
  const mid = mix(f(start), f((start + n / 2) % n), 0.5);
  mid.z += z;
  const rail = curve(
    [f(start), mid, f((start + n / 2) % n)],
    ["Sharp", "Smooth", "Sharp"],
    false,
    control,
  );
  return Array.from({ length: (n * N) / 2 + 1 }, (_, i) => {
    const u = i / N,
      a = f((start + u) % n),
      b = f((start - u + n) % n);
    const cross = divide
      ? curve(
          [a, rail((4 * u) / n), b],
          ["Sharp", tag, "Sharp"],
          false,
          control,
        )
      : line(a, b);
    return Array.from({ length: 1 + (divide ? 2 : 1) * N }, (_, j) =>
      cross(j / N),
    );
  });
}
