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
test("independent branch strips share the same seam and division keeps loop perimeter", () => {
  for (const c of [true, false]) {
    const b = example("Branch"),
      a = grid(b, b.paths[0], c),
      d = grid(b, b.paths[1], c);
    const third = grid(b, b.paths[2], c);
    a.forEach((col, k) => {
      assert.ok(col[0].distanceTo(d[k][0]) < 1e-7);
      assert.ok(col[0].distanceTo(third[k][0]) < 1e-7);
    });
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
import { rounded } from "../examples.ts";
import { fit, frame, handles, orbit } from "../view.ts";
test("radius recipe is circular and tangent at both ends", () => {
  for (const d of [1, 16, 22.25, 37.9]) {
    const r = rounded(d).rows[0],
      f = curve(r.p, r.tags, true, false),
      center = new V(85 - d, 38 - d, 0);
    for (let i = 0; i <= 80; i++)
      assert.ok(Math.abs(f(i / 40).distanceTo(center) - d) < 1e-7);
    for (const t of [0, 2])
      assert.ok(
        f(t + 0.00001)
          .sub(f(t))
          .normalize()
          .dot(
            f(t)
              .sub(f(t ? 2 - 0.00001 : 12 - 0.00001))
              .normalize(),
          ) > 0.99999,
      );
  }
});
test("locked cameras pan without rotation and handles map to one axis", () => {
  const m = example("Pavilion");
  for (const view of ["Top", "Front", "Side", "3D"] as const) {
    const a = fit(m, view),
      b = orbit(a, 20, 30),
      p = m.rows[0].p[0];
    if (view !== "3D") {
      const diff = frame(b, 900, 650)
        .project(p)
        .sub(frame(a, 900, 650).project(p));
      assert.ok(diff.distanceTo(new V(20, 30, 0)) < 1e-8);
    } else assert.ok(b.yaw < a.yaw && b.tilt < a.tilt);
    const axes = handles(a, 900, 650, p);
    assert.equal(axes.length, view === "3D" ? 3 : 2);
    for (const h of axes)
      assert.ok(
        h
          .move(h.dir.x * 30, h.dir.y * 30)
          .normalize()
          .distanceTo(h.axis) < 1e-8,
      );
  }
});
test("pavilion ribs cross all six sections at the authored stations", () => {
  const m = example("Pavilion"),
    g = grid(m, m.paths[0], false, 8);
  m.rows.forEach((r, k) =>
    r.p.forEach((p, i) => assert.ok(g[i * 8][k * 8].distanceTo(p) < 1e-7)),
  );
});
import { limit, resizeThrough } from "../kernel.ts";
import { zoomAt, pick } from "../view.ts";
test("individual fillets use both edges, clamp and keep tangent contacts", () => {
  const p = [new V(0, 40, 0), new V(), new V(80, 0, 0)],
    tags = ["Sharp", "Arc", "Sharp"] as const;
  assert.ok(Math.abs(limit(p, [...tags], false, 1) - 40) < 1e-8);
  for (const radius of [null, 5, 100]) {
    const size = Math.min(40, radius ?? 40),
      c = new V(size, size, 0),
      f = curve(p, [...tags], false, true, [null, radius]);
    for (let i = 0; i <= 20; i++)
      assert.ok(Math.abs(f(0.75 + i / 40).distanceTo(c) - size) < 1e-7);
  }
});
test("through radius respects chord feasibility and fixes endpoints", () => {
  const a = new V(-4, 0, 0),
    b = new V(0, 1, 0),
    c = new V(4, 0, 0);
  assert.equal(resizeThrough(a, b, c, 3), undefined);
  assert.ok(resizeThrough(a, b, c, 5)!.distanceTo(new V(0, 2, 0)) < 1e-7);
});
test("cursor stays on the same world point through zoom at arbitrary pan", () => {
  const m = example("Square"),
    cam = { ...fit(m, "Front"), x: 31, y: -14 },
    pt = m.rows[0].p[1],
    q = frame(cam, 900, 700).project(pt);
  const next = zoomAt(cam, q.x - 450, q.y - 350, 2.2);
  assert.ok(frame(next, 900, 700).project(pt).distanceTo(q) < 1e-7);
});
test("pick chooses the clicked curve independently of draw order", () => {
  const a = example("Square"),
    b = example("Rectangle");
  assert.equal(pick([b, a], true, (p) => p, 50, 0)?.obj, 1);
  assert.equal(pick([b, a], true, (p) => p, 0, 38)?.obj, 0);
});
test("two square sections and two poles reproduce spherical positions", () => {
  const m = example("Sphere");
  for (const col of grid(m, m.paths[0], true, 16))
    for (const p of col) assert.ok(Math.abs(p.length() - 60) < 1e-6);
});
test("all five strips meet independently of strip order", () => {
  const m = example("Five-way seam");
  m.rows[0].p[1].x += 30;
  const a = grid(m, m.paths[0], true);
  for (const path of m.paths.slice().reverse())
    grid(m, path, true).forEach((col, i) =>
      assert.ok(col[0].distanceTo(a[i][0]) < 1e-7),
    );
});
test("notch limits both inside corners without shrinking distant radii", () => {
  const { p, tags } = example("Tight return").rows[0];
  for (const i of [4, 5])
    assert.ok(Math.abs(limit(p, tags, true, i) - 10) < 1e-7);
  assert.ok(limit(p, tags, true, 0) > 20);
});
import { box, pipe, splitSurface } from "../experiments.ts";
function openEdges(faces: V[][]) {
  const counts = new Map<string, number>();
  const key = (p: V) =>
    p
      .toArray()
      .map((x) => Math.round(x * 1e6))
      .join();
  for (const face of faces)
    face.forEach((p, i) => {
      const k = [key(p), key(face[(i + 1) % face.length])].sort().join("/");
      counts.set(k, (counts.get(k) ?? 0) + 1);
    });
  return [...counts.values()].filter((n) => n !== 2).length;
}
test("independent edge radii leave no unmatched box seams", () => {
  for (const radii of [
    Array(12).fill(16),
    [8, 23, 42, 5, 18, 26, 15, 27, 9, 14, 31, 33],
  ]) {
    const patches = box(radii).patches;
    assert.equal(patches.filter((p) => p.id >= 0).length, 12);
    assert.equal(openEdges(patches.flatMap((p) => p.faces)), 0);
  }
});
test("Y pipe joins all inner and outer seams and end rims", () => {
  for (const angle of [52, 78, 140])
    assert.equal(
      openEdges(pipe(angle, 24, 4, 5).patches.flatMap((p) => p.faces)),
      0,
    );
});
test("subdomain cut stays on source and rebuilt strips share a seam", () => {
  for (const cut of [0.05, 0.42, 0.95]) {
    assert.equal(splitSurface(cut, false, 0, 30).deviation, 0);
    const rebuilt = splitSurface(cut, true, 20, 30);
    assert.ok(rebuilt.deviation! >= 19.99);
    const [a, b] = rebuilt.patches;
    a.lines[3].forEach((p, i) => assert.ok(p.distanceTo(b.lines[2][i]) < 1e-8));
  }
});
