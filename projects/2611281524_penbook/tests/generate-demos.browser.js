async page => {
  const assets = await page.evaluate(async () => {
    await import("/src/setup.js");
    const { sheet, board, mixed, notebook, stress, workshop, researchNote, thinkingBoard } = await import("/tests/fixtures.js");
    const { formats } = await import("/src/formats.js");
    const demos = [["workshop-note", workshop()], ["architectural-sheet", sheet()], ["moodboard", board()], ["mixed-composition", mixed()], ["paged-notebook", notebook()], ["research-note", researchNote()], ["thinking-board", thinkingBoard()]];
    const outputs = demos.flatMap(([stem, demo]) => ["html", "json"].map(name => ({
      filename: stem + "." + name, text: formats.get(name).encode(demo),
    })));
    outputs.push({ filename: "stress-240.json", text: formats.get("json").encode(stress()) });
    return outputs;
  });
  for (const asset of assets) {
    await page.evaluate(({ filename, text }) => {
      const link = document.createElement("a");
      link.id = "penbook-fixture-download";
      link.textContent = filename;
      link.href = URL.createObjectURL(new Blob([text]));
      link.download = filename;
      link.style.cssText = "position:fixed;inset:4px auto auto 4px;z-index:9999;background:white";
      document.body.append(link);
    }, asset);
    const pending = page.waitForEvent("download");
    await page.locator("#penbook-fixture-download").click();
    await (await pending).saveAs("public/demos/" + asset.filename);
    await page.locator("#penbook-fixture-download").evaluate(link => {
      URL.revokeObjectURL(link.href);
      link.remove();
    });
  }
  return assets.map(asset => [asset.filename, Buffer.byteLength(asset.text)]);
}
