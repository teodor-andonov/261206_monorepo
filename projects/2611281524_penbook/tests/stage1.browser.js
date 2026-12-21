async page => {
  const check = (pass, label) => {
    if (!pass) throw new Error(label);
  };
  const button = name => page.getByRole("button", { name, exact: true });
  const status = () => page.getByRole("status").textContent();
  const paper = page.locator(".paper");
  const summary = page.locator('[data-block-id="summary"]');
  const source = page.getByRole("textbox", { name: "Markdown" });
  const downloads = "output/playwright/";
  const fixture = "public/demos/workshop-follow-up";
  const generatedSource = /(<script id="document-source" type="application\/json">\s*)([\s\S]*?)(\s*<\/script>)/;

  async function importFile(file, discard = true) {
    await page.evaluate(answer => { window.penbookConfirmAnswer = answer; }, discard);
    await button("Open").click();
    await page.locator("#penbook-test-input").setInputFiles(file);
    await page.waitForFunction(() => !document.getElementById("open").disabled);
  }

  async function saveCopy(name) {
    await button("Save as…").click();
    const pending = page.waitForEvent("download");
    await button(name).click();
    return pending;
  }

  async function downloadText(download) {
    const stream = await download.createReadStream();
    const parts = [];
    for await (const part of stream) parts.push(part);
    return Buffer.concat(parts).toString("utf8");
  }

  async function renderSavedFile(text, filename) {
    const reader = await page.context().newPage();
    const pending = reader.waitForEvent("download");
    await reader.evaluate(({ text, filename }) => {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([text], { type: "text/html" }));
      link.download = filename;
      link.click();
    }, { text, filename });
    const file = await pending;
    const path = (await file.path()).replace(/[^/\\]+$/, "") + filename;
    await file.saveAs(path);
    await file.saveAs(downloads + filename);
    const url = "file:///" + path.replace(/\\/g, "/").replace(/^\//, "");
    await reader.goto(new URL(url).href);
    return reader;
  }

  function htmlFile(name, text) {
    return { name, mimeType: "text/html", buffer: Buffer.from(text) };
  }

  async function createSandboxFile(filename, text = "") {
    await page.evaluate(async ({ filename, text }) => {
      // Use a real Chromium handle while bypassing the OS picker UI in automation.
      const root = await navigator.storage.getDirectory();
      window.penbookTestHandle = await root.getFileHandle(filename, { create: true });
      const writer = await window.penbookTestHandle.createWritable();
      await writer.write(text);
      await writer.close();
    }, { filename, text });
  }

  const waitForFileAction = () => page.waitForFunction(() => !document.getElementById("open").disabled);
  const sandboxFileText = () => page.evaluate(async () => (await window.penbookTestHandle.getFile()).text());

  await page.reload();
  await page.evaluate(() => {
    window.showOpenFilePicker = undefined;
    window.showSaveFilePicker = undefined;
    window.confirm = () => window.penbookConfirmAnswer;
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () {
      if (this.type !== "file") return click.call(this);
      document.getElementById("penbook-test-input")?.remove();
      this.id = "penbook-test-input";
      this.hidden = true;
      document.body.append(this);
    };
  });
  const baselineHtml = await page.evaluate(async () => {
    const { formats } = await import("/src/formats.js");
    const baseline = await (await fetch("/demos/workshop-follow-up.json")).json();
    return formats.get("html").encode(baseline);
  });
  await importFile(htmlFile("workshop-baseline.html", baselineHtml));
  const originalPaper = await paper.evaluate(element => element.querySelector("h1")?.textContent);
  await importFile(fixture + ".json");
  check(await summary.locator("h1").textContent() === originalPaper && originalPaper === "Workshop follow-up",
    "Both checked-in demo formats should open with the same heading");
  await page.evaluate(() => {
    window.checklistEditor = document.querySelector('[data-block-id="checklist"] .ProseMirror');
  });

  await summary.locator("h1").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" draft");
  check(await summary.locator("h1").textContent() === "Workshop follow-up draft", "Typing in the styled heading");
  await button("Heading 2").click();
  check(await summary.locator("h2").textContent() === "Workshop follow-up draft", "Restyle the heading");
  await page.keyboard.press("Control+z");
  check(await summary.locator("h1").textContent() === "Workshop follow-up draft", "Undo just the restyle");
  await page.keyboard.press("Control+Shift+z");
  check(await summary.locator("h2").textContent() === "Workshop follow-up draft", "Redo the restyle");
  await summary.locator("p").click({ position: { x: 7, y: 8 } });
  await page.keyboard.press("Home");
  for (let index = 0; index < 4; index++) await page.keyboard.press("Shift+ArrowRight");
  await button("Bold").click();
  check(await summary.locator("strong").textContent() === "Send", "Bold the selected word");
  check(await page.evaluate(() =>
    window.checklistEditor === document.querySelector('[data-block-id="checklist"] .ProseMirror')),
    "The unaffected editor must stay mounted through typing, formatting and undo");
  const editTypography = await summary.locator("h2").evaluate(element =>
    [getComputedStyle(element).fontSize, element.getBoundingClientRect().width]);

  await button("Source").click();
  const markdown = await source.inputValue();
  check(markdown.startsWith("## Workshop follow-up draft\n\n**Send**") && markdown.includes("*ten minutes*"),
    "Source shows the updated Markdown and retained emphasis");
  const extra = "\n\nReader note: </script> [blocked](javascript:alert%281%29).";
  await source.fill(markdown + extra);
  await button("Save").click();
  check((await status()).includes("Apply or discard"), "An unapplied source draft cannot leak into a save");
  await page.evaluate(() => { window.penbookConfirmAnswer = false; });
  await button("Preview").click();
  check(await source.inputValue() === markdown + extra, "Canceling a view switch retains the source draft");
  await button("Apply").click();
  await button("Undo").click();
  check(await source.inputValue() === markdown, "Undo an applied Markdown edit through the common history");
  await button("Redo").click();
  check(await source.inputValue() === markdown + extra, "Redo the applied Markdown edit");
  await button("Preview").click();
  const preview = await paper.evaluate(element => element.outerHTML);
  const previewTypography = await summary.locator("h2").evaluate(element =>
    [getComputedStyle(element).fontSize, element.getBoundingClientRect().width]);
  check(editTypography.join() === previewTypography.join(), "Edit and Preview have the same text layout");
  check(await page.locator("[contenteditable=true]").count() === 0, "Preview has no content editor");
  check(await paper.locator("a").count() === 1, "Preview blocks the unsafe link and keeps the safe one");

  const savedHtml = await saveCopy("HTML");
  const html = await downloadText(savedHtml);
  check(html.includes("\\u003c/script\\u003e") && html.match(/<\/script>/g)?.length === 1,
    "A script-closing string is escaped inside embedded JSON");
  const savedJson = await saveCopy("JSON");
  const json = await downloadText(savedJson);
  await savedJson.saveAs(downloads + "workshop-edited.json");
  const persisted = JSON.parse(json);
  check(persisted.root.children[0].data.markdown === markdown + extra, "JSON preserves the exact native payload");
  check(persisted.root.children.map(block => block.id).join() === "summary,checklist", "JSON preserves block IDs");

  await page.context().setOffline(true);
  try {
    const reader = await renderSavedFile(html, "workshop-edited.html");
    check(await reader.evaluate(() => !navigator.onLine && location.protocol === "file:"),
      "Read an actual file with network disabled");
    check(await reader.locator(".paper").evaluate(element => element.outerHTML) === preview,
      "Standalone HTML and Preview have the same presentation");
    check(await reader.locator("script").count() === 1 && await reader.locator("script[type='application/json']").count() === 1,
      "Standalone note contains just its inert source script");
    const readerTypography = await reader.locator(".paper h2").first().evaluate(element =>
      [getComputedStyle(element).fontSize, element.getBoundingClientRect().width]);
    check(readerTypography.join() === previewTypography.join(), "Offline HTML uses the same typography and width");
    await reader.close();
  } finally {
    await page.context().setOffline(false);
  }

  await importFile(downloads + "workshop-edited.json");
  check(await summary.locator("h2").textContent() === "Workshop follow-up draft", "Reopen real JSON with styled heading");
  check(await summary.locator("strong").textContent() === "Send", "Reopened JSON retains bold");
  await importFile(downloads + "workshop-edited.html");
  check(await summary.locator("h2").textContent() === "Workshop follow-up draft", "Reopen real HTML with styled heading");
  check(await summary.locator("strong").textContent() === "Send", "Reopened HTML retains bold");
  await button("Source").click();
  check(await source.inputValue() === markdown + extra, "Reopened HTML retains exact Markdown");

  const changed = structuredClone(persisted);
  changed.root.children[0].data.markdown = markdown.replace("Workshop follow-up draft", "Source-only revision");
  const stale = html.replace(generatedSource, (_match, prefix, _json, suffix) => prefix + JSON.stringify(changed) + suffix);
  check(stale.replace(generatedSource, "") === html.replace(generatedSource, ""), "Only embedded JSON was edited");
  const staleReader = await renderSavedFile(stale, "workshop-source-edited.html");
  check(await staleReader.locator(".paper h2").first().textContent() === "Workshop follow-up draft",
    "The browser shows the old presentation until Penbook saves");
  await staleReader.close();
  await createSandboxFile("workshop-source-edited.html", stale);
  await page.evaluate(() => { window.showOpenFilePicker = async () => [window.penbookTestHandle]; });
  await button("Open").click();
  await waitForFileAction();
  check(await summary.locator("h2").textContent() === "Source-only revision", "Penbook opens edited source over stale HTML");
  await button("Save").click();
  await waitForFileAction();
  check((await status()).includes("Saved workshop-source-edited.html"), "Save updates the opened file in place");
  const freshReader = await renderSavedFile(await sandboxFileText(), "workshop-regenerated.html");
  check(await freshReader.locator(".paper h2").first().textContent() === "Source-only revision",
    "The browser shows the fresh presentation after saving");
  await freshReader.close();

  await page.evaluate(() => { window.showOpenFilePicker = undefined; });
  const stripped = stale.replace(/<body[\s\S]*<\/body>/, "<body></body>");
  await importFile(htmlFile("missing-projection.html", stripped));
  check(await summary.locator("h2").textContent() === "Source-only revision", "Open source even without presentation");
  const tampered = stripped.replace("<body></body>",
    '<body><script>window.penbookProjectionRan = true</script><img src="/penbook-test-projection.png"></body>');
  const projectionRequests = [];
  const requestListener = request => {
    if (request.url().endsWith("penbook-test-projection.png")) projectionRequests.push(request.url());
  };
  page.on("request", requestListener);
  await importFile(htmlFile("tampered-projection.html", tampered));
  await summary.locator("h2").click();
  check(!await page.evaluate(() => window.penbookProjectionRan) && projectionRequests.length === 0,
    "Import ignores active generated markup without executing or loading it");
  page.off("request", requestListener);

  await page.keyboard.press("End");
  await page.keyboard.type(" again");
  const unchanged = await summary.locator("h2").textContent();
  const fileState = () => page.locator("#file-state").textContent();
  check((await fileState()).includes("Unsaved changes"), "Typed edits mark the document dirty");

  await importFile(htmlFile("no-source.html", "<h1>Untrusted fallback</h1>"));
  check((await status()).includes("document-source"), "Missing source is an error");
  await importFile({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{") });
  check((await status()).includes("not valid JSON"), "Malformed JSON is an error");
  const invalid = structuredClone(persisted);
  invalid.root.children[0].id = invalid.root.id;
  await importFile({ name: "duplicate.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(invalid)) });
  check((await status()).includes("Duplicate block ID"), "Duplicate IDs are rejected");
  check(await summary.locator("h2").textContent() === unchanged && (await fileState()).includes("Unsaved changes"),
    "Invalid file input preserves the last valid edited document");

  await importFile(fixture + ".json", false);
  check((await status()).includes("Open canceled") && await summary.locator("h2").textContent() === unchanged,
    "Canceling an open rather than discarding valid edits preserves the document");

  await page.evaluate(() => {
    window.showOpenFilePicker = async () => { throw new DOMException("Canceled", "AbortError"); };
    window.showSaveFilePicker = async () => { throw new DOMException("Canceled", "AbortError"); };
  });
  await button("Open").click();
  check((await status()).includes("Open canceled"), "A picker cancellation preserves the open document");
  await button("Save as…").click();
  await button("HTML").click();
  check((await status()).includes("Save canceled") && (await fileState()).includes("Unsaved changes"),
    "A save picker cancellation preserves the dirty state");
  await page.evaluate(() => {
    window.showOpenFilePicker = async () => { throw new DOMException("Permission denied", "NotAllowedError"); };
  });
  await button("Open").click();
  check((await status()).includes("Open failed. Permission denied") && await summary.locator("h2").textContent() === unchanged,
    "A denied open leaves the last valid document in place");

  await page.evaluate(() => {
    window.showSaveFilePicker = async () => ({
      name: "failed-write.html",
      async createWritable() {
        return {
          async write() {},
          async close() { throw new DOMException("Write failed", "NotAllowedError"); },
          async abort() { window.penbookWriteAborted = true; },
        };
      },
    });
  });
  await button("Save as…").click();
  await button("HTML").click();
  check((await status()).includes("Save failed") && (await fileState()).includes("Unsaved changes")
    && await page.evaluate(() => window.penbookWriteAborted), "Failed close aborts the stream and does not report saved");

  await createSandboxFile("saved-workshop.html");
  await page.evaluate(() => { window.showSaveFilePicker = async () => window.penbookTestHandle; });
  await button("Save as…").click();
  await button("HTML").click();
  await waitForFileAction();
  check((await fileState()) === "saved-workshop.html · Saved", "Successful Save As updates the destination and dirty state");
  await summary.locator("h2").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" saved");
  await button("Save").click();
  await waitForFileAction();
  check((await fileState()) === "saved-workshop.html · Saved"
    && (await sandboxFileText()).includes(unchanged + " saved"),
    "Save reuses the destination handle and writes the new snapshot");

  return {
    browser: page.context().browser().version(),
    jsonBytes: Buffer.byteLength(json),
    htmlBytes: Buffer.byteLength(html),
    result: "Passed styled editing, history, source, Preview, offline files, local import/download, sandboxed Chromium handles and simulated I/O failures.",
  };
}
