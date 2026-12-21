async page => {
  await page.setViewportSize({width: 1320, height: 900});
  await page.getByRole('button', {name: 'Commands Ctrl K'}).click();
  await page.getByRole('button', {name: 'Open facade example'}).click();
  await page.getByRole('status').getByText('Evaluated', {exact: true}).waitFor();
  const explorer = page.getByRole('region', {name: 'Explorer'});
  const inspector = page.getByRole('region', {name: 'Inspector'});
  const elements = page.getByRole('region', {name: 'Element table'});
  const findButton = (root, name) => root.getByRole('button', {name, exact: true});
  const row = name => findButton(explorer, name);
  const canvas = page.locator('#viewport canvas');
  const rows = elements.locator('tbody tr');
  const selectedRows = rows.and(elements.locator('[aria-selected="true"]'));
  async function isolate(name) {
    await row(name).click({button: 'right'});
    await findButton(page, 'Isolate').click();
  }
  async function tryPick(name) {
    const bounds = await canvas.boundingBox();
    for (const x of [.5,.42,.58,.35,.65,.27,.73,.2,.8]) {
      for (const y of [.315,.5,.4,.6,.3,.7,.22,.78,.15,.85]) {
        await page.mouse.click(bounds.x + bounds.width*x, bounds.y + bounds.height*y);
        if (await row(name).getAttribute('aria-pressed') === 'true') return [x,y];
      }
    }
    throw Error('Could not pick ' + name + ' in free viewport');
  }
  await isolate('Boundaries');
  await tryPick('Boundaries');
  if (await rows.count() !== 2 || await selectedRows.count()) throw Error('Incorrect Boundaries selection');
  await isolate('Cells');
  const coords = await tryPick('Cells');
  if (await rows.count() !== 60 || await selectedRows.count()) throw Error('Incorrect Cells selection');
  const firstRow = await rows.first().elementHandle();
  await page.getByRole('combobox', {name: 'Selection mode'}).selectOption('Element');
  const bounds = await canvas.boundingBox();
  await page.mouse.click(bounds.x + bounds.width*coords[0], bounds.y + bounds.height*coords[1]);
  await selectedRows.waitFor();
  const viewportId = await selectedRows.locator('td:first-child button').textContent();
  if (!await firstRow.evaluate(el => el.isConnected)) throw Error('Selection rebuilt table rows');
  const tableId = viewportId === 'r2c9' ? 'r2c8' : 'r2c9';
  await findButton(elements, tableId).click({modifiers: ['Control']});
  if (await selectedRows.count() !== 2) throw Error('Table selection did not extend viewport selection');
  await row('Manual openings').click();
  await findButton(inspector, 'Capture selection').click();
  await inspector.getByText('Cells selected · 2 captured', {exact: true}).waitFor();
  await inspector.getByRole('spinbutton', {name: 'Manual opening', exact: true}).fill('.81');
  await findButton(inspector, 'Apply captured overrides').click();
  await inspector.getByText('2 authored overrides', {exact: true}).waitFor();
  await row('Cells').click();
  const cell = elements.getByRole('row').filter({has: findButton(page, tableId)});
  await findButton(cell, '0.81').waitFor();
  await row('Panels').click();
  const panel = elements.getByRole('row').filter({has: findButton(page, tableId)});
  await findButton(panel, '0.81').waitFor();
  await page.setViewportSize({width: 1120, height: 900});
  const scroll = await elements.getByLabel('Scrollable element table').evaluate(el => ({
    wide: el.scrollWidth > el.clientWidth,
    sticky: getComputedStyle(el.querySelector('th')).position === 'sticky',
    oneLine: getComputedStyle(el.querySelector('td')).whiteSpace === 'nowrap',
  }));
  if (!scroll.wide || !scroll.sticky || !scroll.oneLine) throw Error('Wide table layout failed');

  const rhino = page.waitForEvent('download');
  await findButton(page, 'Commands Ctrl K').click();
  await findButton(page, 'Export Rhino 3DM').click();
  const native = await rhino;
  if (!native.suggestedFilename().endsWith('.3dm')) throw Error('Expected a Rhino 3DM export');

  const output = page.waitForEvent('download');
  await findButton(page, 'Commands Ctrl K').click();
  await findButton(page, 'Download project').click();
  const saved = await output;
  const path = await saved.path();
  await page.locator('#project-file').setInputFiles(path);
  await page.getByRole('status').getByText(/Project opened/).waitFor();
  await findButton(page, 'Commands Ctrl K').click();
  const run = findButton(page, 'Run project');
  const trust = page.waitForEvent('dialog');
  await Promise.all([run.click(), trust.then(dialog => dialog.accept().catch(() => {}))]);
  await page.getByRole('status').getByText('Evaluated', {exact: true}).waitFor();
  await row('Cells').click();
  await findButton(elements.getByRole('row').filter({has: findButton(page, tableId)}), '0.81').waitFor();
  await row('Subdivide host').click();
  const bays = inspector.getByRole('spinbutton', {name: 'Bays', exact: true});
  await bays.fill('5');
  await bays.press('Enter');
  await row('Manual openings').click();
  await inspector.getByText(/authored overrides · [12] unmatched/).waitFor();
  await inspector.getByLabel('Assignment mapping', {exact: true}).selectOption('uv');
  await inspector.getByText('2 authored overrides', {exact: true}).waitFor();
  await row('Cells').click();
  const [, floor, oldColumn] = /^r(\d+)c(\d+)$/.exec(tableId);
  const nearest = 'r' + floor + 'c' + Math.round((Number(oldColumn) - .5) / 12 * 5 + .5);
  const remapped = elements.getByRole('row').filter({has: findButton(page, nearest)});
  await findButton(remapped, '0.81').waitFor();
  await row('Manual openings').click();
  await findButton(inspector, 'Disable Manual openings').click();
  await row('Cells').click();
  await findButton(remapped, '0.81').waitFor({state: 'detached'});
  return { viewportId, tableId, nearest, nativePath: await native.path(), overridesPersisted: true, restoredGradient: true, scroll };
}
