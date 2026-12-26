import { useState, useRef, useLayoutEffect, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Vector3 as V } from "three";
import {
  Spline,
  PenLine,
  Undo2,
  Redo2,
  Box,
  Grid2x2,
  Scan,
  Layers,
  Plus,
  Trash2,
  Copy,
  Split,
  RotateCcw,
  MousePointer2,
} from "lucide-react";
import { Button as B } from "./button";
import {
  grid,
  copy,
  limit,
  resizeThrough,
  type Model,
  type Tag,
} from "./kernel.ts";
import { names, example, rounded } from "./examples";
import { render, fit, frame, handles, orbit, zoomAt, pick } from "./view";
import "@fontsource-variable/geist";
import "./style.css";
const tags: Tag[] = ["Sharp", "Smooth", "Arc"];
function App() {
  const [name, setName] = useState("Pavilion"),
    [objects, models] = useState(() => [example(name)]),
    [active, activate] = useState(0),
    m = objects[active],
    [cam, camera] = useState(() => fit(m));
  const [control, mode] = useState(false),
    [overlay, compare] = useState(false),
    [cage, show] = useState(false),
    [gizmo, toggleGizmo] = useState(true),
    [ribs, toggleRibs] = useState(true),
    [wire, mesh] = useState(true),
    [draw, pen] = useState(false);
  const [i, section] = useState(1),
    [j, point] = useState(9),
    [size, bounds] = useState<string[]>([]);
  const cv = useRef<HTMLCanvasElement>(null),
    history = useRef<Model[][]>([]),
    future = useRef<Model[][]>([]);
  const r = m.rows[i],
    p = r.p[j],
    n = r.p.length,
    branch = m.paths.length > 1;
  const scenes = useRef(new Map<string, Model[]>());
  const drag = useRef<((x: number, y: number) => void) | null>(null);
  function set(v: Model) {
    models(objects.map((a, k) => (k === active ? v : a)));
  }
  function choose(k: number, a = 0, b = 0) {
    activate(k);
    section(a);
    point(b);
    pen(false);
  }
  const whole = { ...m, rows: objects.flatMap((x) => x.rows) };
  function frameAll() {
    camera({ ...fit(whole, cam.view), yaw: cam.yaw, tilt: cam.tilt });
  }
  const pinch = useRef<{ x: number; y: number; d: number } | null>(null);
  function save() {
    history.current = [...history.current.slice(-59), objects];
    future.current = [];
  }
  function edit(fn: (v: Model) => void) {
    save();
    const v = copy(m);
    delete v.radius;
    fn(v);
    set(v);
  }
  function restore(redo = false) {
    const [from, to] = redo ? [future, history] : [history, future],
      v = from.current.pop();
    if (v) {
      to.current.push(objects);
      models(v);
      activate(Math.min(active, v.length - 1));
      section(0);
      point(0);
      pen(false);
    }
  }
  function reset(a: string) {
    if (a !== name) scenes.current.set(name, objects);
    const list = (a !== name && scenes.current.get(a)) || [example(a)],
      v = list[0];
    setName(a);
    models(list);
    activate(0);
    section((v.pavilion || a === "Canopy") && v.rows.length >= 2 ? 1 : 0);
    point(
      v.pavilion
        ? Math.min(9, v.rows[0].p.length - 1)
        : a === "Canopy" && v.rows[0].p.length > 2
          ? 2
          : 0,
    );
    camera(
      fit(
        { ...v, rows: list.flatMap((t) => t.rows) },
        v.rows.length === 1 ? "Top" : "3D",
      ),
    );
    pen(!v.rows[0].p.length);
    show(!v.pavilion);
    history.current = [];
    future.current = [];
  }
  useLayoutEffect(() => {
    const paint = () =>
      bounds(
        render(
          cv.current!,
          m,
          cam,
          control,
          overlay,
          cage,
          wire,
          i,
          j,
          gizmo && !draw,
          ribs,
          objects.filter((_, k) => k !== active),
        ),
      );
    const ro = new ResizeObserver(paint);
    ro.observe(cv.current!);
    paint();
    return () => ro.disconnect();
  }, [
    m,
    cam,
    control,
    overlay,
    cage,
    wire,
    i,
    j,
    gizmo,
    draw,
    ribs,
    objects,
    active,
  ]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches("input,select")) return;
      if (e.key === "Enter" && draw) pen(false);
      if (e.key === "Escape") pen(false);
      if (e.key.toLowerCase() === "f") frameAll();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        restore(e.shiftKey);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function addRow(split: boolean) {
    const at = split ? Math.min(i, m.rows.length - 2) : m.rows.length - 1;
    edit((v) => {
      v.fill = undefined;
      const a = v.rows[at],
        b = v.rows[at + 1];
      v.rows.splice(at + 1, 0, {
        ...a,
        ...(a.radii ? { radii: [...a.radii] } : {}),
        tags: [...a.tags],
        p: a.p.map((q, k) =>
          split ? q.clone().lerp(b.p[k], 0.5) : q.clone().add(new V(0, 0, 60)),
        ),
      });
      v.paths = [v.rows.map((_, k) => k)];
      camera(fit(v, cam.view));
    });
    section(at + 1);
    pen(false);
  }
  function newCurve() {
    if (draw) {
      pen(false);
      return;
    }
    if (n) {
      save();
      models([...objects, example("Blank")]);
      activate(objects.length);
      section(0);
      point(0);
    }
    show(true);
    pen(true);
    if (cam.view === "3D") camera(fit(whole, "Top"));
  }
  useEffect(() => {
    const el = cv.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      const s =
        e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      camera((c) =>
        zoomAt(
          c,
          e.offsetX - el.clientWidth / 2,
          e.offsetY - el.clientHeight / 2,
          Math.exp(-e.deltaY * s * 0.0016),
        ),
      );
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  const max = p ? limit(r.p, r.tags, m.closed, j) : 0;
  const before = r.p[(j + n - 1) % n],
    after = r.p[(j + 1) % n];
  const standalone =
    max > 0 &&
    [j - 1, j + 1].every(
      (k) =>
        (!m.closed && (k === 0 || k === n - 1)) ||
        r.tags[(k + n) % n] === "Sharp",
    );
  const circum = standalone
    ? (before.distanceTo(p) * p.distanceTo(after) * before.distanceTo(after)) /
      (2 * before.clone().sub(p).cross(after.clone().sub(p)).length())
    : 0;
  function setRadius(v: number | null, all = false) {
    edit((doc) => {
      const a = doc.rows[i];
      a.radii ??= a.tags.map(() => null);
      a.tags.forEach((tag, k) => {
        if (tag === "Arc" && (all || k === j)) a.radii![k] = v;
      });
    });
  }
  function radiusChange(v: number) {
    if (!Number.isFinite(v) || v < 0.1 || v > 37.99) return;
    save();
    set(rounded(v));
    section(0);
    point(1);
    mode(false);
  }
  const tip = draw
    ? "Click to add points · Click the first point to close · Esc to finish"
    : cam.view === "3D"
      ? "Drag to orbit · Right-drag to pan · Drag X / Y / Z to move · Scroll to zoom"
      : "Locked " + cam.view + " · Drag to pan · Scroll to zoom · F to frame";
  return (
    <main>
      <header>
        <strong>
          <Spline size={21} /> Curve Lab
        </strong>
        <select
          aria-label="Example"
          value={name}
          onChange={(e) => reset(e.target.value)}
        >
          {names.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <div className="group">
          <B active={!control} onClick={() => mode(false)}>
            Interpolate
          </B>
          <B active={control} onClick={() => mode(true)}>
            Control
          </B>
        </div>
        <B active={overlay} onClick={() => compare(!overlay)}>
          <Layers />
          Compare
        </B>
        <div className="end">
          <B
            title="Undo"
            disabled={!history.current.length}
            onClick={() => restore()}
          >
            <Undo2 />
          </B>
          <B
            title="Redo"
            disabled={!future.current.length}
            onClick={() => restore(true)}
          >
            <Redo2 />
          </B>
          <B title="Reset example" onClick={() => reset(name)}>
            <RotateCcw />
          </B>
        </div>
      </header>
      <article>
        <canvas
          ref={cv}
          style={{ cursor: draw ? "crosshair" : "grab" }}
          onContextMenu={(e) => e.preventDefault()}
          onTouchMove={(e) => {
            if (e.touches.length !== 2) return;
            drag.current = null;
            const [a, b] = Array.from(e.touches),
              box = e.currentTarget.getBoundingClientRect();
            const x = (a.clientX + b.clientX) / 2 - box.left - box.width / 2,
              y = (a.clientY + b.clientY) / 2 - box.top - box.height / 2,
              d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
            const old = pinch.current;
            if (old && old.d > 0)
              camera((c) => {
                const next = zoomAt(c, old.x, old.y, d / old.d);
                return {
                  ...next,
                  x: next.x + x - old.x,
                  y: next.y + y - old.y,
                };
              });
            pinch.current = { x, y, d };
          }}
          onTouchEnd={() => (pinch.current = null)}
          onPointerDown={(e) => {
            if (e.pointerType === "touch" && !e.isPrimary) {
              drag.current = null;
              return;
            }
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            const { project, delta } = frame(
              cam,
              el.clientWidth,
              el.clientHeight,
            );
            const { offsetX: x, offsetY: y } = e.nativeEvent;
            drag.current = null;
            const nodes =
              !cage && m.pavilion && ribs
                ? grid(m, m.paths[0], control, 8)
                : undefined;
            const hit =
              cage || nodes
                ? m.rows
                    .flatMap((row, a) =>
                      row.p.map((q, b) => {
                        const s = project(nodes ? nodes[b * 8][a * 8] : q);
                        return {
                          a,
                          b,
                          depth: s.z,
                          d: Math.hypot(x - s.x, y - s.y),
                        };
                      }),
                    )
                    .sort((a, b) =>
                      a.d < 5 && b.d < 5 ? b.depth - a.depth : a.d - b.d,
                    )[0]
                : undefined;
            if (draw && e.button === 0) {
              if (n > 2 && hit && hit.d < 10 && hit.b === 0) {
                edit((v) => (v.closed = true));
                pen(false);
                return;
              }
              const q = cam.center
                .clone()
                .add(
                  delta(
                    x - el.clientWidth / 2 - cam.x,
                    y - el.clientHeight / 2 - cam.y,
                    false,
                  ),
                );
              if (cam.view === "Front") q.y = 0;
              else if (cam.view === "Side") q.x = 0;
              else q.z = 0;
              edit((v) => {
                v.rows[i].p.push(q);
                v.rows[i].tags.push("Smooth");
              });
              point(n);
              return;
            }
            const axis =
              gizmo && p && e.button === 0
                ? handles(cam, el.clientWidth, el.clientHeight, p).find(
                    ({ o, dir }) => {
                      const dx = x - o.x,
                        dy = y - o.y,
                        t = dx * dir.x + dy * dir.y;
                      return (
                        t > 13 &&
                        t < 76 &&
                        Math.abs(dx * dir.y - dy * dir.x) < (t > 51 ? 12 : 5)
                      );
                    },
                  )
                : undefined;
            if (!axis && !(hit && hit.d < 10) && e.button === 0) {
              const picked = pick(objects, control, project, x, y);
              if (picked) {
                choose(picked.obj, picked.row, picked.station);
                return;
              }
            }
            if (axis || (hit && hit.d < 12 && e.button === 0)) {
              const { a, b } = axis ? { a: i, b: j } : hit!;
              section(a);
              point(b);
              let moved = false;
              drag.current = (dx, dy) => {
                if (!moved) {
                  save();
                  moved = true;
                }
                const v = copy(m);
                delete v.radius;
                v.rows[a].p[b].add(
                  axis
                    ? axis.move(dx, dy)
                    : delta(dx, dy, e.shiftKey && cam.view === "3D"),
                );
                set(v);
              };
            } else
              drag.current =
                e.button !== 0
                  ? (dx, dy) => camera({ ...cam, x: cam.x + dx, y: cam.y + dy })
                  : (dx, dy) => camera(orbit(cam, dx, dy));
            const fn = drag.current;
            drag.current = (u, v) => fn?.(u - x, v - y);
          }}
          onPointerMove={(e) =>
            drag.current?.(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
          }
          onLostPointerCapture={() => (drag.current = null)}
          onPointerUp={() => (drag.current = null)}
        />
        <nav>
          <B title="Select" active={!draw} onClick={() => pen(false)}>
            <MousePointer2 />
          </B>
          <B active={draw} onClick={newCurve}>
            <PenLine />
            {draw ? "Finish" : "New curve"}
          </B>
          <B
            aria-label="Zoom in"
            title="Zoom in"
            onClick={() => camera((c) => zoomAt(c, 0, 0, 1.3))}
          >
            +
          </B>
          <B
            aria-label="Zoom out"
            title="Zoom out"
            onClick={() => camera((c) => zoomAt(c, 0, 0, 1 / 1.3))}
          >
            −
          </B>
          <B title="Frame (F)" onClick={() => frameAll()}>
            <Scan />
          </B>
          {(["Top", "Front", "Side", "3D"] as const).map((view) => (
            <B
              key={view}
              active={cam.view === view}
              onClick={() => {
                pen(false);
                camera(fit(whole, view));
              }}
            >
              {view}
            </B>
          ))}
        </nav>
        <div className="legend">
          <span /> {control ? "Control" : "Interpolate"}{" "}
          {overlay && (
            <>
              <span className="alt" />
              {control ? "Interpolate" : "Control"}
            </>
          )}
        </div>
        <footer>{tip}</footer>
      </article>
      <aside>
        <section>
          <div className="line">
            <select
              aria-label="Selected curve"
              value={active}
              onChange={(e) => choose(+e.target.value)}
            >
              {objects.map((obj, k) => (
                <option key={k} value={k}>
                  {k === 0 && name !== "Blank" ? name : "Curve " + (k + 1)}
                </option>
              ))}
            </select>
            <B
              title="Delete selected object"
              disabled={objects.length === 1}
              onClick={() => {
                save();
                models(objects.filter((_, k) => k !== active));
                choose(0);
              }}
            >
              <Trash2 />
            </B>
          </div>
          {branch && (
            <small>
              Three sheets meet on Section 1. Each ends there independently. The
              seam is positional only.
            </small>
          )}
          <B active={gizmo} onClick={() => toggleGizmo(!gizmo)}>
            Gumball · XYZ
          </B>
          {m.pavilion && (
            <>
              <B active={ribs} onClick={() => toggleRibs(!ribs)}>
                Crossing ribs
              </B>
              <small>
                {n} ribs × {m.rows.length} sections. Pick a crossing to edit.
                Orange follows the selected station. Edit Across profiles to
                change the joint.
              </small>
            </>
          )}
          {active === 0 && name === "Filleted rectangle" && (
            <>
              <label>
                Corner radius · {m.radius ?? "Custom"} {m.radius ? "mm" : ""}
                <input
                  aria-label="Corner radius"
                  type="range"
                  min="1"
                  max="37"
                  step=".5"
                  value={m.radius ?? 16}
                  onChange={(e) => radiusChange(+e.target.value)}
                />
              </label>
              <input
                key={m.radius ?? "custom"}
                aria-label="Exact radius in millimetres"
                type="number"
                min=".1"
                max="37.99"
                step=".01"
                placeholder="Radius in mm"
                defaultValue={m.radius}
                onBlur={(e) => {
                  if (e.target.valueAsNumber !== m.radius)
                    radiusChange(e.target.valueAsNumber);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
              <small>
                {m.radius
                  ? "170 × 76 mm · Interpolate gives the specified radius. Point edits release the constraint."
                  : "Changing the radius rebuilds the rectangle and replaces custom edits."}
              </small>
            </>
          )}
          <div className="line">
            <B active={cage} onClick={() => show(!cage)}>
              <Box />
              Cage
            </B>
            <B active={wire} onClick={() => mesh(!wire)}>
              <Grid2x2 />
              Isolines
            </B>
          </div>
          <div className="line">
            <label>Profile</label>
            <select
              aria-label="Profile"
              value={i}
              onChange={(e) => section(+e.target.value)}
            >
              {m.rows.map((_, k) => (
                <option key={k} value={k}>
                  Section {k + 1}
                </option>
              ))}
            </select>
          </div>
          <div className="line">
            <label>Path</label>
            <B
              disabled={n < 3}
              onClick={() => {
                edit((v) => {
                  v.closed = !v.closed;
                  v.fill = undefined;
                });
                pen(false);
              }}
            >
              {m.closed ? "Closed" : "Open"} ↔
            </B>
          </div>
        </section>
        <section>
          <h3>Along profile</h3>
          {n > 0 ? (
            <>
              <div className="line">
                <select
                  aria-label="Point"
                  value={j}
                  onChange={(e) => point(+e.target.value)}
                >
                  {r.p.map((_, k) => (
                    <option key={k} value={k}>
                      Point {k + 1}
                    </option>
                  ))}
                </select>
                <B
                  disabled={n < 2 || (!m.closed && j === n - 1)}
                  title="Insert after this point in every profile"
                  onClick={() => {
                    edit((v) =>
                      v.rows.forEach((a) => {
                        a.p.splice(
                          j + 1,
                          0,
                          a.p[j].clone().lerp(a.p[(j + 1) % n], 0.5),
                        );
                        a.tags.splice(j + 1, 0, "Smooth");
                        a.radii?.splice(j + 1, 0, null);
                      }),
                    );
                    point(j + 1);
                  }}
                >
                  <Plus />
                </B>
                <B
                  title="Delete station from every profile"
                  disabled={n <= (m.closed ? 3 : 2)}
                  onClick={() => {
                    edit((v) =>
                      v.rows.forEach((a) => {
                        if (v.fill) v.fill.start %= n - 1;
                        a.p.splice(j, 1);
                        a.tags.splice(j, 1);
                        a.radii?.splice(j, 1);
                      }),
                    );
                    point(Math.max(0, j - 1));
                  }}
                >
                  <Trash2 />
                </B>
              </div>
              <div className="coords">
                {(["x", "y", "z"] as const).map((k) => (
                  <label key={k}>
                    {k.toUpperCase()}
                    <input
                      type="number"
                      key={i + "-" + j + "-" + p[k]}
                      defaultValue={+p[k].toFixed(3)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        const value = e.target.valueAsNumber;
                        if (
                          Number.isFinite(value) &&
                          value !== +p[k].toFixed(3)
                        )
                          edit((v) => (v.rows[i].p[j][k] = value));
                      }}
                    />
                  </label>
                ))}
              </div>
              <div className="group">
                {tags.map((t) => (
                  <B
                    key={t}
                    active={r.tags[j] === t}
                    onClick={() => edit((v) => (v.rows[i].tags[j] = t))}
                  >
                    {t}
                  </B>
                ))}
              </div>
              <B
                disabled={n < 2}
                onClick={() => edit((v) => v.rows[i].tags.fill(r.tags[j]))}
              >
                Apply to whole profile
              </B>
              {r.tags[j] === "Arc" &&
                max > 0 &&
                (control ? (
                  <>
                    <label>
                      Corner radius · mm
                      <input
                        aria-label="Corner radius override"
                        type="number"
                        min=".001"
                        step="any"
                        placeholder={"Auto · " + max.toFixed(2)}
                        key={active + "-" + i + "-" + j + "-" + r.radii?.[j]}
                        defaultValue={r.radii?.[j] ?? ""}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const x = e.target.valueAsNumber;
                          if (!e.target.value) setRadius(null);
                          else if (x > 0) setRadius(x);
                          else e.target.value = "";
                        }}
                      />
                    </label>
                    <small>
                      {(r.radii?.[j] ?? 0) > max
                        ? "Limited to "
                        : "Local maximum "}
                      {max.toFixed(3)} mm · rounded neighbours share each edge.
                    </small>
                    <div className="line">
                      <B onClick={() => setRadius(null)}>Auto</B>
                      <B onClick={() => setRadius(r.radii?.[j] ?? null, true)}>
                        All arcs
                      </B>
                    </div>
                  </>
                ) : standalone ? (
                  <label>
                    Through radius · mm
                    <input
                      type="number"
                      aria-label="Through radius"
                      key={circum}
                      step="any"
                      min={before.distanceTo(after) / 2}
                      defaultValue={+circum.toFixed(4)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        if (e.target.valueAsNumber === +circum.toFixed(4))
                          return;
                        const q = resizeThrough(
                          before,
                          p,
                          after,
                          e.target.valueAsNumber,
                        );
                        if (q) edit((v) => (v.rows[i].p[j] = q));
                        else e.target.value = String(circum);
                      }}
                    />
                    Moves the middle point. Minimum{" "}
                    {(before.distanceTo(after) / 2).toFixed(2)} mm.
                  </label>
                ) : (
                  <small>
                    Adjacent Arc or Smooth points share tangents. For a fixed
                    corner radius use Control, or isolate this Arc between two
                    Sharp points.
                  </small>
                ))}
              {!m.closed && (j === 0 || j === n - 1) && (
                <small>Open endpoints stay fixed.</small>
              )}
            </>
          ) : (
            <small>Choose New curve and place points in the active view.</small>
          )}
        </section>
        {m.closed && m.rows.length === 1 && (
          <section>
            <h3>Boundary surface</h3>
            <B
              active={!!m.fill}
              onClick={() =>
                edit(
                  (v) =>
                    (v.fill = v.fill
                      ? undefined
                      : { start: j, divide: false, z: 0, tag: "Sharp" }),
                )
              }
            >
              {m.fill ? "Remove fill" : "Fill loop"}
            </B>
            {m.fill && (
              <>
                <B
                  onClick={() =>
                    edit((v) => {
                      v.fill!.start = j;
                      v.fill!.divide = !v.fill!.divide;
                    })
                  }
                >
                  {m.fill.divide
                    ? "Merge halves"
                    : "Divide from selected station"}
                </B>
                {m.fill.divide && (
                  <>
                    <label>
                      Divider lift · {m.fill.z} mm
                      <input
                        type="range"
                        min="-80"
                        max="80"
                        value={m.fill.z}
                        onChange={(e) =>
                          edit((v) => (v.fill!.z = +e.target.value))
                        }
                      />
                    </label>
                    <div className="group">
                      {tags.map((t) => (
                        <B
                          key={t}
                          active={m.fill?.tag === t}
                          onClick={() => edit((v) => (v.fill!.tag = t))}
                        >
                          {t}
                        </B>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </section>
        )}
        {!m.fill && (
          <section>
            <h3>Across profiles</h3>
            {m.paths.some((path) => path.slice(1, -1).includes(i)) ? (
              <div className="group">
                {tags.map((t) => (
                  <B
                    key={t}
                    active={r.across === t}
                    onClick={() => edit((v) => (v.rows[i].across = t))}
                  >
                    {t}
                  </B>
                ))}
              </div>
            ) : (
              <small>
                {branch
                  ? "No through pair at a three-way junction."
                  : "Divide a span to edit a shared section."}
              </small>
            )}
            {control &&
              r.across === "Arc" &&
              m.paths.some((path) => path.slice(1, -1).includes(i)) && (
                <label>
                  Across radius · mm
                  <input
                    type="number"
                    key={i + "-" + r.acrossRadius}
                    min="0"
                    placeholder="Auto"
                    defaultValue={r.acrossRadius}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    onBlur={(e) => {
                      const value = e.target.valueAsNumber;
                      edit(
                        (v) =>
                          (v.rows[i].acrossRadius =
                            value > 0 ? value : undefined),
                      );
                    }}
                  />
                  Limited by each cross-section.
                </label>
              )}
            {!branch && (
              <>
                <div className="line">
                  <B disabled={n < 2} onClick={() => addRow(false)}>
                    <Copy />
                    Extend
                  </B>
                  <B disabled={m.rows.length < 2} onClick={() => addRow(true)}>
                    <Split />
                    Divide
                  </B>
                </div>
                {m.rows.length > 1 && (
                  <B
                    onClick={() => {
                      edit((v) => {
                        v.rows.splice(i, 1);
                        v.paths = [v.rows.map((_, k) => k)];
                      });
                      section(0);
                    }}
                  >
                    <Trash2 />
                    Remove section
                  </B>
                )}
              </>
            )}
          </section>
        )}
        <section>
          <h3>Preview bounds · mm</h3>
          <output>{size.join(" × ")}</output>
          <small>
            {control
              ? "Smooth and Arc round inside the cage."
              : "All profiles pass through their points."}
          </small>
        </section>
      </aside>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
