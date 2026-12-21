export function text(id, markdown, options = {}) {
  return { id, kind: "content", type: "markdown", data: { markdown }, ...options };
}

export function container(id, layout, children, options = {}) {
  return { id, kind: "container", layout, children, ...options };
}

export function doc(id, title, root, extras = {}) {
  return { format: "penbook", version: 1, id, title, preset: { view: "scroll" }, root, ...extras };
}

export function illustration() {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#dbe5db";
  ctx.fillRect(0, 0, 320, 192);
  ctx.fillStyle = "#e9c185";
  ctx.beginPath();
  ctx.arc(248, 49, 24, 0, Math.PI * 2);
  ctx.fill();
  for (const [color, scale, y] of [["#688b7e", 1, 102], ["#a2ae8a", 1.4, 132], ["#384e48", .7, 150]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, y + 18);
    ctx.lineTo(84 * scale, y - 46);
    ctx.lineTo(144 * scale, y - 13);
    ctx.lineTo(218 * scale, y - 23);
    ctx.lineTo(320, y + 9);
    ctx.lineTo(320, 192);
    ctx.lineTo(0, 192);
    ctx.fill();
  }
  return { "site-study": { mime: "image/png", bytes: canvas.toDataURL("image/png").split(",")[1] } };
}

export function image(id, caption, options = {}) {
  return { id, kind: "content", type: "image", data: { resource: "site-study", alt: "Layered hills at the study site",
    caption, fit: "contain" }, ...options };
}

export function svg(id, view, drawing, options = {}) {
  return { id, kind: "content", type: "svg", data: {
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + view + '">' + drawing + '</svg>', fit: "fill",
  }, ...options };
}

export function area(column, row, columns = 1, rows = 1) {
  return { placement: { grid: { column, row, columns, rows } } };
}

export function sheet() {
  const grid = container("site-grid", "grid", [
    text("sheet-title", "# Hillside field station\n\nSite study / Sheet A01", { ...area(1, 1, 3), label: "Sheet title" }),
    image("site-west", "West approach", { ...area(1, 2), label: "West approach" }),
    image("site-south", "South approach", { ...area(2, 2), label: "South approach" }),
    text("sheet-notes", "### Field notes\n\nFollow the ridge. Keep the south path open.", { ...area(3, 2), label: "Field notes" }),
    svg("sheet-overlay", "0 0 840 490",
      '<path d="M24 115 H816 M24 452 H816 M276 170 V420" fill="none" stroke="#466f62" stroke-width="2" stroke-dasharray="7 4"/><line x1="305" y1="195" x2="495" y2="230" stroke="#815c26" stroke-width="3"/><ellipse cx="500" cy="230" rx="8" ry="8" fill="#d9a861"/>',
      { ...area(1, 1, 3, 2), label: "Transparent annotation", z: 10 }),
  ], { width: 840, height: 490, padding: 28, columns: 3, rows: 2, gap: 14 });
  return doc("sheet-demo", "Hillside field station", grid, { resources: illustration() });
}

export function at(x, y, width, height) {
  return { placement: { free: { x, y, width, height } } };
}

export function board() {
  return doc("board-demo", "Field station moodboard", container("board", "freeform", [
    text("board-title", "# Field station\n\nMaterials and views", { ...at(-140, -50, 330, 130) }),
    image("board-landscape", "Evening approach", { ...at(150, 105, 390, 250), label: "Evening approach" }),
    image("board-detail", "The ridge at last light", {
      ...at(460, 245, 240, 165), label: "Approach detail",
      data: { resource: "site-study", alt: "Close view of the ridge", caption: "The ridge at last light",
        fit: "cover", crop: { x: 74, y: 37, zoom: 1.65 } },
    }),
    container("swatch-tray", "freeform", [svg("board-swatches", "0 0 240 82",
      '<rect width="60" height="82" fill="#688b7e"/><rect x="60" width="60" height="82" fill="#a2ae8a"/><rect x="120" width="60" height="82" fill="#e9c185"/><rect x="180" width="60" height="82" fill="#384e48"/>',
      { ...at(0, 0, 240, 82), label: "Swatches" })], { ...at(-90, 270, 240, 82), label: "Swatch tray", z: 2 }),
    text("board-brief", "### Material notes\n\n- Warm timber\n- Muted green metal\n- Leave the rock visible", { ...at(560, 0, 230, 195), label: "Material notes" }),
  ], { width: "unbounded", height: "unbounded", padding: 26, background: "#f7f5ed" }),
  { preset: { view: "canvas", mode: "composition" }, resources: illustration() });
}

