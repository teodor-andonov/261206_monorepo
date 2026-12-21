import { locate } from "./blocks.js";
import { localPoint } from "./composition-gestures.js";
import { mountVectorEditor } from "./vector-editor.js";
import { imageTypes } from "./resources.js";

const fitOptions = ["contain", "cover", "fill"];
const fitProperty = { key: "fit", label: "Image fit", options: fitOptions };
const svgNamespace = "http://www.w3.org/2000/svg";
const svgElements = new Set("svg g title desc path rect circle ellipse line polyline polygon text tspan defs linearGradient radialGradient stop".split(" "));
const svgAttributes = new Set(("viewBox width height x y x1 y1 x2 y2 cx cy r rx ry d points fill fill-opacity "
  + "fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity "
  + "transform preserveAspectRatio font-size font-family font-weight text-anchor dominant-baseline data-penbook-arrow offset stop-color stop-opacity").split(" "));

function pickFile(accept) {
  return new Promise(resolve => {
    const field = document.createElement("input");
    field.type = "file";
    field.accept = accept;
    field.addEventListener("change", () => resolve(field.files[0]), { once: true });
    field.addEventListener("cancel", () => resolve(), { once: true });
    field.click();
  });
}

async function readImage(file) {
  if (!imageTypes.has(file.type)) throw new Error("Choose a supported raster image.");
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const parts = [];
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    parts.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
  }
  return { mime: file.type, bytes: btoa(parts.join("")) };
}

function useImage(data, doc, resource, filename) {
  doc.resources ??= {};
  const match = Object.entries(doc.resources).find(([, item]) => item.mime === resource.mime && item.bytes === resource.bytes);
  const id = match?.[0] ?? crypto.randomUUID();
  if (!match) doc.resources[id] = resource;
  data.resource = id;
  if (!data.alt) data.alt = filename;
  delete data.crop;
}

function imageFrame(figure, crop) {
  const image = figure.querySelector("img");
  if (!image) return;
  image.style.objectPosition = (crop?.x ?? 50) + "% " + (crop?.y ?? 50) + "%";
  image.style.transformOrigin = image.style.objectPosition;
  image.style.transform = crop?.zoom > 1 ? "scale(" + crop.zoom + ")" : "";
}

