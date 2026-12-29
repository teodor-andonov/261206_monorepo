import { studies } from "./studies.ts";
import { Vector3 as V } from "three";
import { row, type Model, type Tag } from "./kernel.ts";
const loop = (x: number, y: number, z = 0) => [
  new V(-x, -y, z),
  new V(x, -y, z),
  new V(x, y, z),
  new V(-x, y, z),
];
export const names = [
  ...Object.keys(studies),
  "Pavilion",
  "Filleted rectangle",
  "Canopy",
  "Square",
  "Rectangle",
  "Irregular",
  "Column",
  "Branch",
  "Blank",
];
export function example(name: string): Model {
  if (studies[name]) return studies[name].make();
  if (name === "Filleted rectangle") return rounded(16);
  if (name === "Pavilion") return pavilion();
  let closed = true,
    paths = [[0]];
  const polygon = (p: V[], tag: Tag = "Arc") => [row(p, tag)];
  let rows = polygon(loop(50, 50));
  if (name === "Rectangle") rows = polygon(loop(85, 38));
  if (name === "Irregular")
    rows = polygon(
      [
        [-72, -22],
        [-12, -55],
        [56, -31],
        [69, 25],
        [12, 29],
        [-34, 58],
      ].map(([x, y]) => new V(x, y, 0)),
      "Smooth",
    );
  if (name === "Column") {
    rows = [-68, 68].map((z) => row(loop(42, 42, z), "Arc"));
    paths = [[0, 1]];
  }
  if (name === "Canopy") {
    closed = false;
    rows = [
      [-56, [-12, 18, 42, 23, -10]],
      [0, [21, 40, 15, -10, 14]],
      [56, [-8, 8, -13, 15, 47]],
    ].map(([y, z]) =>
      row((z as number[]).map((h, i) => new V((i - 2) * 44, y as number, h))),
    );
    paths = [[0, 1, 2]];
  }
  if (name === "Branch") {
    closed = false;
    rows = [
      [0, 0],
      [-70, 52],
      [65, 58],
      [4, -75],
    ].map(([y, z]) =>
      row([-66, 0, 66].map((x) => new V(x, y, z + (x ? 0 : 18)))),
    );
    paths = [
      [0, 1],
      [0, 2],
      [0, 3],
    ];
  }
  if (name === "Blank") {
    rows = [row([])];
    closed = false;
  }
  return { closed, paths, rows };
}
// Radius determines stations on the result, never a virtual corner interpolated by the curve.
export function rounded(radius: number): Model {
  const p: V[] = [],
    tags: Tag[] = [];
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2,
      origin = new V(
        (k === 0 || k === 3 ? 1 : -1) * (85 - radius),
        (k < 2 ? 1 : -1) * (38 - radius),
        0,
      );
    for (let j = 0; j < 3; j++) {
      const angle = a + (j * Math.PI) / 4;
      p.push(
        origin
          .clone()
          .add(
            new V(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(radius),
          ),
      );
      tags.push(j === 1 ? "Arc" : "Sharp");
    }
  }
  return {
    radius,
    closed: true,
    paths: [[0]],
    rows: [{ p, tags, across: "Smooth" }],
  };
}
// Alternating low feet and high portals, a rolled shoulder and a twisted oculus.
function pavilion(): Model {
  const rows = [
    [118, 18, 25, 0],
    [111, 39, 24, 0.035],
    [95, 55, 20, 0.09],
    [66, 65, 12, 0.18],
    [40, 76, 8, 0.27],
    [26, 91, 6, 0.32],
  ].map(([radius, z, d, twist], k) => {
    const p = Array.from({ length: 10 }, (_, i) => {
      const t = (i * Math.PI) / 5,
        phase = i % 2 === 0 ? -1 : 1,
        a = t + twist;
      const r = radius * (1 + 0.12 * phase + 0.09 * Math.cos(3 * t));
      return new V(
        1.19 * r * Math.cos(a),
        r * Math.sin(a),
        k === 0 && phase < 0
          ? 0
          : z + d * phase + 10 * Math.sin(2 * t + twist * 6),
      );
    });
    return row(p, "Smooth", k === 3 ? "Arc" : "Smooth");
  });
  return { rows, paths: [rows.map((_, i) => i)], closed: true, pavilion: true };
}
