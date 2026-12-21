async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const block = id => page.locator('[data-block-id="' + id + '"]');
  await page.reload();
  await page.evaluate(() => {
    window.confirm = () => true;
    window.showOpenFilePicker = undefined;
    window.showSaveFilePicker = undefined;
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type !== "file") return click.call(this);
      document.getElementById("penbook-test-input")?.remove();
      this.id = "penbook-test-input";
      document.body.append(this);
      this.hidden = true;
    };
  });
  async function open(file) {
    await button("Open").click();
    await page.locator("#penbook-test-input").setInputFiles(file);
    await page.waitForFunction(() => !document.getElementById("open").disabled);
  }
  async function save(name) {
    await button("Save as…").click();
    const pending = page.waitForEvent("download");
    await button("JSON").click();
    const download = await pending;
    await download.saveAs(name);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    return JSON.parse(Buffer.concat(chunks).toString());
  }

  await open("public/demos/moodboard.html");
  check(await page.locator("#spatial-view").inputValue() === "canvas", "A board opens in canvas composition mode");
  await button("Reset camera").click();
  await page.evaluate(() => { window.keptBlock = document.querySelector('[data-block-id="board-brief"]'); });
  await button("Evening approach").click();
  const image = block("board-landscape");
  const box = await image.boundingBox();
  await page.mouse.move(box.x + 25, box.y + 25);
  await page.mouse.down();
  await page.keyboard.down("Shift");
  await page.mouse.move(box.x + 66, box.y + 48, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  check(await page.getByLabel("X", { exact: true }).inputValue() === "191", "Drag commits document coordinates");
  const resize = await image.locator("[data-resize]").boundingBox();
  await page.mouse.move(resize.x + 5, resize.y + 5);
  await page.mouse.down();
  await page.mouse.move(resize.x + 35, resize.y + 15, { steps: 4 });
  await page.mouse.up();
  check(await page.getByLabel("Placed width").inputValue() === "420", "Resize changes placed width");
  check(await page.evaluate(() => window.keptBlock === document.querySelector('[data-block-id="board-brief"]')),
    "Unchanged block remains mounted through a gesture");
  await button("Undo").click();
  await button("Undo").click();
  check(await page.getByLabel("X", { exact: true }).inputValue() === "150", "Geometry undo is ordered");
  await button("freeform").click();
  for (const layout of ["grid", "horizontal-flow", "freeform"]) {
    await page.getByLabel("Layout", { exact: true }).selectOption(layout);
  }
  const board = await save("output/playwright/workspace-board.json");
  check(board.root.children[0].placement.free.x === -140, "Conversion restores negative authored coordinates");
  await button("Zoom in").click();
  await page.locator("#spatial-view").selectOption("scroll");
  const scroll = await save("output/playwright/workspace-scroll.json");
  check(JSON.stringify(board) === JSON.stringify(scroll), "View and zoom do not change the document");
  await button("Evening approach").click();
  await button("Approach detail").click({ modifiers: ["Shift"] });
  await page.keyboard.press("Control+k");
  await page.getByRole("searchbox", { name: "Search commands" }).fill("duplicate");
  await page.getByRole("dialog", { name: "Commands" }).getByRole("button", { name: "Duplicate" }).click();
  const duplicated = await save("output/playwright/workspace-copy.json");
  const images = duplicated.root.children.filter(item => item.type === "image");
  check(images.length === 4 && new Set(images.map(item => item.id)).size === 4
    && new Set(images.map(item => item.data.resource)).size === 1, "Sibling duplication preserves a single shared resource");

  await open("public/demos/moodboard.html");
  const originalLeft = await image.evaluate(node => node.style.left);
  const originalImage = await image.locator("img").getAttribute("src");
  await button("Content").click();
  await block("board-title").locator("h1").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" edited");
  await button("Composition").click();
  await button("Evening approach").click();
  const coordinate = page.getByLabel("X", { exact: true });
  await coordinate.fill("172");
  await coordinate.press("Tab");
  await button("Content").click();
  await image.locator("img").click({ position: { x: 80, y: 65 } });
  await button("Choose image").click();
  await page.locator("#penbook-test-input").setInputFiles("public/icons/penbook-192.png");
  await image.locator("img").evaluate(node => node.decode());
  await page.waitForFunction(src => document.querySelector('[data-block-id="board-landscape"] img').src !== src, originalImage);
  await button("Undo").click();
  check(await image.locator("img").getAttribute("src") === originalImage
    && await image.evaluate(node => node.style.left) !== originalLeft, "First undo restores image bytes while geometry remains changed");
  await button("Undo").click();
  check(await image.evaluate(node => node.style.left) === originalLeft
    && (await block("board-title").locator("h1").textContent()).endsWith(" edited"), "Second undo restores geometry while text remains changed");
  await button("Undo").click();
  check(await block("board-title").locator("h1").textContent() === "Field station", "Third undo restores text");
  await button("Redo").click();
  await button("Redo").click();
  await button("Redo").click();
  check(await image.locator("img").getAttribute("src") !== originalImage
    && await image.evaluate(node => node.style.left) !== originalLeft, "Redo replays geometry and the asset change");

  await open("public/demos/mixed-composition.html");
  await button("Composition").click();
  await button("Image").first().click();
  await page.getByLabel("Destination container").selectOption("mixed-board");
  await button("Move into container").click();
  check(await block("mixed-board").locator('[data-block-id="mixed-photo"]').count() === 1, "Reparent through hierarchy controls");
  await button("Undo").click();
  check(await block("mixed-grid").locator('[data-block-id="mixed-photo"]').count() === 1, "Reparent undo restores original tree");

  await open("public/demos/paged-notebook.html");
  check(await page.locator("#page-number").textContent() === "1 / 2", "Notebook opens in its saved paged view");
  await button("Next page").click();
  check(await page.getByRole("heading", { name: "Next visit" }).isVisible(), "Next page displays its text");
  await button("Add page").click();
  check(await page.locator("#page-number").textContent() === "3 / 3", "Page is created from the saved template");
  const notebook = await save("output/playwright/workspace-notebook.json");
  await open("output/playwright/workspace-notebook.json");
  await button("Add page").click();
  const repeat = await save("output/playwright/workspace-notebook-more.json");
  check(repeat.root.children[3].id !== notebook.root.children[2].id
    && repeat.root.children[3].children[0].data.markdown === notebook.root.children[2].children[0].data.markdown,
    "Independent page templates still work after reopening");

  await button("Presets").click();
  await page.getByLabel("Load into active preset").selectOption("Freeform board");
  await page.getByLabel("App preset name").fill("Test board controls");
  await button("Save to app").click();
  await button("Done").click();
  const unchanged = await save("output/playwright/workspace-presets.json");
  check(JSON.stringify(unchanged) === JSON.stringify(repeat), "Active and app presets do not rewrite the open document");
  await button("Presets").click();
  await button("Save to document").click();
  await button("Done").click();
  const savedPreset = await save("output/playwright/workspace-preset-saved.json");
  check(savedPreset.preset.view === "canvas" && JSON.stringify(savedPreset.root) === JSON.stringify(repeat.root),
    "Save to document persists just the configuration");
  await button("Source").click();
  await page.getByLabel("Source to edit").selectOption("");
  const field = page.getByLabel("Document source (resources omitted)");
  const json = JSON.parse(await field.inputValue());
  json.title = "Edited notebook title";
  await field.fill(JSON.stringify(json));
  await button("Apply").click();
  check(await page.locator("#document-title").textContent() === json.title, "Document JSON edit is validated and applied");
  await button("Undo").click();
  check(await page.locator("#document-title").textContent() === "Hillside field notes", "Document source shares undo history");
  return { browser: page.context().browser().version(), result: "Passed board gestures, conversions, zoom, multi-select, duplication, cross-mode undo/redo, reparent, pages, presets and document source." };
}
