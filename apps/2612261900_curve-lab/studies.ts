import { Vector3 as V } from "three";
import { row, type Model, type Row } from "./kernel.ts";
const ring = (x: number, y: number, z: number, angle = 0) =>
  row(
    [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ].map(([a, b]) => new V(a, b, z).applyAxisAngle(new V(0, 0, 1), angle)),
    "Arc",
  );
const skin = (...rows: Row[]): Model => ({
  rows,
  closed: true,
  paths: [rows.map((_, i) => i)],
});
export const studies: Record<string, { hint: string; make: () => Model }> = {
  "Round to square": {
    hint: "Select the blue waist and scale it. Watch the round base turn into the square outlet.",
    make() {
      const top = ring(47, 47, 75);
      top.tags.fill("Sharp");
      return skin(
        ring(65, 65, -75),
        ring(65, 65, -46),
        { ...ring(48, 48, 37), radii: [12, 12, 12, 12] },
        top,
      );
    },
  },
  "Tight return": {
    hint: "Try R20 at the notch. The short edge limits two corners while longer edges stay free.",
    make() {
      const r = row(
        [
          [-90, -52],
          [90, -52],
          [90, 52],
          [10, 52],
          [10, -14],
          [-10, -14],
          [-10, 52],
          [-90, 52],
        ].map(([x, y]) => new V(x, y, 0)),
        "Arc",
      );
      r.radii = r.p.map(() => 20);
      return skin(r);
    },
  },
  "Unequal corners": {
    hint: "Four different radii on one extrusion. Shift-select neighbours and round them together.",
    make() {
      return skin(
        ...[-52, 52].map((z) => ({
          ...ring(80, 54, z),
          radii: [7, 19, 33, 49],
        })),
      );
    },
  },
  "Twisted tower": {
    hint: "Select a floor and drag Rotate. Look for folds where neighbouring floors twist too far.",
    make() {
      return skin(
        ...Array.from({ length: 6 }, (_, i) => ({
          ...ring(52 + 9 * Math.cos(i), 34, i * 41 - 102.5, i * 0.27),
          radii: [9, 9, 9, 9],
        })),
      );
    },
  },
  Sphere: {
    hint: "Two square rings and two collapsed poles. In Control every sample should lie 60 mm from the centre. Turn off Cage to inspect.",
    make() {
      const rows = [
        ring(0, 0, -60),
        ring(60, 60, -60),
        ring(60, 60, 60),
        ring(0, 0, 60),
      ];
      rows.forEach((r) => (r.across = "Arc"));
      return skin(...rows);
    },
  },
  "Five-way seam": {
    hint: "Move the common spine. All five sheets should meet, with no preferred pair forced smooth.",
    make() {
      const make = (x: number, y: number) =>
        row([new V(x, y, -62), new V(x + 13, y, 0), new V(x, y, 62)]);
      const rows = [make(0, 0)],
        paths: number[][] = [];
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5;
        rows.push(make(83 * Math.cos(a), 83 * Math.sin(a)));
        paths.push([0, i + 1]);
      }
      return { rows, paths, closed: false };
    },
  },
};
