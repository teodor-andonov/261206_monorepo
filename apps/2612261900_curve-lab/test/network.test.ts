import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 as V } from "three";
import { row, grid, copy } from "../kernel.ts";
import { canopy, network, networkGrid, single, loft } from "../network.ts";
const line = (...ps: number[][]) =>
  single(row(ps.map(([x, y, z]) => new V(x, y, z))));
test("unordered and reversed 3 by 3 rails create four cells and shared points", () => {
  const list = [
    line([0, 0], [2, 0]),
    line([1, 2], [1, 0]),
    line([2, 2], [0, 2]),
    line([2, 0], [2, 2]),
    line([0, 1], [2, 1]),
    line([0, 0], [0, 2]),
  ];
  const m = network(list),
    v = copy(m);
  assert.equal(list[0].rows[0].p.length, 2);
  v.rows[1].p[1].z = 12;
  assert.equal(v.rows[4].p[1].z, 12);
  assert.equal(m.rows[4].p[1].z, 0);
  const { g } = networkGrid(v, true);
  assert.equal(g[16][16].z, 12);
  assert.equal(g.length, 33);
});
test("network preserves all sampled rails after a shared control moves", () => {
  const m = canopy();
  m.rows[2].p[1].z += 15;
  for (const c of [false, true]) {
    const { g, rails } = networkGrid(m, c);
    m.net!.u.forEach((a, i) =>
      rails[a].forEach((p, k) => assert.ok(g[k][16 * i].distanceTo(p) < 1e-7)),
    );
    m.net!.v.forEach((a, i) =>
      rails[a].forEach((p, k) => assert.ok(g[16 * i][k].distanceTo(p) < 1e-7)),
    );
  }
});
test("skew curves are not welded at screen crossings", () =>
  assert.throws(() =>
    network([
      line([0, 0], [2, 0]),
      line([0, 2], [2, 2]),
      line([0, 0], [0, 2]),
      line([2, 0, 1], [2, 2, 1]),
    ]),
  ));
test("loft aligns reversed open curves with unequal point counts", () => {
  const m = loft([line([0, 0], [8, 0]), line([8, 5], [4, 5, 4], [0, 5])]);
  const g = grid(m, m.paths[0], true);
  assert.equal(g.length, 33);
  assert.equal(g[0][16].x, 0);
  assert.equal(g[32][0].x, 8);
});
