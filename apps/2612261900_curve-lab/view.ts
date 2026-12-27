import { Vector3 as V } from "three";
import { networkGrid } from "./network.ts";
import { fillGrid, grid, type Model } from "./kernel.ts";
export type View = "Top" | "Front" | "Side" | "3D";
export type Camera = {
  view: View;
  yaw: number;
  tilt: number;
  zoom: number;
  x: number;
  y: number;
  center: V;
};
export function fit(m: Model, view: View = "3D"): Camera {
  const pts = m.rows.flatMap((r) => r.p),
    center = pts
      .reduce((a, p) => a.add(p), new V())
      .divideScalar(pts.length || 1);
  const radius = Math.max(25, ...pts.map((p) => p.distanceTo(center)));
  return {
    view,
    yaw: view === "Side" ? Math.PI / 2 : view === "3D" ? 0.58 : 0,
    tilt: view === "Top" ? Math.PI / 2 : view === "3D" ? 0.42 : 0,
    zoom: (m.pavilion ? 0.45 : 0.375) / (pts.length ? radius : 100),
    x: 0,
    y: 0,
    center,
  };
}
export function frame(cam: Camera, w: number, h: number) {
  const { yaw: a, tilt: b } = cam,
    k = Math.min(w, h) * cam.zoom;
  const right = new V(Math.cos(a), Math.sin(a), 0),
    up = new V(
      -Math.sin(a) * Math.sin(b),
      Math.cos(a) * Math.sin(b),
      Math.cos(b),
    ),
    eye = right.clone().cross(up);
  const project = (p: V) => {
    const v = p.clone().sub(cam.center);
    return new V(
      w / 2 + cam.x + k * v.dot(right),
      h / 2 + cam.y - k * v.dot(up),
      v.dot(eye),
    );
  };
  const delta = (dx: number, dy: number, z: boolean) =>
    z
      ? new V(0, 0, -dy / k)
      : right
          .clone()
          .multiplyScalar(dx / k)
          .addScaledVector(up, -dy / k);
  return { project, delta, k, right, up };
}
export function handles(cam: Camera, w: number, h: number, p: V) {
  const { project, k } = frame(cam, w, h),
    o = project(p);
  return [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)].flatMap((axis, i) => {
    const dir = project(p.clone().add(axis)).sub(o);
    dir.z = 0;
    const scale = dir.length();
    if (scale < k * 0.15) return [];
    dir.normalize();
    return [
      {
        o,
        dir,
        axis,
        color: ["#d54043", "#07875e", "#255feb"][i],
        label: "XYZ"[i],
        move: (x: number, y: number) =>
          axis.clone().multiplyScalar((x * dir.x + y * dir.y) / scale),
      },
    ];
  });
}
export function orbit(cam: Camera, dx: number, dy: number): Camera {
  if (cam.view !== "3D") return { ...cam, x: cam.x + dx, y: cam.y + dy };
  return {
    ...cam,
    yaw: cam.yaw - dx * 0.008,
    tilt: Math.max(-1.56, Math.min(1.56, cam.tilt - dy * 0.008)),
  };
}

