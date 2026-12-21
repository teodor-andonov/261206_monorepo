async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const block = id => page.locator('[data-block-id="' + id + '"]');
  await page.reload();
  await page.evaluate(async () => {
    window.confirm = () => true;
    window.showSaveFilePicker = undefined;
    window.showOpenFilePicker = undefined;
    HTMLInputElement.prototype.click = function () {
      document.getElementById("penbook-test-input")?.remove();
      this.id = "penbook-test-input";
      this.hidden = true;
      document.body.append(this);
    };
    const engine = performance.getEntriesByType("resource").find(entry => new URL(entry.name).pathname === "/src/document.js");
    const { contentModules } = await import(engine?.name ?? "/src/document.js");
    const { smokeModule } = await import("/tests/smoke-module.js");
    contentModules.set("smoke", smokeModule);
  });

  async function openFile(file) {
    await button("Open").click();
    await page.locator("#penbook-test-input").setInputFiles(file);
    await page.waitForFunction(() => !document.getElementById("open").disabled);
  }

  async function saveCopy(format, filename) {
    await button("Save as…").click();
    const pending = page.waitForEvent("download");
    await button(format).click();
    const download = await pending;
    await download.saveAs(filename);
    const stream = await download.createReadStream();
    const parts = [];
    for await (const part of stream) parts.push(part);
    return Buffer.concat(parts);
  }

  const sheet = "public/demos/architectural-sheet.html";
  await openFile(sheet);
  const image = block("site-west").locator("img");
  await image.evaluate(img => img.decode());
  check(await image.getAttribute("src") === await block("site-south").locator("img").getAttribute("src"),
    "Both image blocks resolve the same resource");
  await button("Composition").click();
  await button("Transparent annotation").click();
  await button("Send backward").click();
  check(Number(await block("sheet-overlay").evaluate(node => node.style.zIndex))
    < Number(await block("sheet-notes").evaluate(node => node.style.zIndex)), "Stacking changes without reordering the tree");
  await button("West approach").click();
  check(await block("site-west").getAttribute("data-selected") === "true", "Select a covered image in the hierarchy");
  await button("Undo").click();

  const target = "output/playwright/architectural-review";
  const html = await saveCopy("HTML", target + ".html");
  const json = await saveCopy("JSON", target + ".json");
  const state = JSON.parse(json);
  const bytes = state.resources["site-study"].bytes;
  check(html.toString().split(bytes).length === 2, "HTML embeds exactly one copy of shared image bytes");
  check(state.root.children.map(item => item.id).join() === "sheet-title,site-west,site-south,sheet-notes,sheet-overlay",
    "Stack operations preserve reading order");
  await openFile(target + ".json");
  await block("site-south").locator("img").evaluate(img => img.decode());

  const fileUrl = await page.evaluate(path => {
    const url = new URL("file:///");
    url.pathname = path.replaceAll("\\", "/");
    return url.href;
  }, (await (async () => {
    const pending = page.waitForEvent("download");
    await page.evaluate(text => {
      const link = document.createElement("a");
      link.download = "architecture.html";
      link.href = URL.createObjectURL(new Blob([text], { type: "text/html" }));
      link.click();
    }, html.toString());
    const download = await pending;
    const path = (await download.path()).replace(/[^/\\]+$/, "") + "architecture.html";
    await download.saveAs(path);
    return path;
  })()));
  const reader = await page.context().newPage();
  await page.context().setOffline(true);
  try {
    await reader.goto(fileUrl);
    await reader.locator("img").first().evaluate(img => img.decode());
    check(await reader.locator("svg").count() === 1 && await reader.locator("img").count() === 2, "Offline file renders SVG and both images");
  } finally {
    await reader.close();
    await page.context().setOffline(false);
  }

  const stripped = html.toString().replace(/<body[\s\S]*<\/body>/, "<body></body>");
  await openFile({ name: "retained-resources.html", mimeType: "text/html", buffer: Buffer.from(stripped) });
  await block("site-west").locator("img").evaluate(img => img.decode());
  check(await block("site-south").locator("img").count() === 1, "Resources survive when generated presentation is removed");

  delete state.resources;
  state.root.children.find(item => item.id === "sheet-overlay").data.svg =
    '<svg xmlns="http://www.w3.org/2000/svg" onload="window.penbookSvgRan = true"><script>window.penbookSvgRan = true</script><path d="M1 1" /></svg>';
  await openFile({ name: "missing-image.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(state)) });
  check(await page.getByText("Image unavailable", { exact: true }).count() === 2, "Missing resources display a placeholder");
  check(await block("sheet-overlay").locator("svg script").count() === 0
    && await block("sheet-overlay").locator("svg").getAttribute("onload") === null, "SVG strips active elements and handlers");
  await saveCopy("HTML", target + "-missing.html");
  await openFile(target + "-missing.html");
  check(await page.getByText("Image unavailable", { exact: true }).count() === 2, "Missing references survive a round trip");
  await button("Composition").click();
  await page.getByLabel("Block to add").selectOption("smoke");
  await button("Add block").click();
  await page.getByLabel("Tone").selectOption("purple");
  await button("Source").click();
  await page.getByRole("textbox", { name: "Test payload" }).fill("Edited without a core change");
  await button("Apply").click();
  await button("Preview").click();
  check(await page.getByText("Edited without a core change").count() === 1, "Generic edit and rendering for a test-only module");
  const smoke = await saveCopy("HTML", target + "-module.html");
  check(smoke.toString().includes('<output style="color: purple;">Edited without a core change</output>'), "Generic module serializes");
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const unregistered = structuredClone(state);
  unregistered.root.children[0].type = "future-module";
  unregistered.root.children[0].data = { future: "retained" };
  await openFile({ name: "unsupported.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(unregistered)) });
  check(await page.getByText("Unsupported content: future-module").count() === 1, "Unsupported content displays a placeholder");
  const kept = JSON.parse(await saveCopy("JSON", target + "-unknown.json"));
  check(kept.root.children[0].data.future === "retained", "Unsupported payload survives save");
  return { browser: page.context().browser().version(), bytes: { html: html.length, json: json.length } };
}