export function mixed() {
  return doc("mixed-demo", "Field station design notes", container("mixed", "vertical-flow", [
    text("mixed-title", "# Field station design notes\n\nWorking composition"),
    container("mixed-row", "horizontal-flow", [
      text("mixed-notes", "### Constraints\n\nObserve first light. Keep the trail open.", { width: 210 }),
      container("mixed-grid", "grid", [
        image("mixed-photo", "Ridge line", area(1, 1)),
        text("mixed-caption", "#### Section A\n\nTrace the winter route.", area(2, 1)),
      ], { width: 410, height: 185, padding: 8, background: "#e7eee5", columns: 2, rows: 1, gap: 12 }),
    ], { gap: 15, label: "Site row" }),
    container("mixed-board", "freeform", [
      image("mixed-inner-image", "", at(20, 32, 220, 135)),
      text("mixed-inner-note", "The path continues beyond the frame.", at(296, 114, 255, 80)),
    ], { width: 620, height: 174, clip: true, background: "#eeece5", label: "Clipped board" }),
  ], { width: 730, height: "auto", padding: 34 }), { resources: illustration() });
}

export function notebook() {
  const cover = container("page-cover", "vertical-flow", [
    text("page-cover-content", "# Hillside field notes\n\n28 November 2026\n\n- Mark the approach from the south.\n- Check the view from the ridge."),
  ], { width: 660, height: 860, padding: 54, label: "Walk notes", background: "#fffefa" });
  const second = container("page-second", "vertical-flow", [
    text("page-second-content", "## Next visit\n\nBring the site plan and a tape measure."),
    image("page-route-image", "West ridge seen from the lower trail", { height: 210 }),
  ], { width: 660, height: 860, padding: 54, label: "Next visit", background: "#fffefa" });
  const template = container("page-template", "vertical-flow", [
    text("page-template-text", "## Field notes\n\nRecord an observation here."),
  ], { width: 660, height: 860, padding: 54, background: "#fffefa", clip: true });
  return doc("notebook-demo", "Hillside field notes", container("pages", "vertical-flow", [cover, second], { padding: 16 }),
    { resources: illustration(), preset: { view: "paged", mode: "content", pageTemplate: template } });
}

export function stress() {
  const children = Array.from({ length: 240 }, (_, index) => index % 12 === 0
    ? image("stress-image-" + index, "Reference " + (index + 1), { height: 76 })
    : text("stress-text-" + index, "### Observation " + (index + 1) + "\n\nCheck access, daylight and the view from the trail."));
  return doc("stress-demo", "Stress fixture (240 blocks)", container("stress-root", "vertical-flow", children, { width: 680 }),
    { preset: { view: "scroll", mode: "composition" }, resources: illustration() });
}

export function workshop() {
  const root = container("workshop-note", "vertical-flow", [
    text("workshop-heading", "# Workshop follow-up\n\nSend the draft agenda by Thursday. Leave *ten minutes* for questions."),
    image("workshop-image", "Field station study for the workshop", { height: 205 }),
    text("workshop-checklist", "## Before Friday\n\n- Confirm the room.\n- Print the handouts.\n- Review the site study."),
  ], { width: 680, height: "auto" });
  return doc("workshop-demo", "Workshop follow-up", root, { resources: illustration() });
}