export const imageModule = {
  label: "Image",
  resources: data => data.resource ? [data.resource] : [],
  create: () => ({ resource: null, alt: "", caption: "", fit: "contain" }),
  properties: [{ key: "alt", label: "Alternative text" }, { key: "caption", label: "Caption" }, fitProperty],
  validate(data) {
    if (data.resource !== null && (typeof data.resource !== "string" || !data.resource)
        || typeof data.alt !== "string" || typeof data.caption !== "string" || !fitOptions.includes(data.fit)) {
      throw new Error("Invalid image block.");
    }
    if (data.crop !== undefined && (!data.crop || ![data.crop.x, data.crop.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100)
      || !Number.isFinite(data.crop.zoom) || data.crop.zoom < 1 || data.crop.zoom > 4)) throw new Error("Invalid image crop.");
  },
  present(data, { resources, embedded }) {
    const figure = document.createElement("figure");
    figure.className = "media-block";
    const resource = data.resource && Object.hasOwn(resources, data.resource) && resources[data.resource];
    if (resource) {
      const frame = document.createElement("div");
      frame.className = "image-frame";
      const image = document.createElement("img");
      image.alt = data.alt;
      image.draggable = false;
      image.style.objectFit = data.fit;
      if (embedded) image.dataset.resource = data.resource;
      else image.src = "data:" + resource.mime + ";base64," + resource.bytes;
      frame.append(image);
      figure.append(frame);
      imageFrame(figure, data.crop);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "missing-image";
      placeholder.textContent = data.resource ? "Image unavailable" : "Choose or paste an image";
      figure.append(placeholder);
    }
    if (data.caption) {
      const caption = document.createElement("figcaption");
      caption.textContent = data.caption;
      figure.append(caption);
    }
    return figure;
  },
  mountEditor(host, initial, { resources, update, activate, rebuildTools }) {
    let data = initial;
    let figure;
    let cropping = false;
    let gesture;
    let renderKey;
    const bounds = value => Math.max(0, Math.min(100, value));
    function draw() {
      const resource = resources()[data.resource];
      const next = [JSON.stringify(data), resource?.mime, resource?.bytes];
      if (renderKey?.every((value, index) => value === next[index])) return;
      renderKey = next;
      gesture = undefined;
      figure = imageModule.present(data, { resources: resources() });
      figure.toggleAttribute("data-cropping", cropping);
      figure.onpointerdown = event => {
        if (!cropping || !data.resource || event.button !== 0 || event.altKey) return;
        activate();
        const frame = figure.querySelector(".image-frame");
        if (!frame) return;
        const value = data.crop ?? { x: 50, y: 50, zoom: 1 };
        gesture = { id: event.pointerId, frame, start: localPoint(frame, event.clientX, event.clientY), value };
        figure.setPointerCapture(event.pointerId);
        event.preventDefault();
        event.stopPropagation();
      };
      figure.onpointermove = event => {
        if (gesture?.id !== event.pointerId) return;
        const { frame, start, value } = gesture;
        const point = localPoint(frame, event.clientX, event.clientY);
        gesture.next = { x: bounds(value.x - (point.x - start.x) * 100 / Math.max(1, frame.offsetWidth)),
          y: bounds(value.y - (point.y - start.y) * 100 / Math.max(1, frame.offsetHeight)), zoom: Math.max(value.zoom, 1.2) };
        imageFrame(figure, gesture.next);
      };
      function finish(event, canceled) {
        if (gesture?.id !== event.pointerId) return;
        const next = gesture.next;
        gesture = undefined;
        if (canceled || !next) imageFrame(figure, data.crop);
        else update(nextData => { nextData.crop = next; });
      }
      figure.onpointerup = event => finish(event, false);
      figure.onpointercancel = figure.onlostpointercapture = event => finish(event, true);
      host.replaceChildren(figure);
    }
    draw();
    return {
      get controls() {
        if (!data.resource) return [];
        return [
          { label: "Crop image", selected: () => cropping, run() {
            cropping = !cropping;
            figure.toggleAttribute("data-cropping", cropping);
            rebuildTools();
          } },
          ...fitOptions.map(fit => ({ label: fit[0].toUpperCase() + fit.slice(1), group: "Fit",
            run: () => update(data => { data.fit = fit; }) })),
          { label: "Reset crop", group: "Fit", run: () => update(data => { delete data.crop; }) },
          ...(cropping ? [{ label: "Crop zoom", kind: "number", value: () => data.crop?.zoom ?? 1, run(value) {
            if (!value || +value < 1 || +value > 4) return;
            update(data => { data.crop = { x: 50, y: 50, ...data.crop, zoom: Number(value) }; });
          } }] : []),
          ...[["Caption", "caption"], ["Alternative text", "alt"]].map(([label, key]) => ({
            label, kind: "text", value: () => data[key], run: value => update(data => { data[key] = value; }),
          })),
        ];
      },
      sync(next) { data = next; draw(); },
      destroy() { gesture = undefined; },
    };
  },
  tools({ update, report }) {
    return [{
      label: "Choose image",
      async run() {
        try {
          const file = await pickFile([...imageTypes].join(","));
          if (!file) return;
          const resource = await readImage(file);
          update((data, doc) => useImage(data, doc, resource, file.name));
        } catch (error) { report(error.message, true); }
      },
    }];
  },
};