export function zoomAt(cam: Camera, x: number, y: number, factor: number) {
  const zoom = Math.max(0.00001, Math.min(500, cam.zoom * factor)),
    k = zoom / cam.zoom;
  return { ...cam, zoom, x: x + (cam.x - x) * k, y: y + (cam.y - y) * k };
}
// Immutable model identities allow camera changes to reuse the tessellation.
const meshesCache = [
  new WeakMap<Model, V[][][]>(),
  new WeakMap<Model, V[][][]>(),
];
function meshesFor(m: Model, control: boolean) {
  const c = +control,
    saved = meshesCache[c].get(m);
  if (saved) return saved;
  const step = m.pavilion ? 8 : 16;
  let result: V[][][];
  if (m.net) {
    const { g, rails } = networkGrid(m, control, step);
    cache[c].set(m, rails);
    result = [g];
  } else
    result = m.fill
      ? [fillGrid(m, control, step)]
      : m.paths.map((p) => grid(m, p, control, step));
  meshesCache[c].set(m, result);
  return result;
}
// Models are replaced on edits. Cache sampled profiles for pointer hover.
const cache = [new WeakMap<Model, V[][]>(), new WeakMap<Model, V[][]>()];
export function paths(m: Model, control: boolean) {
  const saved = cache[+control].get(m);
  if (saved) return saved;
  const step = m.pavilion ? 8 : 16;
  const out: V[][] = [];
  const grids = meshesFor(m, control);
  if (m.net) return cache[+control].get(m)!;
  for (const path of m.paths) {
    const g = m.fill
      ? grid(m, path, control, step)
      : grids[m.paths.indexOf(path)];
    path.forEach((ri, k) => {
      out[ri] = g.map((col) => col[k * step]);
    });
  }
  cache[+control].set(m, out);
  return out;
}
export function pick(
  models: Model[],
  control: boolean,
  project: (v: V) => V,
  x: number,
  y: number,
) {
  let best = 8,
    hit: { obj: number; row: number; station: number } | undefined;
  models.forEach((model, obj) =>
    paths(model, control).forEach((ps, row) => {
      for (let i = 1; i < ps.length; i++) {
        const a = project(ps[i - 1]),
          b = project(ps[i]),
          dx = b.x - a.x,
          dy = b.y - a.y;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1),
          ),
        );
        const d = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
        if (d < best) {
          best = d;
          const t0 = (i - 1 + t) / (ps.length - 1),
            knots = model.net?.stations[row];
          let station =
            t0 * (model.rows[row].p.length - (model.closed ? 0 : 1));
          if (knots) {
            const q = t0 * (knots.length - 1),
              h = Math.min(Math.floor(q), knots.length - 2);
            station = knots[h] + (q - h) * (knots[h + 1] - knots[h]);
          }
          hit = {
            obj,
            row,
            station: Math.round(station) % model.rows[row].p.length,
          };
        }
      }
    }),
  );
  return hit;
}
export function render(
  canvas: HTMLCanvasElement,
  m: Model,
  cam: Camera,
  control: boolean,
  overlay: boolean,
  cage: boolean,
  wire: boolean,
  ri: number,
  pi: number,
  gizmo: boolean,
  ribs: boolean,
  others: Model[] = [],
  layer = false,
  selected: number[] = [],
  pivot?: V,
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = devicePixelRatio;
  if (!layer) {
    canvas.width = w * d;
    canvas.height = h * d;
  }
  const c = canvas.getContext("2d")!;
  c.setTransform(d, 0, 0, d, 0, 0);
  c.textAlign = "start";
  const { project, k, right, up } = frame(cam, w, h);
  function stroke(p: V[], color: string, width = 1, dash: number[] = []) {
    c.beginPath();
    p.forEach((q) => c.lineTo(q.x, q.y));
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.stroke();
    c.setLineDash([]);
  }
  const step = 10 ** Math.ceil(Math.log10(14 / k)),
    base = cam.center.clone().divideScalar(step).round().multiplyScalar(step);
  const vertical = cam.view === "Side" || cam.view === "Front";
  if (!vertical) base.z = 0;
  if (!layer)
    for (let i = -20; i <= 20; i++)
      for (const swap of [false, true]) {
        const pts = [-20, 20].map((j) =>
          project(
            base.clone().add(
              (vertical
                ? right
                    .clone()
                    .multiplyScalar(swap ? i : j)
                    .addScaledVector(up, swap ? j : i)
                : new V(swap ? i : j, swap ? j : i, 0)
              ).multiplyScalar(step),
            ),
          ),
        );
        stroke(pts, "#dce0e3", 0.65);
      }
  for (const other of others)
    render(
      canvas,
      other,
      cam,
      control,
      false,
      false,
      wire,
      -1,
      -1,
      false,
      ribs,
      [],
      true,
    );
  const N = m.pavilion ? 8 : 16,
    make = (alt: boolean) => meshesFor(m, alt),
    meshes = make(control),
    faces: {
      z: number;
      q: V[];
      color: string;
      i: number;
      j: number;
      strip: number;
    }[] = [];
  for (const [strip, g] of meshes.entries())
    for (let i = 1; i < g.length; i++)
      for (let j = 1; j < g[i].length; j++) {
        const a = g[i - 1][j - 1],
          b = g[i][j - 1],
          f = g[i][j],
          e = g[i - 1][j];
        const normal = f.clone().sub(a).cross(e.clone().sub(b)).normalize();
        const light = Math.abs(normal.dot(new V(-0.45, -0.22, 0.86))),
          v = Math.round(106 + 113 * light);
        const q = [a, b, f, e].map(project);
        faces.push({
          strip,
          i,
          j,
          z: q.reduce((s, p) => s + p.z, 0),
          q,
          color: "rgb(" + [v - 11, v + 2, v + 13].join(",") + ")",
        });
      }
  for (const { q, color, i, j, strip } of faces.sort((a, b) => a.z - b.z)) {
    c.beginPath();
    q.forEach((p) => c.lineTo(p.x, p.y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 0.8;
    c.stroke();
    if (!m.fill) {
      // Paint crossings in the same depth order as the skin.
      const trace = (a: V, b: V, t: number, along: boolean) => {
        const major = t % N === 0,
          active = along
            ? (m.net ? m.net.u[t / N] : m.paths[strip][t / N]) === ri
            : m.net
              ? m.net.v[t / N] === ri
              : t === pi * N || (pi === 0 && t === m.rows[0].p.length * N);
        if (major && (along || m.net || (ribs && m.pavilion)))
          stroke(
            [a, b],
            active ? (along || m.net ? "#135bea" : "#c46219") : "#283e50",
            active ? 2.6 : 1.5,
          );
        else if (wire && t % 4 === 0) stroke([a, b], "#253a4a55", 0.7);
      };
      trace(q[0], q[1], j - 1, true);
      trace(q[3], q[2], j, true);
      trace(q[0], q[3], i - 1, false);
      trace(q[1], q[2], i, false);
      if (m.pavilion && ribs)
        for (const [k, x, y] of [
          [0, i - 1, j - 1],
          [1, i, j - 1],
          [2, i, j],
          [3, i - 1, j],
        ])
          if (!(x % N || y % N)) {
            c.beginPath();
            c.arc(q[k].x, q[k].y, 3, 0, 2 * Math.PI);
            c.fillStyle = "white";
            c.fill();
            c.strokeStyle = "#964b15";
            c.lineWidth = 1.5;
            c.stroke();
          }
    }
  }
  function lines(g: V[][], path: number[], alt: boolean) {
    const cols = g.map((r) => r.map(project));
    if (!alt && !m.fill && path.length > 1) return;
    if (wire && !alt)
      cols.forEach((col, i) => {
        if (i % 4 === 0) stroke(col, "#253a4a66", 0.75);
      });
    for (let j = 0; j < cols[0].length; j += 4) {
      const boundary = j % N === 0;
      if (!boundary && (!wire || alt)) continue;
      const selected =
        boundary &&
        (m.fill ? j === 0 || j === cols[0].length - 1 : path[j / N] === ri);
      stroke(
        cols.map((col) => col[j]),
        alt
          ? "#cb6125"
          : selected
            ? "#135bea"
            : boundary
              ? "#203242"
              : "#253a4a66",
        alt ? 1.8 : selected ? 2.6 : boundary ? 1.6 : 0.75,
        alt ? [7, 4] : [],
      );
    }
  }
  if (m.rows[0].p.length) {
    meshes.forEach((g, i) => lines(g, m.paths[i], false));
    if (overlay && m.net)
      paths(m, !control).forEach((r) =>
        stroke(r.map(project), "#cb6125", 1.8, [6, 4]),
      );
    else if (overlay)
      make(!control).forEach((g, i) => lines(g, m.paths[i], true));
  }
  if (cage) {
    if (!m.net && !m.loft)
      for (const path of m.paths)
        m.rows[0].p.forEach((_, j) =>
          stroke(
            path.map((i) => project(m.rows[i].p[j])),
            "#30384480",
            1,
            [4, 4],
          ),
        );
    m.rows.forEach(({ p }, i) => {
      if (m.closed && p.length)
        stroke([...p, p[0]].map(project), "#33415599", 1, [5, 4]);
      else stroke(p.map(project), "#33415599", 1, [5, 4]);
      p.forEach((v, j) => {
        const q = project(v),
          sel = i === ri && selected.includes(j);
        c.beginPath();
        c.arc(q.x, q.y, sel ? 6 : 4.3, 0, Math.PI * 2);
        c.fillStyle = sel ? "#145ceb" : "white";
        c.fill();
        c.strokeStyle = i === ri ? "#145ceb" : "#304354";
        c.lineWidth = 1.8;
        c.stroke();
        if (sel) {
          c.fillStyle = "#1249b3";
          c.font = "bold 12px sans-serif";
          c.fillText("P" + (j + 1), q.x + 10, q.y - 9);
        }
      });
    });
  }
  if (gizmo && m.rows[ri].p[pi]) {
    for (const { o, dir, color, label } of handles(
      cam,
      w,
      h,
      pivot ?? m.rows[ri].p[pi],
    )) {
      const tip = o.clone().addScaledVector(dir, 64);
      stroke([o, tip], "#fff", 5);
      stroke([o, tip], color, 2.8);
      c.beginPath();
      c.arc(tip.x, tip.y, 10, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = "white";
      c.lineWidth = 1.5;
      c.stroke();
      c.fillStyle = "white";
      c.textAlign = "center";
      c.font = "bold 11px sans-serif";
      c.fillText(label, tip.x, tip.y + 4);
    }
  }
  const pts = meshes.flat(2);
  return ["x", "y", "z"].map((axis) => {
    const a = pts.map((p) => p[axis as "x" | "y" | "z"]);
    return a.length ? (Math.max(...a) - Math.min(...a)).toFixed(2) : "0";
  });
}
