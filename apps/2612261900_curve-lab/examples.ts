import { Vector3 as V } from "three";
import { row, type Model, type Tag } from "./kernel.ts";
const loop = (x: number, y: number, z = 0) => [
  new V(-x, -y, z),
  new V(x, -y, z),
  new V(x, y, z),
  new V(-x, y, z),
];
export const names = [
  "Canopy",
  "Square",
  "Rectangle",
  "Irregular",
  "Column",
  "Branch",
  "Blank",
];
export function example(name: string): Model {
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
      [1, 0, 2],
      [0, 3],
    ];
  }
  if (name === "Blank") {
    rows = [row([])];
    closed = false;
  }
  return { closed, paths, rows };
}
