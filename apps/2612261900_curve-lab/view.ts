import { Vector3 as V } from "three";
import { fillGrid, grid, type Model } from "./kernel.ts";
export type Camera = {
  yaw: number;
  tilt: number;
  zoom: number;
  x: number;
  y: number;
  center: V;
};
export function fit(m: Model, top = false): Camera {
  const pts = m.rows.flatMap((r) => r.p),
    center = pts
      .reduce((a, p) => a.add(p), new V())
      .divideScalar(pts.length || 1);
  const radius = Math.max(25, ...pts.map((p) => p.distanceTo(center)));
  return {
    yaw: top ? 0 : 0.58,
    tilt: top ? Math.PI / 2 : 0.54,
    zoom: 0.375 / (pts.length ? radius : 100),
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
          .addScaledVector(
            new V(-right.y, right.x, 0),
            -dy / k / Math.max(0.12, Math.sin(b)),
          );
  return { project, delta, k };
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
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    d = devicePixelRatio;
  canvas.width = w * d;
  canvas.height = h * d;
  const c = canvas.getContext("2d")!;
  c.scale(d, d);
  const { project, k } = frame(cam, w, h);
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
  base.z = 0;
  for (let i = -20; i <= 20; i++)
    for (const swap of [false, true]) {
      const pts = [-20, 20].map((j) =>
        project(
          base
            .clone()
            .add(new V(swap ? i : j, swap ? j : i, 0).multiplyScalar(step)),
        ),
      );
      stroke(pts, "#dce0e3", 0.65);
    }
  const N = 16,
    make = (alt: boolean) =>
      m.fill ? [fillGrid(m, alt, N)] : m.paths.map((p) => grid(m, p, alt, N)),
    meshes = make(control),
    faces: { z: number; q: V[]; color: string }[] = [];
  for (const g of meshes)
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
          z: q.reduce((s, p) => s + p.z, 0),
          q,
          color: "rgb(" + [v - 11, v + 2, v + 13].join(",") + ")",
        });
      }
  for (const { q, color } of faces.sort((a, b) => a.z - b.z)) {
    c.beginPath();
    q.forEach((p) => c.lineTo(p.x, p.y));
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 0.8;
    c.stroke();
  }
  function lines(g: V[][], path: number[], alt: boolean) {
    const cols = g.map((r) => r.map(project));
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
    if (overlay) make(!control).forEach((g, i) => lines(g, m.paths[i], true));
  }
  if (cage) {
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
          sel = i === ri && pi === j;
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
  const pts = meshes.flat(2);
  return ["x", "y", "z"].map((axis) => {
    const a = pts.map((p) => p[axis as "x" | "y" | "z"]);
    return a.length ? (Math.max(...a) - Math.min(...a)).toFixed(2) : "0";
  });
}
