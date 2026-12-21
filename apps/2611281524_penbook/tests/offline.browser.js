async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller
    && document.getElementById("offline-state").textContent === "Ready offline");
  const manifest = await page.evaluate(async () => {
    const manifest = document.querySelector('link[rel="manifest"]');
    return (await fetch(manifest.href)).json();
  });
  check(manifest.display === "standalone" && manifest.icons.length === 2, "Install manifest declares launcher icons and standalone mode");
  await page.context().setOffline(true);
  try {
    await page.reload({ waitUntil: "load" });
    check(await page.evaluate(() => !navigator.onLine), "Browser network is disabled");
    await page.waitForFunction(() => document.getElementById("document-title").textContent === "Untitled note", null, { timeout: 5000 });
    await button("Files").click();
    await page.evaluate(() => {
      window.confirm = () => true;
      HTMLInputElement.prototype.click = function () {
        document.getElementById("penbook-test-input")?.remove();
        this.id = "penbook-test-input";
        document.body.append(this);
        this.hidden = true;
      };
    });
    let demoNumber = 0;
    for (const [label, title] of [
      ["Workshop follow-up", "Workshop follow-up"],
      ["Research note", "Observations from the west ridge"],
      ["Visual thinking board", "Three ways to approach the ridge"],
      ["Architectural sheet", "Hillside field station"],
      ["Moodboard", "Field station moodboard"],
      ["Paged notebook", "Hillside field notes"],
      ["Mixed composition", "Field station design notes"],
    ]) {
      await button(label).click();
      const verifyTitle = value => page.waitForFunction(title => document.getElementById("document-title").textContent === title, value);
      await verifyTitle(title);
      await button("Source").click();
      await page.getByLabel("Source to edit").selectOption("");
      const source = page.getByLabel("Document source (resources omitted)");
      const composition = JSON.parse(await source.inputValue());
      composition.title += " review";
      await source.fill(JSON.stringify(composition));
      await button("Apply").click();
      await verifyTitle(composition.title);
      await button("Download…").click();
      const pending = page.waitForEvent("download");
      await button("JSON").click();
      const file = "output/playwright/offline-demo-" + ++demoNumber + ".json";
      await (await pending).saveAs(file);
      await button("Import…").click();
      await page.locator("#penbook-test-input").setInputFiles(file);
      await verifyTitle(composition.title);
      await page.waitForFunction(() => document.getElementById("notice").textContent.startsWith("Opened offline-demo-"));
    }
    await button("Mixed composition").click();
    await page.waitForFunction(() => document.getElementById("document-title").textContent === "Field station design notes");
    await page.evaluate(async () => {
      const storage = await navigator.storage.getDirectory();
      const folder = await storage.getDirectoryHandle("penbook-review", { create: true });
      window.penbookTestDirectory = folder;
      window.showDirectoryPicker = async () => folder;
    });
    await button("Choose folder…").click();
    await page.waitForFunction(() => document.getElementById("folder-name").textContent.startsWith("penbook-review"));
    await button("Save a copy here").click();
    await button("JSON").click();
    const filename = "Field station design notes.json";
    await page.locator("#folder-files").getByRole("button", { name: filename }).click();
    await page.waitForFunction(filename => document.getElementById("file-state").textContent === filename + " · Saved", filename);
    await button("Source").click();
    await page.getByLabel("Source to edit").selectOption("");
    const source = page.getByLabel("Document source (resources omitted)");
    const doc = JSON.parse(await source.inputValue());
    check(!("resources" in doc), "Document source hides resource bytes");
    doc.title = "Saved offline through the folder";
    await source.fill(JSON.stringify(doc));
    await button("Apply").click();
    await button("Save").click();
    await page.waitForFunction(() => !document.getElementById("save").disabled);
    check(await page.evaluate(async name => {
      const file = await (await window.penbookTestDirectory.getFileHandle(name)).getFile();
      const data = JSON.parse(await file.text());
      return data.title === "Saved offline through the folder" && !!data.resources["site-study"];
    }, filename), "Save uses the real writable file handle and retains resources");

    await button("Download…").click();
    const pending = page.waitForEvent("download");
    await button("JSON").click();
    await (await pending).saveAs("output/playwright/offline-download.json");
    await button("Import…").click();
    await page.locator("#penbook-test-input").setInputFiles("output/playwright/offline-download.json");
    await page.waitForFunction(() => document.getElementById("notice").textContent === "Opened offline-download.json.");
  } finally {
    await page.context().setOffline(false);
  }
  return { browser: page.context().browser().version(), result: "Production cache, edit/download/reopen for all seven demos, offline authoring, Chromium sandbox folder handle and import/download passed." };
}
