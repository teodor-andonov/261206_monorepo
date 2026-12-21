const ns = "http://www.w3.org/2000/svg";
const toolNames = { select: "Select shapes", rect: "Rectangle", ellipse: "Ellipse", line: "Line", arrow: "Arrow", text: "Vector text" };
const dimensions = {
  rect: ["x", "y", "width", "height"], ellipse: ["cx", "cy", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"], text: ["x", "y", "font-size"],
};

function set(node, attributes) {
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key,
    typeof value === "number" ? Math.round(value * 100) / 100 : value);
}

function create(name, attributes = {}) {
  const node = document.createElementNS(ns, name);
  set(node, attributes);
  return node;
}

function arrow(shape) {
  return shape?.localName === "g" && shape.hasAttribute("data-penbook-arrow")
    && shape.children.length === 2 && shape.firstElementChild.localName === "line"
    && shape.lastElementChild.localName === "polyline";
}

function editable(shape) {
  if (!shape || shape.hasAttribute("transform")) return false;
  if (arrow(shape)) return editable(shape.firstElementChild) && !shape.lastElementChild.hasAttribute("transform");
  return !shape.childElementCount && dimensions[shape.localName]?.every(key => Number.isFinite(+shape.getAttribute(key)));
}

function head(shape) {
  const line = shape.firstElementChild;
  const x = +line.getAttribute("x2");
  const y = +line.getAttribute("y2");
  const angle = Math.atan2(y - +line.getAttribute("y1"), x - +line.getAttribute("x1"));
  const size = Math.max(4, (+shape.getAttribute("stroke-width") || 1) * 3.5);
  const points = [-.52, .52].map(offset =>
    [x - Math.cos(angle + offset) * size, y - Math.sin(angle + offset) * size].map(v => Math.round(v * 100) / 100).join(","));
  shape.lastElementChild.setAttribute("points", [points[0], x + "," + y, points[1]].join(" "));
}

function place(shape, start, end) {
  const x = Math.min(start.x, end.x);
  const y = Math.min(start.y, end.y);
  const width = Math.abs(start.x - end.x);
  const height = Math.abs(start.y - end.y);
  switch (shape.localName) {
    case "rect": set(shape, { x, y, width, height }); break;
    case "ellipse": set(shape, { cx: x + width / 2, cy: y + height / 2, rx: width / 2, ry: height / 2 }); break;
    case "text": set(shape, { x: start.x, y: start.y }); break;
    default:
      set(arrow(shape) ? shape.firstElementChild : shape, { x1: start.x, y1: start.y, x2: end.x, y2: end.y });
      if (arrow(shape)) head(shape);
  }
}

function transform(shape, original, dx, dy, box, resizing) {
  if (arrow(shape)) {
    transform(shape.firstElementChild, original.firstElementChild, dx, dy, box, resizing);
    head(shape);
    return;
  }
  const sx = resizing ? Math.max(2, box.width + dx) / Math.max(2, box.width) : 1;
  const sy = resizing ? Math.max(2, box.height + dy) / Math.max(2, box.height) : 1;
  const x = key => resizing ? box.x + (+original.getAttribute(key) - box.x) * sx : +original.getAttribute(key) + dx;
  const y = key => resizing ? box.y + (+original.getAttribute(key) - box.y) * sy : +original.getAttribute(key) + dy;
  const size = (key, scale) => +original.getAttribute(key) * scale;
  switch (shape.localName) {
    case "rect": set(shape, { x: x("x"), y: y("y"), width: size("width", sx), height: size("height", sy) }); break;
    case "ellipse": set(shape, { cx: x("cx"), cy: y("cy"), rx: size("rx", sx), ry: size("ry", sy) }); break;
    case "line": set(shape, { x1: x("x1"), x2: x("x2"), y1: y("y1"), y2: y("y2") }); break;
    case "text": {
      const font = +original.getAttribute("font-size") || 16;
      set(shape, { x: x("x"), y: y("y"), "font-size": Math.max(3, font * Math.max(sx, sy)) });
      break;
    }
  }
}

