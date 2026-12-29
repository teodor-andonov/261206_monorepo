import { useRef, useState, useMemo, useLayoutEffect } from "react";
import * as T from "three";
import {
  box,
  pipe,
  splitSurface,
  experiments,
  type Study,
  type Patch,
} from "./experiments";
import { Button as B } from "./button";
import { fit, orbit, zoomAt, type View } from "./view";
import { example, names } from "./examples";
import { Spline, RotateCcw, Scan } from "lucide-react";
const labels = Array.from({ length: 12 }, (_, k) => {
  const a = Math.floor(k / 4);
  return (
    "XYZ"[a] +
    " · " +
    "XYZ"[(a + 1) % 3] +
    (k & 2 ? "+" : "−") +
    " " +
    "XYZ"[(a + 2) % 3] +
    (k & 1 ? "+" : "−")
  );
});
function geometry(patch: Patch) {
  const ps: number[] = [],
    idx: number[] = [],
    map = new Map<string, number>();
  function index(p: T.Vector3) {
    const key = p
      .toArray()
      .map((x) => Math.round(x * 1e7))
      .join();
    if (!map.has(key)) {
      map.set(key, ps.length / 3);
      ps.push(...p.toArray());
    }
    return map.get(key)!;
  }
  for (const face of patch.faces) {
    const ids = face.map(index);
    for (let j = 2; j < ids.length; j++) idx.push(ids[0], ids[j - 1], ids[j]);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(ps, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
function Stage({
  study,
  selected,
  pick,
  seams,
  wire,
  isBox,
  view,
  reset,
}: {
  study: Study;
  selected: number;
  pick: (i: number) => void;
  seams: boolean;
  wire: boolean;
  isBox: boolean;
  view: View;
  reset: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [error, fail] = useState(false);
  const runtime = useRef<{
    group: T.Group;
    draw: () => void;
    home: (view: View) => void;
  } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        canvas: el,
        antialias: true,
        alpha: true,
      });
    } catch {
      fail(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new T.Scene(),
      group = new T.Group(),
      camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
    scene.add(group, new T.HemisphereLight(0xf0f8ff, 0xb0becb, 1.65));
    for (const [x, y, z, l] of [
      [2, -2, 4, 2.1],
      [-2, 2, 1, 1.1],
    ]) {
      const light = new T.DirectionalLight(0xffffff, l);
      light.position.set(x, y, z);
      scene.add(light);
    }
    let cam = fit(example("Blank")),
      w = 0,
      h = 0;
    const draw = () => {
      if (!el.clientWidth || !el.clientHeight) return;
      if (w !== el.clientWidth || h !== el.clientHeight) {
        w = el.clientWidth;
        h = el.clientHeight;
        renderer.setSize(w, h, false);
      }
      const k = cam.zoom * Math.min(w, h),
        a = cam.yaw,
        b = cam.tilt;
      Object.assign(camera, {
        left: (-w / 2 - cam.x) / k,
        right: (w / 2 - cam.x) / k,
        top: (h / 2 + cam.y) / k,
        bottom: (-h / 2 + cam.y) / k,
      });
      camera.position
        .set(Math.sin(a) * Math.cos(b), -Math.cos(a) * Math.cos(b), Math.sin(b))
        .multiplyScalar(600);
      camera.up.set(
        -Math.sin(a) * Math.sin(b),
        Math.cos(a) * Math.sin(b),
        Math.cos(b),
      );
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    };
    function home(v: View) {
      cam = fit(example("Blank"), v);
      cam.zoom = isBox ? 0.004 : 0.00345;
      if (isBox && v === "3D") cam.yaw = 2.26;
      draw();
    }
    runtime.current = { group, draw, home };
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    const ray = new T.Raycaster();
    function hit(e: PointerEvent) {
      ray.setFromCamera(
        new T.Vector2((2 * e.offsetX) / w - 1, 1 - (2 * e.offsetY) / h),
        camera,
      );
      return (
        ray
          .intersectObjects(group.children, false)
          .find((x) => x.object instanceof T.Mesh)?.object.userData.id ?? -1
      );
    }
    let start:
      { x: number; y: number; button: number; cam: typeof cam } | undefined;
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      start = { x: e.clientX, y: e.clientY, button: e.button, cam };
    };
    el.onpointermove = (e) => {
      if (!start) {
        el.style.cursor = isBox && hit(e) >= 0 ? "pointer" : "grab";
        return;
      }
      const dx = e.clientX - start.x,
        dy = e.clientY - start.y;
      if (Math.hypot(dx, dy) < 3) return;
      const p = start.cam;
      cam = start.button
        ? { ...p, x: p.x + dx, y: p.y + dy }
        : orbit(p, dx, dy);
      draw();
    };
    el.onpointerup = (e) => {
      if (
        start &&
        isBox &&
        !start.button &&
        Math.hypot(e.clientX - start.x, e.clientY - start.y) < 4
      ) {
        const k = hit(e);
        if (k >= 0) pick(k);
      }
      start = undefined;
    };
    el.onpointercancel = () => {
      start = undefined;
    };
    el.onwheel = (e) => {
      e.preventDefault();
      cam = zoomAt(
        cam,
        e.offsetX - w / 2,
        e.offsetY - h / 2,
        Math.exp(-e.deltaY * 0.0015),
      );
      draw();
    };
    return () => {
      ro.disconnect();
      renderer.dispose();
      runtime.current = null;
    };
  }, [isBox]);
  useLayoutEffect(() => runtime.current?.home(view), [view, reset]);
  useLayoutEffect(() => {
    const rt = runtime.current;
    if (!rt) return;
    const cleanup: { dispose: () => void }[] = [];
    const lineMat = new T.LineBasicMaterial({
      color: 0x293b4b,
      transparent: true,
      opacity: 0.75,
    });
    cleanup.push(lineMat);
    for (const p of study.patches) {
      const geo = geometry(p),
        mat = new T.MeshStandardMaterial({
          side: T.DoubleSide,
          color:
            isBox && selected === p.id
              ? 0x377cf3
              : p.id === -3
                ? 0x445565
                : p.id === -2
                  ? 0x91b4bf
                  : study.deviation !== undefined && p.id === 1
                    ? 0x73abb6
                    : 0xa7bac9,
          roughness: 0.42,
          metalness: 0.14,
          wireframe: wire,
          polygonOffset: true,
          polygonOffsetFactor: 1,
          polygonOffsetUnits: 1,
        });
      const mesh = new T.Mesh(geo, mat);
      mesh.userData.id = p.id;
      rt.group.add(mesh);
      cleanup.push(geo, mat);
      if (seams)
        for (const points of p.lines) {
          const g = new T.BufferGeometry().setFromPoints(points);
          rt.group.add(new T.Line(g, lineMat));
          cleanup.push(g);
        }
    }
    rt.draw();
    return () => {
      rt.group.clear();
      cleanup.forEach((x) => x.dispose());
    };
  }, [study, selected, wire, seams]);
  return (
    <>
      <canvas ref={ref} onContextMenu={(e) => e.preventDefault()} />
      {error && (
        <section>
          This study requires WebGL 2. Enable hardware acceleration and reload.
        </section>
      )}
    </>
  );
}
export function Experiment({
  name,
  onChange,
}: {
  name: string;
  onChange: (a: string) => void;
}) {
  const idx = experiments.indexOf(name),
    isBox = idx < 2;
  const [view, setView] = useState<View>("3D"),
    [reset, frame] = useState(0),
    [seams, show] = useState(true),
    [wire, mesh] = useState(false);
  const [chosen, select] = useState(3);
  const [radii, setR] = useState(() =>
    Array.from({ length: 12 }, (_, i) =>
      idx === 1
        ? (({ 3: 8, 7: 23, 11: 42 } as Record<number, number>)[i] ?? 13)
        : 19,
    ),
  );
  const [angle, A] = useState(78),
    [radius, R] = useState(24),
    [wall, W] = useState(5),
    [flare, F] = useState(4);
  const [cut, C] = useState(42),
    [lift, L] = useState(0),
    [bulge, H] = useState(30),
    [rebuild, reconstruct] = useState(false);
  const study = useMemo(
    () =>
      isBox
        ? box(radii)
        : idx === 2
          ? pipe(angle, radius, wall, flare)
          : splitSurface(cut / 100, rebuild, lift, bulge),
    [radii, angle, radius, wall, flare, cut, rebuild, lift, bulge, idx],
  );
  function slider(
    label: string,
    value: number,
    min: number,
    max: number,
    set: (v: number) => void,
    unit = " mm",
  ) {
    return (
      <label key={label}>
        {label}
        <b style={{ float: "right" }}>
          {value}
          {unit}
        </b>
        <input
          aria-label={label}
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
    );
  }
  return (
    <main>
      <header>
        <strong>
          <Spline /> Curve Lab
        </strong>
        <select
          aria-label="Example"
          value={name}
          onChange={(e) => onChange(e.target.value)}
        >
          {["Network", ...names, ...experiments].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <B active={seams} onClick={() => show(!seams)}>
          Seams
        </B>
        <B active={wire} onClick={() => mesh(!wire)}>
          Mesh
        </B>
        <div className="end">
          <B title="Reset study" onClick={() => onChange(name)}>
            <RotateCcw /> Reset
          </B>
        </div>
      </header>
      <article>
        <Stage
          {...{ study, seams, wire, view, reset, isBox }}
          selected={chosen}
          pick={select}
        />
        <nav>
          <B title="Frame" onClick={() => frame(reset + 1)}>
            <Scan />
          </B>
          {(["Top", "Front", "Side", "3D"] as View[]).map((v) => (
            <B key={v} active={view === v} onClick={() => setView(v)}>
              {v}
            </B>
          ))}
        </nav>
        <footer>
          Drag to {view === "3D" ? "orbit" : "pan"} · Right-drag to pan · Scroll
          to zoom{isBox ? " · Click a rounded edge to select" : ""}
        </footer>
      </article>
      <aside>
        <section className="study">
          <h3>{name}</h3>
          <small>
            {
              [
                "Change one edge, then inspect the two corners it touches. The cube is 120 mm across.",
                "The highlighted trio meets at the positive XYZ corner. Compare unequal radii with a uniform round.",
                "Three hollow arms share curved seams. Inspect the two poles where all seams meet.",
                "Move the cut through the canopy. Compare retaining the source surface with rebuilding each half from its outer rail and the new seam.",
              ][idx]
            }
          </small>
        </section>
        {isBox ? (
          <>
            <section>
              <h3>
                Edge {chosen + 1} · {labels[chosen]}
              </h3>
              {slider("Radius", radii[chosen], 1, 54, (v) =>
                setR(radii.map((x, k) => (k === chosen ? v : x))),
              )}
              <B onClick={() => setR(radii.map(() => radii[chosen]))}>
                Apply to all 12
              </B>
            </section>
            <section>
              <h3>Edges · mm</h3>
              <div className="edges">
                {labels.map((label, i) => (
                  <B key={i} active={i === chosen} onClick={() => select(i)}>
                    {label} <b>{radii[i]}</b>
                  </B>
                ))}
              </div>
            </section>
            <section>
              <h3>Corner +X +Y +Z</h3>
              {[3, 7, 11].map((id, k) =>
                slider("XYZ"[k] + " edge", radii[id], 1, 54, (v) => {
                  select(id);
                  setR(radii.map((x, i) => (id === i ? v : x)));
                }),
              )}
              <small>
                Equal radii give a spherical corner. Unequal radii use a custom
                blend. Check the mesh for folds at extreme ratios.
              </small>
            </section>
          </>
        ) : idx === 2 ? (
          <section>
            <h3>Arm geometry</h3>
            {slider("Opening", angle, 52, 140, A, "°")}
            {slider("Outer radius", radius, 15, 34, R)}
            {slider("Wall at ends", wall, 2, 11, W)}
            {slider("Flare", flare, 0, 14, F)}
            <small>
              Bisector seams meet positionally. The junction can crease. Wall
              thickness is specified at the outlets.
            </small>
          </section>
        ) : (
          <section>
            <h3>Division</h3>
            <div className="group">
              <B active={!rebuild} onClick={() => reconstruct(false)}>
                Preserve
              </B>
              <B active={rebuild} onClick={() => reconstruct(true)}>
                Rebuild
              </B>
            </div>
            {slider("Cut", cut, 5, 95, C, "%")}
            {slider("Canopy rise", bulge, -35, 65, H)}
            {rebuild && slider("Seam lift", lift, -40, 40, L)}
            <small>Maximum sampled displacement</small>
            <strong>{study.deviation?.toFixed(3)} mm</strong>
            <small>
              Measured at matching parameter locations. Preserve evaluates two
              ranges of the original surface. Rebuild rules between boundaries.
            </small>
          </section>
        )}
      </aside>
    </main>
  );
}
