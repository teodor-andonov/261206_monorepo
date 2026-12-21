async page => {
  return page.evaluate(async () => {
    function load(path) {
      const resource = performance.getEntriesByType("resource").find(entry => new URL(entry.name).pathname === path);
      return import(resource?.name ?? path);
    }
    await load("/src/setup.js");
    const { formats } = await load("/src/formats.js");
    const { DocumentHistory } = await load("/src/document.js");
    const { convertLayout, moveFreeBlock } = await load("/src/spatial.js");
    const { createPaperRenderer } = await load("/src/presentation.js");
    const result = [];
    const round = value => Number(value.toFixed(1));
    for (const name of ["workshop-follow-up.json", "workshop-note.html", "architectural-sheet.html", "moodboard.html", "stress-240.json"]) {
      const format = formats.get(name.split(".").at(-1));
      const startRead = performance.now();
      const bytes = await (await fetch("/demos/" + name, { cache: "no-store" })).arrayBuffer();
      const source = new TextDecoder().decode(bytes);
      const startParse = performance.now();
      const doc = format.decode(source);
      const startRender = performance.now();
      const surface = createPaperRenderer();
      const paper = surface.render(doc);
      paper.style.visibility = "hidden";
      document.body.append(paper);
      paper.getBoundingClientRect();
      const startEncode = performance.now();
      const encoded = format.encode(doc);
      const end = performance.now();
      paper.remove();
      surface.destroy();
      let layoutChangeMs;
      if (name === "moodboard.html") {
        const history = new DocumentHistory(doc);
        const live = createPaperRenderer();
        const host = live.render(doc);
        document.body.append(host);
        host.getBoundingClientRect();
        const from = performance.now();
        history.commit(draft => moveFreeBlock(draft.root.children[1], 1, { x: 20, y: 20 }));
        live.render(history.current).getBoundingClientRect();
        const moved = performance.now();
        history.commit(draft => convertLayout(draft.root, "grid"));
        live.render(history.current).getBoundingClientRect();
        layoutChangeMs = { move: round(moved - from), boardToGrid: round(performance.now() - moved) };
        live.destroy();
        host.remove();
      }
      result.push({ name, bytes: bytes.byteLength, readMs: round(startParse - startRead), parseMs: round(startRender - startParse),
        renderAndLayoutMs: round(startEncode - startRender), encodeMs: round(end - startEncode),
        layoutChangeMs, encodedBytes: new TextEncoder().encode(encoded).byteLength });
    }
    const { assetHeavy } = await import("/tests/fixtures.js");
    const heavy = assetHeavy();
    const start = performance.now();
    const encoded = formats.get("html").encode(heavy);
    const encodedAt = performance.now();
    const decoded = formats.get("html").decode(encoded);
    const decodedAt = performance.now();
    const history = new DocumentHistory(decoded);
    const historyAt = performance.now();
    history.commit(data => { data.title += " updated"; });
    const snapshotAt = performance.now();
    const surface = createPaperRenderer();
    const paper = surface.render(history.current);
    document.body.append(paper);
    await Promise.all([...paper.querySelectorAll("img")].map(img => img.decode()));
    const renderedAt = performance.now();
    surface.destroy();
    paper.remove();
    result.push({ name: "asset-heavy sheet", encodedBytes: new TextEncoder().encode(encoded).byteLength,
      encodeMs: round(encodedAt - start), parseMs: round(decodedAt - encodedAt),
      historyInitializationMs: round(historyAt - decodedAt), snapshotCommitMs: round(snapshotAt - historyAt), renderLayoutImageDecodeMs: round(renderedAt - snapshotAt) });
    return result;
  });
}
