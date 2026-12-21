async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const paper = page.locator("#workspace .paper");
  const workspace = page.locator("#workspace");
  const block = index => paper.locator(":scope > .content-block").nth(index);
  const times = [];
  let started;

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await page.evaluate(() => {
    localStorage.removeItem("penbook.theme");
    window.confirm = () => true;
    window.showSaveFilePicker = undefined;
    window.showOpenFilePicker = undefined;
    HTMLInputElement.prototype.click = function () {
      document.getElementById("penbook-test-input")?.remove();
      this.id = "penbook-test-input";
      this.hidden = true;
      document.body.append(this);
    };
  });
  await page.screenshot({ path: "output/playwright/p02-note-light-1440.png" });

  async function create(preset, title) {
    await button("New").click();
    await page.locator("#new-title").fill(title);
    await page.locator("#new-preset").selectOption(preset);
    started = Date.now();
    await button("Create document").click();
    await page.waitForFunction(title => document.getElementById("document-title").textContent === title, title);
  }

  async function save(format, task) {
    await button("Save as…").click();
    const pending = page.waitForEvent("download");
    await button(format).click();
    const download = await pending;
    const stream = await download.createReadStream();
    const parts = [];
    for await (const chunk of stream) parts.push(chunk);
    if (task) times.push({ task, seconds: (Date.now() - started) / 1000 });
    return Buffer.concat(parts);
  }

  async function reopen(data, format, title) {
    await button("Open").click();
    await page.locator("#penbook-test-input").setInputFiles({
      name: "walkthrough." + format, mimeType: format === "html" ? "text/html" : "application/json", buffer: data,
    });
    await page.waitForFunction(() => !document.getElementById("open").disabled);
    check(await page.locator("#document-title").textContent() === title, "Reopened " + title);
  }

  async function pasteImage(target, hue = 142) {
    await target.evaluate(async (node, hue) => {
      const canvas = document.createElement("canvas");
      canvas.width = 640; canvas.height = 360;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "hsl(" + hue + " 35% 46%)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#ddba7b";
      ctx.fillRect(124, 80, 230, 220);
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      const clipboardData = new DataTransfer();
      clipboardData.items.add(new File([blob], "field-study.png", { type: "image/png" }));
      node.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
    }, hue);
  }

  async function add(type) {
    await page.getByLabel("Block to add").selectOption(type);
    await button("Add block").click();
  }

  async function drag(x, y, toX, toY, options = {}) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(toX, toY, { steps: 8 });
    if (options.cancel) await workspace.evaluate(node => node.dispatchEvent(new PointerEvent("pointercancel", { pointerId: 1 })));
    await page.mouse.up();
  }

  async function chooseFormat(label) {
    await page.getByLabel("Format", { exact: true }).selectOption({ label });
  }

  await create("Text note", "Research notebook");
  await page.waitForFunction(() => document.activeElement.classList.contains("ProseMirror"));
  await page.keyboard.type("# Ridge survey");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Record the west approach on the return visit.");
  check(await paper.locator("h1").textContent() === "Ridge survey", "Blank note accepts immediate typing and heading shortcut");
  const session = await page.context().newCDPSession(page);
  await session.send("Input.imeSetComposition", { text: "調査", selectionStart: 2, selectionEnd: 2 });
  await session.send("Input.insertText", { text: "調査" });
  check((await paper.locator(".ProseMirror").textContent()).includes("調査"), "Native Chromium composition commits Japanese text");
  await session.detach();
  await chooseFormat("Checklist");
  await chooseFormat("Toggle checked");
  await chooseFormat("Insert table");
  await pasteImage(paper.locator(".ProseMirror"));
  await paper.locator("img").evaluate(image => image.decode());
  await page.getByLabel("Caption", { exact: true }).fill("West approach reference");
  await page.getByLabel("Caption", { exact: true }).press("Tab");
  await page.getByLabel("Fit", { exact: true }).selectOption({ label: "Cover" });
  await button("Crop image").click();
  const image = await paper.locator(".image-frame").boundingBox();
  await drag(image.x + image.width / 2, image.y + Math.min(40, image.height / 2), image.x + image.width / 2 + 40, image.y + Math.min(40, image.height / 2));
  const research = await save("HTML", "research note");
  check(research.toString().includes("West approach reference") && research.toString().includes("scale(1.2)"), "HTML saves caption and nondestructive crop");
  await reopen(research, "html", "Research notebook");
  await paper.locator("img").evaluate(image => image.decode());
  check(await paper.locator("table").count() === 1, "Table reopens in the live editor");
  await button("Composition").click();
  const noteId = await block(0).getAttribute("data-block-id");
  const noteStart = await block(0).boundingBox();
  await block(1).scrollIntoViewIfNeeded();
  const pictureStart = await block(1).boundingBox();
  await drag(pictureStart.x + 40, Math.min(pictureStart.y + 25, 865), pictureStart.x + 40,
    Math.max(110, noteStart.y + 45));
  check(await block(1).getAttribute("data-block-id") === noteId, "Flow drag reorders using the visible insertion marker");
  await button("Undo").click();

  await create("Freeform board", "Ridge moodboard");
  await pasteImage(workspace);
  await paper.locator("img").first().evaluate(image => image.decode());
  await pasteImage(workspace, 55);
  await paper.locator("img").nth(1).evaluate(image => image.decode());
  await page.getByLabel("Block to add").selectOption("markdown");
  await button("Place on canvas").click();
  const area = await workspace.boundingBox();
  await page.mouse.click(area.x + 360, area.y + 70);
  await button("Zoom in").click();
  const photo = block(1);
  let photoBox = await photo.boundingBox();
  const before = await photo.evaluate(node => node.style.left);
  await drag(photoBox.x + photoBox.width / 2, photoBox.y + photoBox.height / 2, photoBox.x + photoBox.width / 2 + 74, photoBox.y + photoBox.height / 2 + 36);
  check(await photo.evaluate(node => node.style.left) !== before, "Freeform move commits at non-unit zoom");
  const rotatedBefore = await photo.evaluate(node => node.style.transform);
  const handle = await photo.locator('[data-handle="rotate"]').boundingBox();
  await drag(handle.x + 5, handle.y + 5, handle.x + 70, handle.y + 23);
  check(await photo.evaluate(node => node.style.transform) !== rotatedBefore, "Rotation handle commits a freeform angle");
  const side = await photo.locator('[data-handle="e"]').boundingBox();
  const previousWidth = await photo.evaluate(node => node.style.width);
  await drag(side.x + side.width / 2, side.y + side.height / 2, side.x + side.width / 2 + 55, side.y + side.height / 2 + 26);
  check(await photo.evaluate(node => node.style.width) !== previousWidth, "Resize operates on the rotated block's local axes");
  await button("Undo").click();
  check(await photo.evaluate(node => node.style.width) === previousWidth, "Resizing is one undo step");
  await button("Redo").click();
  photoBox = await photo.boundingBox();
  const beforeCancel = await photo.evaluate(node => node.style.left);
  await drag(photoBox.x + photoBox.width / 2, photoBox.y + photoBox.height / 2, photoBox.x + photoBox.width / 2 + 35,
    photoBox.y + photoBox.height / 2 + 20, { cancel: true });
  check(await photo.evaluate(node => node.style.left) === beforeCancel, "Pointer cancellation restores freeform placement");
  await block(2).click({ modifiers: ["Shift"] });
  await page.getByLabel("Align, distribute or group").selectOption({ label: "Align top" });
  await page.getByLabel("Align, distribute or group").selectOption({ label: "Group blocks" });
  const group = paper.locator(":scope > .freeform");
  const groupGrip = await group.locator(':scope > [data-handle="move"]').boundingBox();
  const relative = await group.locator(":scope > .content-block").evaluateAll(nodes => nodes.map(node => node.style.left));
  await drag(groupGrip.x + 5, groupGrip.y + 5, groupGrip.x + 65, groupGrip.y + 28);
  check(JSON.stringify(relative) === JSON.stringify(await group.locator(":scope > .content-block").evaluateAll(nodes =>
    nodes.map(node => node.style.left))), "Moving a group keeps its nested spacing");
  const mood = await save("JSON", "moodboard");
  check(Object.keys(JSON.parse(mood.toString()).resources).length === 2, "Board keeps both original image resources");
  await reopen(mood, "json", "Ridge moodboard");

  await create("Freeform board", "Route thinking board");
  await add("markdown");
  await add("svg");
  await button("Content").click();
  await button("Arrow").click();
  let drawing = await paper.locator(".svg-block").boundingBox();
  await drag(drawing.x + drawing.width * .25, drawing.y + drawing.height * .3,
    drawing.x + drawing.width * .70, drawing.y + drawing.height * .65);
  check(await paper.locator("[data-penbook-arrow]").count() === 1, "Vector tool commits native arrow geometry");
  await button("Rectangle").click();
  await drag(drawing.x + drawing.width * .2, drawing.y + drawing.height * .2,
    drawing.x + drawing.width * .4, drawing.y + drawing.height * .45);
  await button("Undo").click();
  check(await paper.locator("svg [data-penbook-arrow]").count() === 1
    && await paper.locator("svg rect:not([class])").count() === 0, "Shared undo removes the last vector gesture");
  await button("Redo").click();
  const thinking = await save("JSON", "visual thinking board");
  check(thinking.toString().includes("data-penbook-arrow"), "Vector geometry is stored in the native SVG payload");
  await reopen(thinking, "json", "Route thinking board");

  await create("Grid sheet", "Approach plan");
  await add("markdown");
  await add("svg");
  const vector = block(1);
  const gridGrip = await vector.locator("[data-resize]").boundingBox();
  await drag(gridGrip.x + 5, gridGrip.y + 5, gridGrip.x + 94, gridGrip.y + 70);
  check(await vector.evaluate(node => node.style.gridColumn.includes("span 2")), "Grid span handle changes the authored span");
  await button("Content").click();
  await button("Ellipse").click();
  drawing = await vector.locator(".svg-block").boundingBox();
  await drag(drawing.x + drawing.width * .38, drawing.y + drawing.height * .32,
    drawing.x + drawing.width * .56, drawing.y + drawing.height * .56);
  const sheet = await save("HTML", "architectural sheet");
  check(sheet.toString().includes("<ellipse") && sheet.toString().includes("span 2"), "Sheet exports the annotation and its grid span");
  await reopen(sheet, "html", "Approach plan");

  await create("Paged notebook", "Field portfolio");
  await page.waitForFunction(() => document.activeElement.classList.contains("ProseMirror"));
  await page.keyboard.type("Walk the ridge before the light changes.");
  await button("Presets").click();
  await button("Use current page as template").click();
  await button("Done").click();
  await button("Add page").click();
  const notebook = await save("JSON", "paged portfolio");
  const pages = JSON.parse(notebook.toString()).root.children;
  check(pages.length === 2 && pages[0].id !== pages[1].id && pages[0].children[0].id !== pages[1].children[0].id,
    "A page captured from composition instantiates independent identities");
  await reopen(notebook, "json", "Field portfolio");
  await button("Add page").click();
  check((await page.locator("#page-number").textContent()).endsWith("/ 3"), "The saved page template can be reused after reopening");

  await page.setViewportSize({ width: 1180, height: 760 });
  await button("Dark theme").click();
  await page.screenshot({ path: "output/playwright/p02-portfolio-dark-1180.png" });
  return { browser: page.context().browser().version(), walkthroughs: times };
}