export function mountVectorEditor(host, initial, { update, activate, rebuildTools, report }, present) {
  let data = initial;
  let tool = "select";
  let index = -1;
  let gesture;
  let locked = false;
  let svg, scene, outline, grip, signature;
  const selected = () => scene.children[index];

  function indicate() {
    const shape = selected();
    outline.toggleAttribute("hidden", !shape);
    grip.toggleAttribute("hidden", !editable(shape));
    if (!shape) return;
    const { x, y, width, height } = shape.getBBox();
    set(outline, { x: x - 1, y: y - 1, width: width + 2, height: height + 2 });
    set(grip, { x: x + width - 2, y: y + height - 2 });
  }

  function draw() {
    const next = JSON.stringify(data);
    if (signature === next) return;
    signature = next;
    gesture = undefined;
    locked = false;
    svg = present(data, () => { locked = true; });
    if (!svg.hasAttribute("viewBox")) {
      const width = parseFloat(svg.getAttribute("width")) || 200;
      const height = parseFloat(svg.getAttribute("height")) || 120;
      svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    }
    scene = create("g");
    scene.append(...svg.childNodes);
    outline = create("rect", { class: "vector-selection", "vector-effect": "non-scaling-stroke" });
    grip = create("rect", { class: "vector-grip", width: 5, height: 5, "vector-effect": "non-scaling-stroke" });
    svg.append(scene, outline, grip);
    svg.dataset.vectorTool = tool;
    svg.setAttribute("aria-label", "Vector editor");
    svg.setAttribute("tabindex", "0");
    svg.onpointerdown = begin;
    svg.onpointermove = move;
    svg.onpointerup = event => finish(event, false);
    svg.onpointercancel = svg.onlostpointercapture = event => finish(event, true);
    svg.onkeydown = keydown;
    host.replaceChildren(svg);
    if (locked) {
      const notice = document.createElement("div");
      notice.className = "source-fallback";
      notice.textContent = "This SVG contains features outside the visual editor. Use SVG Source.";
      host.prepend(notice);
    }
    indicate();
  }

  function persist() {
    const source = svg.cloneNode(false);
    for (const name of ["class", "data-vector-tool", "aria-label", "tabindex", "preserveAspectRatio"]) source.removeAttribute(name);
    source.append(...[...scene.childNodes].map(node => node.cloneNode(true)));
    const next = new XMLSerializer().serializeToString(source);
    update(payload => { payload.svg = next; });
  }

  function point(event) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
  }

  function begin(event) {
    if (locked || gesture || event.button !== 0 || event.altKey) return;
    const start = point(event);
    event.preventDefault();
    event.stopPropagation();
    svg.focus({ preventScroll: true });
    activate();
    if (tool === "select") {
      const resize = event.target === grip;
      let shape = resize ? selected() : event.target;
      while (shape && shape !== scene && shape.parentElement !== scene) shape = shape.parentElement;
      index = [...scene.children].indexOf(shape);
      indicate();
      rebuildTools();
      if (index < 0) return;
      if (!editable(shape)) {
        report("This shape is locked in the visual editor. Use SVG Source to edit it.");
        return;
      }
      gesture = { id: event.pointerId, start, shape, old: shape.cloneNode(true), box: shape.getBBox(), resize };
    } else {
      const shape = create(tool === "arrow" ? "g" : tool,
        { fill: tool === "text" ? "#343434" : "none", stroke: tool === "text" ? "none" : "#343434", "stroke-width": 1.5 });
      if (tool === "arrow") {
        shape.setAttribute("data-penbook-arrow", "");
        shape.append(create("line"), create("polyline"));
      }
      if (tool === "text") {
        const text = prompt("Vector text");
        if (!text?.trim()) return;
        shape.textContent = text;
        shape.setAttribute("font-size", "13");
      }
      place(shape, start, start);
      scene.append(shape);
      index = scene.children.length - 1;
      if (tool === "text") { persist(); rebuildTools(); return; }
      gesture = { id: event.pointerId, start, shape };
      indicate();
    }
    svg.setPointerCapture(event.pointerId);
  }

  function move(event) {
    if (gesture?.id !== event.pointerId) return;
    const { start, shape, old, box, resize } = gesture;
    const end = point(event);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (!gesture.moved && Math.hypot(dx, dy) < .7) return;
    gesture.moved = true;
    if (old) transform(shape, old, dx, dy, box, resize);
    else place(shape, start, end);
    indicate();
  }

  function finish(event, canceled) {
    if (gesture?.id !== event.pointerId) return;
    const { shape, old, moved } = gesture;
    gesture = undefined;
    if (canceled || !moved) {
      if (old) shape.replaceWith(old);
      else { shape.remove(); index = -1; }
      indicate();
    } else persist();
    rebuildTools();
  }

  function changeSelected(change) {
    const shape = selected();
    if (!editable(shape)) return;
    change(shape);
    persist();
    rebuildTools();
  }

  function remove() { changeSelected(shape => { shape.remove(); index = -1; }); }

  function keydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || gesture) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      remove();
      return;
    }
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const speed = event.shiftKey ? 10 : 1;
    changeSelected(shape => transform(shape, shape.cloneNode(true), delta[0] * speed, delta[1] * speed, shape.getBBox(), false));
    svg.focus({ preventScroll: true });
  }

  draw();
  return {
    get controls() {
      if (locked) return [];
      const shape = selected();
      const active = editable(shape) && !gesture;
      return [
        ...Object.entries(toolNames).map(([value, label]) => ({
          label, selected: () => tool === value, run() {
            tool = value;
            svg.dataset.vectorTool = tool;
            svg.focus({ preventScroll: true });
            rebuildTools();
          },
        })),
        ...(active ? shapeControls(shape) : []),
      ];
    },
    sync(next) {
      const restore = document.activeElement === svg;
      data = next;
      draw();
      if (restore && document.activeElement !== svg) svg.focus({ preventScroll: true });
    },
    destroy() { gesture = undefined; },
  };

  function shapeControls(shape) {
    return [
      ...[["Fill", "fill", "#ffffff"], ["Stroke", "stroke", "#343434"]].map(([label, key, fallback]) => ({
        label, kind: "color", value() {
          const color = shape.getAttribute(key);
          return /^#[\da-f]{6}$/i.test(color) ? color : fallback;
        },
        run: value => changeSelected(node => set(node, { [key]: value })),
      })),
      { label: "Stroke width", kind: "number", value: () => shape.getAttribute("stroke-width") ?? "1", run(value) {
        if (value === "" || !Number.isFinite(+value) || +value < 0 || +value > 40) return;
        changeSelected(node => { set(node, { "stroke-width": value }); if (arrow(node)) head(node); });
      } },
      { label: "No fill", group: "Shape", run: () => changeSelected(node => set(node, { fill: "none" })) },
      { label: "No stroke", group: "Shape", run: () => changeSelected(node => set(node, { stroke: "none" })) },
      { label: "Bring shape to front", group: "Shape", run: () => changeSelected(node => {
        scene.append(node); index = scene.children.length - 1;
      }) },
      { label: "Send shape to back", group: "Shape", run: () => changeSelected(node => { scene.prepend(node); index = 0; }) },
      { label: "Delete shape", group: "Shape", run: remove },
      ...(shape.localName === "text" ? [{ label: "Edit vector text", group: "Shape", run() {
        const text = prompt("Vector text", shape.textContent);
        if (text?.trim()) changeSelected(node => { node.textContent = text; });
      } }] : []),
    ];
  }
}
