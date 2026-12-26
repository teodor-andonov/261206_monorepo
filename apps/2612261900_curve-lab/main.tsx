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
import { grid, copy, type Model, type Tag } from "./kernel.ts";
import { names, example, rounded } from "./examples";
import { render, fit, frame, handles, orbit } from "./view";
import "@fontsource-variable/geist";
import "./style.css";
const tags: Tag[] = ["Sharp", "Smooth", "Arc"];
function App() {
  const [name, setName] = useState("Pavilion"),
    [m, set] = useState(() => example(name)),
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
    history = useRef<Model[]>([]),
    future = useRef<Model[]>([]);
  const r = m.rows[i],
    p = r.p[j],
    n = r.p.length,
    branch = m.paths.length > 1;
  const scenes = useRef(new Map<string, Model>());
  const drag = useRef<((x: number, y: number) => void) | null>(null);
  function save() {
    history.current = [...history.current.slice(-59), m];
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
      to.current.push(m);
      set(v);
      section(0);
      point(0);
      pen(false);
    }
  }
  function reset(a: string) {
    if (a !== name) scenes.current.set(name, m);
    const v = (a !== name && scenes.current.get(a)) || example(a);
    setName(a);
    set(v);
    section((v.pavilion || a === "Canopy") && v.rows.length >= 2 ? 1 : 0);
    point(v.pavilion ? Math.min(9,v.rows[0].p.length-1) : a === "Canopy" && v.rows[0].p.length > 2 ? 2 : 0);
    camera(fit(v, v.rows.length === 1 ? "Top" : "3D"));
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
        ),
      );
    const ro = new ResizeObserver(paint);
    ro.observe(cv.current!);
    paint();
    return () => ro.disconnect();
  }, [m, cam, control, overlay, cage, wire, i, j, gizmo, draw, ribs]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.target as HTMLElement).matches("input,select")) return;
      if (e.key === "Escape") pen(false);
      if (e.key.toLowerCase() === "f")
        camera({ ...fit(m, cam.view), yaw: cam.yaw, tilt: cam.tilt });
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
  function togglePen() {
    if (!draw) {
      camera(fit(m, "Top"));
      show(true);
    }
    pen(!draw);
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
          onWheel={(e) =>
            camera({
              ...cam,
              zoom: Math.max(
                0.0001,
                Math.min(10, cam.zoom * Math.exp(-e.deltaY * 0.001)),
              ),
            })
          }
          onPointerDown={(e) => {
            const el = e.currentTarget;
            el.setPointerCapture(e.pointerId);
            const { project, delta } = frame(
              cam,
              el.clientWidth,
              el.clientHeight,
            );
            const { offsetX: x, offsetY: y } = e.nativeEvent;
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
              q.z = 0;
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
          <B
            disabled={name === "Blank" && (m.rows.length > 1 || m.closed)}
            active={draw}
            onClick={() => {
              if (m.rows.length > 1 || m.closed) {
                reset("Blank");
              } else togglePen();
            }}
          >
            <PenLine />
            {draw
              ? "Finish"
              : m.rows.length > 1 || m.closed
                ? "Sketch"
                : "Draw"}
          </B>
          <B
            title="Frame (F)"
            onClick={() =>
              camera({ ...fit(m, cam.view), yaw: cam.yaw, tilt: cam.tilt })
            }
          >
            <Scan />
          </B>
          {(["Top", "Front", "Side", "3D"] as const).map((view) => (
            <B
              key={view}
              active={cam.view === view}
              onClick={() => {
                pen(false);
                camera(fit(m, view));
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
          <h3>Construction</h3>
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
          {name === "Filleted rectangle" && (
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
              {!m.closed && (j === 0 || j === n - 1) && (
                <small>Open endpoints stay fixed.</small>
              )}
            </>
          ) : (
            <small>Choose Draw and place points in Top view.</small>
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
                  ? "Section 1 controls the main strip."
                  : "Divide a span to edit a shared section."}
              </small>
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