export function bindImageTransfer({ workspace, state, insert, replace, report }) {
  function owns(event) {
    if (!state().enabled || !workspace.contains(event.target) || event.target.closest("input, textarea, select")) return false;
    const field = event.target.closest("[contenteditable]");
    if (!field) return true;
    const data = event.clipboardData;
    return event.type === "paste" && field.classList.contains("ProseMirror")
      && !data.getData("text/plain") && !data.getData("text/html");
  }
  const containsFiles = transfer => transfer?.types.includes("Files");
  async function receive(event, transfer) {
    if (!owns(event)) return;
    const files = [...transfer.files].filter(file => imageTypes.has(file.type));
    if (!files.length) return;
    event.preventDefault();
    const before = state();
    const hit = event.target.closest("[data-block-id]");
    const target = locate(before.root, hit?.dataset.blockId ?? before.activeId)?.block;
    try {
      const resources = await Promise.all(files.map(readImage));
      if (state().owner !== before.owner || !state().enabled) return;
      for (const [index, resource] of resources.entries()) {
        const filename = files[index].name;
        if (!index && before.content && target?.type === "image") {
          replace(target.id, (data, doc) => useImage(data, doc, resource, filename));
        } else {
          const point = event.type === "drop" ? event : undefined;
          insert(point, (block, doc) => useImage(block.data, doc, resource, filename));
        }
      }
    } catch (error) { report(error.message, true); }
  }
  workspace.addEventListener("paste", event => receive(event, event.clipboardData), { capture: true });
  workspace.addEventListener("dragover", event => {
    if (owns(event) && containsFiles(event.dataTransfer)) event.preventDefault();
  });
  workspace.addEventListener("drop", event => receive(event, event.dataTransfer));
}

function safeSvg(source, onOmit = () => {}) {
  if (/<!DOCTYPE/i.test(source)) throw new Error("SVG document types are unsupported.");
  const root = new DOMParser().parseFromString(source, "image/svg+xml").documentElement;
  if (root.localName !== "svg" || root.namespaceURI !== svgNamespace) throw new Error("Expected valid SVG.");
  function copy(node) {
    const element = document.createElementNS(svgNamespace, node.localName);
    for (const attribute of node.attributes) {
      if (attribute.namespaceURI === "http://www.w3.org/2000/xmlns/") continue;
      if (attribute.namespaceURI || !svgAttributes.has(attribute.name) || /[\\]|url\s*\(/i.test(attribute.value)) {
        onOmit();
        continue;
      }
      element.setAttribute(attribute.name, attribute.value);
    }
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE || child.nodeType === Node.CDATA_SECTION_NODE) element.append(child.textContent);
      else if (child.namespaceURI === svgNamespace && svgElements.has(child.localName)) element.append(copy(child));
      else if (child.nodeType === Node.ELEMENT_NODE || child.nodeType === Node.PROCESSING_INSTRUCTION_NODE) onOmit();
    }
    return element;
  }
  return copy(root);
}

const defaultSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 120"></svg>';

export const svgModule = {
  label: "SVG",
  sourceLabel: "SVG",
  create: () => ({ svg: defaultSvg, fit: "contain" }),
  properties: [{ ...fitProperty, label: "SVG fit" }],
  validate(data) {
    if (typeof data.svg !== "string" || !fitOptions.includes(data.fit)) throw new Error("Invalid SVG block.");
    if (typeof document !== "undefined") safeSvg(data.svg);
  },
  readSource: data => data.svg,
  writeSource: (data, svg) => { data.svg = svg; },
  present(data, { onOmit } = {}) {
    const svg = safeSvg(data.svg, onOmit);
    svg.classList.add("svg-block");
    svg.setAttribute("preserveAspectRatio", { contain: "xMidYMid meet", cover: "xMidYMid slice", fill: "none" }[data.fit]);
    return svg;
  },
  mountEditor(host, data, context) {
    return mountVectorEditor(host, data, context, (svg, onOmit) => svgModule.present(svg, { onOmit }));
  },
  tools({ update, editSource, report }) {
    return [
      { label: "Edit SVG source", run: editSource },
      {
        label: "Import SVG",
        async run() {
          try {
            const file = await pickFile(".svg,image/svg+xml");
            if (!file) return;
            let omitted = false;
            const svg = new XMLSerializer().serializeToString(safeSvg(await file.text(), () => { omitted = true; }));
            if (update(data => { data.svg = svg; }) && omitted) report("Imported the safe SVG subset. Unsupported features were omitted.");
          } catch (error) { report(error.message, true); }
        },
      },
    ];
  },
};
