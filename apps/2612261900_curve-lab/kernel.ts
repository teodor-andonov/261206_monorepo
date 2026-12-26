import { Vector3 as V } from "three";
export type Tag = "Sharp" | "Smooth" | "Arc";
export type Row = { p: V[]; tags: Tag[]; across: Tag };
export type Model = {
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
  return {
    ...m,
    ...(m.fill ? { fill: { ...m.fill } } : {}),
    paths: m.paths.map((a) => [...a]),
    rows: m.rows.map((r) => ({
      ...r,
      p: r.p.map((x) => x.clone()),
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
export function curve(
  p: V[],
  tags: Tag[],
  closed: boolean,
  control: boolean,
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
    if (tag === "Arc") {
      const cut = Math.min(l, r) / 2,
        from = mix(b, a, cut / l),
        to = mix(b, c, cut / r),
        arc = circle(from, to, u.normalize());
      const x = 0.5 - cut / l,
        y = 0.5 + cut / r;
      round = (t) =>
        t < x
          ? mix(start, from, t / x)
          : t > y
            ? mix(to, end, (t - y) / (1 - y))
            : arc((t - x) / (y - x));
    }
    return { tag, tangent, round };
  });
  const spans = Array.from({ length: count }, (_, i): Eval => {
    const j = (i + 1) % n,
      a = p[i],
      b = p[j],
      x = nodes[i],
      y = nodes[j];
    if (control) return (t) => (t < 0.5 ? x.round(0.5 + t) : y.round(t - 0.5));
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
  const profiles = path.map((i) =>
    curve(m.rows[i].p, m.rows[i].tags, m.closed, control),
  );
  const tags = path.map((i) => m.rows[i].across);
  // At a branch the child inherits the evaluated seam, even when its cage rounds away.
  if (path !== m.paths[0] && m.paths.length > 1) {
    const parent = m.paths[0],
      joint = parent.indexOf(path[0]);
    if (joint >= 0) {
      const source = parent.map((i) =>
        curve(m.rows[i].p, m.rows[i].tags, m.closed, control),
      );
      profiles[0] = (u) =>
        curve(
          source.map((f) => f(u)),
          parent.map((i) => m.rows[i].across),
          false,
          control,
        )(joint);
    }
  }
  return Array.from(
    {
      length: steps * Math.max(0, m.rows[0].p.length - (m.closed ? 0 : 1)) + 1,
    },
    (_, i) => {
      const f = curve(
        profiles.map((g) => g(i / steps)),
        tags,
        false,
        control,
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
    f = curve(r.p, r.tags, true, control);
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
