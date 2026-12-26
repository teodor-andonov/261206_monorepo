import { test } from "node:test";
import assert from "node:assert/strict";
import { Vector3 as V } from "three";
import { curve, grid, copy } from "../kernel.ts";
import { example, names } from "../examples.ts";
test("exact square circle and identical input", () => {
  const m = example("Square"),
    original = copy(m);
  for (const control of [false, true]) {
    const r = m.rows[0],
      f = curve(r.p, r.tags, true, control);
    for (let i = 0; i < 401; i++)
      assert.ok(
        Math.abs(f(i / 100).length() - (control ? 50 : Math.sqrt(5000))) < 1e-8,
      );
  }
  assert.deepEqual(m, original);
});
test("every interpolation station, both open ends and shared sections", () => {
  for (const name of names.slice(0, -1)) {
    const m = example(name);
    for (const path of m.paths) {
      const g = grid(m, path, false, 4);
      path.forEach((r, k) =>
        m.rows[r].p.forEach((p, i) =>
          assert.ok(g[i * 4][k * 4].distanceTo(p) < 1e-7),
        ),
      );
    }
  }
});
test("mixed tags and repeated points remain finite", () => {
  for (const c of [true, false])
    for (const a of ["Sharp", "Smooth", "Arc"] as const) {
      const f = curve(
        [new V(), new V(), new V(10, 0, 1), new V(22, 0, 2)],
        ["Arc", a, "Arc", "Sharp"],
        false,
        c,
      );
      for (let i = 0; i <= 30; i++)
        assert.ok(Number.isFinite(f(i / 10).length()));
    }
});
test("editing middle section changes both strips", () => {
  const m = example("Canopy");
  for (const control of [true, false]) {
    const g = grid(m, m.paths[0], control, 8);
    m.rows[1].p[2].z += 10;
    const next = grid(m, m.paths[0], control, 8);
    for (const j of [4, 12]) assert.ok(next[16][j].distanceTo(g[16][j]) > 1);
  }
});
import { fillGrid } from "../kernel.ts";
test("branch inherits parent seam and division keeps loop perimeter", () => {
  for (const c of [true, false]) {
    const b = example("Branch"),
      a = grid(b, b.paths[0], c),
      d = grid(b, b.paths[1], c);
    a.forEach((col, k) => assert.ok(col[16].distanceTo(d[k][0]) < 1e-7));
    const m = example("Square");
    m.fill = { start: 1, divide: false, z: 28, tag: "Arc" };
    const before = fillGrid(m, c);
    m.fill.divide = true;
    fillGrid(m, c).forEach((col, i) => {
      assert.ok(col[0].distanceTo(before[i][0]) < 1e-7);
      assert.ok(col[32].distanceTo(before[i][16]) < 1e-7);
    });
  }
});
