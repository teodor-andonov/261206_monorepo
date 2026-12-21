async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const url = new URL(page.url());
  const expected = url.searchParams.get("expect");
  await page.waitForFunction(commit => {
    const status = document.getElementById("mode-state")?.textContent ?? "";
    return status.includes("v0.2.0") && (!commit || status.includes(commit));
  }, expected, { timeout: 20000 });
  await page.waitForFunction(() => document.getElementById("offline-state").textContent === "Ready offline"
    && !!navigator.serviceWorker.controller, null, { timeout: 20000 });
  const hosted = await page.evaluate(async () => {
    const manifestUrl = document.querySelector('link[rel="manifest"]').href;
    const manifest = await (await fetch(manifestUrl)).json();
    const worker = await navigator.serviceWorker.ready;
    const assets = await Promise.all(manifest.icons.map(icon => fetch(new URL(icon.src, manifestUrl)).then(response => response.ok)));
    return { status: document.getElementById("mode-state").textContent, scope: worker.scope,
      manifest: manifest.display, start: new URL(manifest.start_url, manifestUrl).href,
      icons: assets.every(Boolean) && assets.length === 2 };
  });
  const base = new URL(".", url).href;
  check(hosted.scope === base && hosted.start === base, "The worker and installed start URL use the deployment subpath");
  check(hosted.manifest === "standalone" && hosted.icons, "Manifest and both launcher icons load");
  await page.context().setOffline(true);
  try {
    await page.reload();
    await page.waitForFunction(() => !navigator.onLine && !!navigator.serviceWorker.controller);
    check((await page.locator("#mode-state").textContent()).includes(hosted.status),
      "Offline reload serves the same tested build");
    await page.getByRole("button", { name: "Files", exact: true }).click();
    for (const [name, title] of [
      ["Research note", "Observations from the west ridge"],
      ["Moodboard", "Field station moodboard"],
      ["Visual thinking board", "Three ways to approach the ridge"],
      ["Architectural sheet", "Hillside field station"],
      ["Paged notebook", "Hillside field notes"],
    ]) {
      await page.getByRole("button", { name, exact: true }).click();
      await page.waitForFunction(value => document.getElementById("document-title").textContent === value, title);
    }
    await page.getByRole("button", { name: "Research note", exact: true }).click();
    await page.waitForFunction(() => document.getElementById("document-title").textContent === "Observations from the west ridge");
    await page.locator("#workspace img").first().evaluate(img => img.decode());
  } finally {
    await page.context().setOffline(false);
  }
  return { ...hosted, offlineReload: true, offlineEditableExamples: 5 };
}
