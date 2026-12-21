async page => {
  const check = (value, message) => { if (!value) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const status = page.locator("#file-state");
  await page.reload();
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const directory = await root.getDirectoryHandle("prototype-02-review", { create: true });
    const handle = await directory.getFileHandle("Local review.json", { create: true });
    const next = await directory.getFileHandle("Next file.json", { create: true });
    const sample = await (await fetch("demos/workshop-follow-up.json")).json();
    async function write(handle, value) {
      const stream = await handle.createWritable();
      await stream.write(JSON.stringify(value));
      await stream.close();
    }
    await write(handle, sample);
    await write(next, { ...sample, title: "Next file" });
    window.penbookIO = { directory, handle, next, sample, write, writes: 0, active: 0, peak: 0 };
    const wrap = file => ({
      name: file.name, getFile: () => file.getFile(), isSameEntry: other => file.isSameEntry(other),
      queryPermission: async () => window.penbookIO.denied ? "denied" : "granted",
      async createWritable() {
        const stream = await file.createWritable();
        window.penbookIO.writes++;
        window.penbookIO.peak = Math.max(window.penbookIO.peak, ++window.penbookIO.active);
        return {
          async write(value) {
            if (window.penbookIO.hold) await new Promise(resolve => { window.penbookIO.release = resolve; });
            await stream.write(value);
          },
          async close() {
            if (window.penbookIO.fail) throw new DOMException("Write failed", "NotAllowedError");
            await stream.close();
            window.penbookIO.active--;
          },
          async abort() { await stream.abort(); window.penbookIO.active--; },
        };
      },
    });
    window.showOpenFilePicker = async () => [wrap(window.penbookIO.openTarget ?? handle)];
    window.showDirectoryPicker = async () => directory;
    window.showSaveFilePicker = async () => {
      window.penbookIO.pickerShown = true;
      return wrap(await directory.getFileHandle("Copy.json", { create: true }));
    };
    window.confirm = () => window.penbookIO.confirm ?? true;
  });

  const editor = page.locator(".ProseMirror").first();
  async function edit(text) {
    await editor.click();
    await page.keyboard.press("Control+End");
    await page.keyboard.press("End");
    await page.keyboard.type(text);
  }
  const read = () => page.evaluate(async () => JSON.parse(await (await window.penbookIO.handle.getFile()).text()));
  const text = state => state.root.children[0].data.markdown;
  await button("Open").click();
  await page.waitForFunction(() => document.getElementById("file-state").textContent.includes("Local review.json · Saved"));
  await button("Files").click();
  await page.getByLabel("Autosave writable files").check();
  await button("Choose folder…").click();
  await page.getByLabel("Find a file").fill("next");
  check(await page.locator("#folder-files button").count() === 1, "Folder search filters ordinary local files");
  await button("Close Files").click();

  await page.evaluate(() => { window.penbookIO.hold = true; });
  await edit(" first write");
  await page.waitForFunction(() => !!window.penbookIO.release);
  await edit(" later edit");
  await page.evaluate(() => {
    window.penbookIO.openTarget = window.penbookIO.next;
    window.penbookIO.hold = false;
  });
  await button("Open").click();
  check((await status.textContent()).includes("Unsaved changes"), "A pending save does not clear newer edits");
  await page.evaluate(() => window.penbookIO.release());
  await page.waitForFunction(() => document.getElementById("document-title").textContent === "Next file");
  check(text(await read()).includes("first write later edit"), "Switching flushes later edits before replacing the document");
  check(await page.evaluate(() => window.penbookIO.peak) === 1, "Native writes were serialized");

  await page.evaluate(() => { window.penbookIO.openTarget = window.penbookIO.handle; });
  await button("Open").click();
  await page.waitForFunction(() => document.getElementById("document-title").textContent === "Workshop follow-up");
  await page.evaluate(async () => {
    const io = window.penbookIO;
    await io.write(io.handle, { ...io.sample, title: "External revision" });
  });
  await edit(" conflict edit");
  await page.getByRole("dialog", { name: "File changed outside Penbook" }).waitFor();
  check((await read()).title === "External revision", "Background save never replaces an external revision");
  check(!await page.evaluate(() => window.penbookIO.pickerShown), "Autosave never requested a picker");
  await button("Overwrite file").click();
  await page.waitForFunction(() => !document.getElementById("file-conflict").open);
  check(text(await read()).includes("conflict edit"), "Explicit overwrite uses the current edited revision");

  await page.evaluate(() => { window.penbookIO.fail = true; });
  await edit(" retry edit");
  await page.waitForFunction(() => document.getElementById("notice").textContent.includes("Save failed"));
  check((await status.textContent()).includes("Unsaved changes"), "A failed close retains the dirty revision");
  check(!text(await read()).includes("retry edit"), "A failed write keeps the previous native file");
  await page.evaluate(() => { window.penbookIO.fail = false; window.penbookIO.denied = true; });
  await button("Save").click();
  await page.waitForFunction(() => document.getElementById("notice").textContent.includes("Write access is unavailable"));
  check((await status.textContent()).includes("Unsaved changes"), "Denied write access keeps edits");
  await page.evaluate(() => { window.penbookIO.denied = false; });
  await button("Save").click();
  await page.waitForFunction(() => document.getElementById("file-state").textContent.includes(" · Saved"));
  check(text(await read()).includes("retry edit"), "Manual retry saves the failed revision");

  await button("Files").click();
  await page.evaluate(async () => {
    const io = window.penbookIO;
    await io.write(await io.directory.getFileHandle("Workshop follow-up.json", { create: true }), { sentinel: true });
    io.confirm = false;
  });
  await button("Save a copy here").click();
  await button("JSON").click();
  await page.waitForFunction(() => document.getElementById("notice").textContent.includes("Save canceled"));
  check(await page.evaluate(async () => {
    const file = await (await window.penbookIO.directory.getFileHandle("Workshop follow-up.json")).getFile();
    return JSON.parse(await file.text()).sentinel;
  }), "Name collision does not overwrite an existing file without confirmation");
  await page.reload();
  await button("Files").click();
  await page.waitForFunction(() => document.getElementById("folder-name").textContent.startsWith("prototype-02-review"));
  check(await page.getByLabel("Autosave writable files").isChecked(), "Autosave is opt-in and the preference survives reload");
  await button("Forget").click();
  await page.waitForFunction(() => document.getElementById("forget-folder").hidden);
  await page.getByLabel("Autosave writable files").uncheck();

  return { browser: page.context().browser().version(), result: "Serialized autosave, switch flush, external conflicts, failure and retry, permission denial, collision, remembered folder and forget passed" };
}