export function researchNote() {
  return doc("research-demo", "Observations from the west ridge", container("research", "vertical-flow", [
    text("research-heading", "# Observations from the west ridge\n\n**Field log** · Site visit 03\n\nThe west approach follows the contour for the first 200 metres. Openings in the scrub frame the upper ridge as the trail turns north."),
    image("research-image", "Synthetic reference study · looking north from the trail bend", { height: 312 }),
    text("research-observations", [
      "## Compare the approaches",
      "| Route | Ground | Exposure |\n| --- | --- | --- |\n| West | Compacted gravel | Sheltered until the turn |\n| South | Loose shale | Open to afternoon sun |",
      "> Return after rain. The shallow gully may carry water across the trail.",
      "## Next visit\n\n- [x] Mark the trail bend on the plan.\n- [ ] Photograph the drainage crossing.\n- [ ] Measure the grade above the saddle.",
    ].join("\n\n")),
  ], { width: 760, padding: 48, gap: 24 }), { resources: illustration() });
}

export function thinkingBoard() {
  const panel = (id, title, body, x, y, color) => container(id, "vertical-flow", [
    text(id + "-copy", "### " + title + "\n\n" + body),
  ], { ...at(x, y, 240, 158), padding: 18, background: color, label: title });
  const arrow = (x1, y1, x2, y2) =>
    '<g data-penbook-arrow="" fill="none" stroke="#48645a" stroke-width="2.5"><line x1="' + x1 + '" y1="' + y1
      + '" x2="' + x2 + '" y2="' + y2 + '"/><polyline points="' + (x2 - 10) + ',' + (y2 - 6) + ' ' + x2 + ',' + y2
      + ' ' + (x2 - 10) + ',' + (y2 + 6) + '"/></g>';
  return doc("thinking-demo", "Three ways to approach the ridge", container("thinking", "freeform", [
    text("thinking-heading", "# Three ways to approach the ridge\n\nCompare arrival, shelter, and view.", at(32, 30, 760, 112)),
    panel("thinking-arrival", "01 · Arrival", "Stay below the skyline until the path reaches the saddle.", 32, 178, "#e7ecdf"),
    panel("thinking-shelter", "02 · Shelter", "Let the low stone wall take the wind before the path opens up.", 338, 178, "#f3e8d4"),
    panel("thinking-view", "03 · View", "Turn the final stretch toward the sunset and upper valley.", 646, 178, "#dfeae5"),
    svg("thinking-arrows", "0 0 890 350", arrow(283, 249, 327, 249) + arrow(591, 249, 635, 249)
      + '<text x="32" y="315" fill="#48645a" font-size="14">Walk the route in this order.</text>',
    { ...at(0, 22, 890, 350), label: "Sequence arrows", z: 1 }),
  ], { width: 920, height: 410, background: "#f8f6ee" }), { preset: { view: "canvas", mode: "composition" } });
}

export function assetHeavy() {
  // Deterministic high-resolution color and texture approximates local photo payload sizes.
  const resources = {};
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 1000;
  const context = canvas.getContext("2d");
  const frame = context.createImageData(canvas.width, canvas.height);
  let seed = 4319;
  const blocks = Array.from({ length: 4 }, (_, index) => {
    for (let pixel = 0; pixel < frame.data.length; pixel += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed >>> 25) - 64;
      const x = pixel / 4 % canvas.width;
      const y = Math.floor(pixel / 4 / canvas.width);
      const slope = Math.round(18 * Math.sin(x / (128 + index * 16))) + (y < 500 ? 40 : 0);
      frame.data[pixel] = 124 + noise + slope;
      frame.data[pixel + 1] = 104 + noise + slope;
      frame.data[pixel + 2] = 80 + noise + slope;
      frame.data[pixel + 3] = 255;
    }
    context.putImageData(frame, 0, 0);
    const id = "asset-" + index;
    resources[id] = { mime: "image/jpeg", bytes: canvas.toDataURL("image/jpeg", .91).split(",")[1] };
    return image("image-" + index, "Reference " + (index + 1), {
      ...area(index % 2 + 1, Math.floor(index / 2) + 1),
      data: { resource: id, alt: "Synthetic survey texture", caption: "Reference " + (index + 1), fit: "cover" },
    });
  });
  return doc("asset-heavy", "Asset-heavy sheet", container("image-grid", "grid", blocks,
    { width: 840, height: 580, columns: 2, rows: 2, gap: 12 }), { resources });
}
