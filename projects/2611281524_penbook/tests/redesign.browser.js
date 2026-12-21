async page => {
  const check = (condition, message) => { if (!condition) throw new Error(message); };
  const button = name => page.getByRole("button", { name, exact: true });
  const documentTitle = page.locator("#document-title");
  const paper = page.locator("#workspace .paper");
  const blocks = page.getByRole("complementary", { name: "Blocks", exact: true });
  const properties = page.getByRole("complementary", { name: "Properties", exact: true });

  async function openDemo(name, title) {
    await button("Files").click();
    await button(name).click();
    await page.waitForFunction(title => document.getElementById("document-title").textContent === title, title);
    await button("Close Files").click();
    check(await documentTitle.textContent() === title, "Opened " + title);
  }

  const paperAppearance = () => paper.evaluate(node => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, text: style.color, width: node.offsetWidth };
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await page.evaluate(() => { window.confirm = () => true; });
  await openDemo("Architectural sheet", "Hillside field station");
  const original = await paperAppearance();
  await button("Dark theme").click();
  check(await page.locator("html").getAttribute("data-theme") === "dark", "The app switches theme");
  check(JSON.stringify(await paperAppearance()) === JSON.stringify(original), "App theme preserves the document appearance");

  await button("Composition").click();
  await button("Collapse Properties").click();
  check(await blocks.isVisible() && !await properties.isVisible(), "Properties collapses independently");
  await button("Properties").click();
  await button("Collapse Blocks").click();
  check(!await blocks.isVisible() && await properties.isVisible(), "Blocks collapses independently");
  await button("Blocks").click();

  const row = blocks.getByRole("button", { name: "West approach", exact: true });
  await row.focus();
  await row.press("Enter");
  check(await row.evaluate(node => node === document.activeElement), "Selecting through Blocks preserves keyboard focus");
  check(await row.getAttribute("aria-current") === "true", "Covered blocks can be selected through Blocks");
  check(await page.getByLabel("Column span").isVisible(), "Selected grid placement is available in Properties");
  await button("Content").click();
  check(await button("Choose image").isVisible(), "Switching modes keeps the selected block's tools");
  await button("Composition").click();
  check(await row.getAttribute("aria-current") === "true", "Switching back preserves selection");
  await button("Preview").click();
  check(JSON.stringify(await paperAppearance()) === JSON.stringify(original), "Preview preserves the same document appearance");
  await button("Edit").click();

  await openDemo("Moodboard", "Field station moodboard");
  await button("Fit").click();
  const zoom = await page.locator("#zoom-level").textContent();
  await button("Content").click();
  check(await page.locator("#zoom-level").textContent() === zoom, "Modes preserve canvas zoom");
  await button("Source").click();
  await button("Edit").click();
  check(await page.locator("#zoom-level").textContent() === zoom, "Source keeps the canvas camera");
  await button("Composition").click();
  await page.keyboard.press("Control+k");
  await page.getByRole("searchbox", { name: "Search commands" }).fill("add block");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  check(await paper.locator(".content-block").count() === 6, "The palette can run the same Add block action as the toolbar");

  await page.setViewportSize({ width: 760, height: 810 });
  if (!await blocks.isVisible()) await button("Blocks").click();
  await button("Properties").click();
  check(!await blocks.isVisible() && await properties.isVisible(), "Narrow layout opens one panel over the canvas");
  check(await page.locator("body").evaluate(node => node.scrollWidth === node.clientWidth), "App chrome fits the narrow viewport");
  return { browser: page.context().browser().version(), result: "Passed themes, panel controls, focus, selection, camera, and the command palette." };
}
