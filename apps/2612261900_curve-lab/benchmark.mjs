import { Vector3, Vector4 } from "three";
import { NURBSSurface } from "three/examples/jsm/curves/NURBSSurface.js";
import { calcBasisFunctions } from "three/examples/jsm/curves/NURBSUtils.js";
import { grid } from "./kernel.ts";
import { canopy, networkGrid, loft, single } from "./network.ts";
const net = canopy(),
  rows = net.rows.slice(0, 4),
  strip = loft(rows.map((r) => single(r)));
const knots = [0, 0, 0, 0, 1, 1, 1, 1];
const surface = new NURBSSurface(
  3,
  3,
  knots,
  knots,
  rows.map((r) =>
    r.p.map((p) => new Vector4(p.x, p.y, p.z, 1 + Math.abs(p.z) / 100)),
  ),
);
// Rebuild sampled positions from prepared definitions. No drawing, topology search or mesh caching.
for (const step of [16, 32]) {
  const N = 3 * step;
  function batched() {
    const b = Array.from({ length: N + 1 }, (_, i) =>
      calcBasisFunctions(3, i / N, 3, knots),
    );
    const hp = surface.controlPoints.map((row) =>
      row.map((p) => new Vector4(p.x * p.w, p.y * p.w, p.z * p.w, p.w)),
    );
    function blend(values, basis) {
      const v = new Vector4(0, 0, 0, 0);
      for (let i = 0; i < 4; i++) v.addScaledVector(values[i], basis[i]);
      return v;
    }
    return b.map((u) => {
      const columns = [0, 1, 2, 3].map((j) =>
        blend(
          hp.map((r) => r[j]),
          u,
        ),
      );
      return b.map((v) => {
        const q = blend(columns, v);
        return new Vector3(q.x / q.w, q.y / q.w, q.z / q.w);
      });
    });
  }
  const methods = {
    batched,
    loft: () => grid(strip, strip.paths[0], true, step),
    network: () => networkGrid(net, true, step).g,
    threeNurbs: () =>
      Array.from({ length: N + 1 }, (_, i) =>
        Array.from({ length: N + 1 }, (_, j) => {
          const p = new Vector3();
          surface.getPoint(i / N, j / N, p);
          return p;
        }),
      ),
  };
  const checkGrid = batched(),
    reference = methods.threeNurbs();
  checkGrid.forEach((r, i) =>
    r.forEach((p, j) => {
      if (p.distanceTo(reference[i][j]) > 1e-8) throw Error("NURBS mismatch");
    }),
  );
  for (const [name, run] of Object.entries(methods)) {
    let check = 0;
    const samples = [];
    for (let i = 0; i < 35; i++) {
      const t = performance.now(),
        g = run(),
        dt = performance.now() - t;
      check += g[N / 2][N / 2].z;
      if (i >= 10) samples.push(dt);
    }
    if (!Number.isFinite(check)) throw Error(name);
    console.log(
      name,
      (N + 1) ** 2,
      "points",
      samples.sort((a, b) => a - b)[12].toFixed(3),
      "ms median",
    );
  }
}
