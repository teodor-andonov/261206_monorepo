async page => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const button = (root, name) => root.getByRole('button', {name, exact: true});
  const explorer = page.getByRole('region', {name: 'Explorer'});
  const inspector = page.getByRole('region', {name: 'Inspector'});
  const row = name => button(explorer, name);
  await button(page, 'Commands Ctrl K').click();
  await button(page, 'Open facade example').click();
  await page.getByRole('status').getByText('Evaluated', {exact: true}).waitFor();
  await row('Activate Facade sheet').click();
  const svg = page.locator('#canvas svg').first();
  const area = svg.locator('[data-item=area]');
  await area.locator('path[stroke="#477c59"]').first().waitFor();

  await row('Analyse cell area').click();
  const min = inspector.getByRole('spinbutton', {name: 'Minimum area (m²)'});
  const max = inspector.getByRole('spinbutton', {name: 'Maximum area (m²)'});
  await max.fill('200');
  await max.press('Enter');
  await min.fill('100');
  await min.press('Enter');
  await page.waitForFunction(() => !document.querySelector('#canvas [data-item=area] path[stroke="#477c59"]'));
  if (await area.locator('path[stroke="#477c59"]').count()) throw Error('Area colors did not update');

  await row('Configure cell area view').click();
  const colorBy = inspector.getByRole('textbox', {name: 'Color property'});
  await colorBy.fill('classification');
  await colorBy.press('Enter');
  await button(inspector, 'Add row').click();
  await inspector.getByRole('textbox', {name: 'Value row 4'}).fill('Base');
  await inspector.getByRole('textbox', {name: 'Hex color row 4'}).fill('#8c653f');
  await button(inspector, 'Apply Property colors').click();
  await area.locator('path[stroke="#242424"]').first().waitFor();
  if (await area.locator('path[stroke="#8c653f"]').count()) throw Error('An earlier View rendered final classification');

  await row('Activate Cell area view').click();
  if (await page.locator('#display-name').textContent() !== 'Cell area view') throw Error('View did not activate');
  const canvas = page.locator('#viewport canvas');
  await canvas.waitFor();
  await row('Cell area view').click();
  const configuration = inspector.locator('.compute-card', {hasText: 'Configure cell area view'});
  await button(configuration, 'Preview stage of Configure cell area view').click();
  const preview = page.locator('#representation-status').getByText(/Stage preview/);
  await preview.waitFor();
  const write = inspector.getByRole('checkbox', {name: 'Show write'});
  await write.uncheck();
  await configuration.waitFor({state: 'hidden'});
  await preview.waitFor();
  await write.check();

  await row('Cells').click();
  const read = inspector.locator('.compute-card', {hasText: 'Configure cell area view'});
  await button(read, 'Move Configure cell area view down').click();
  await button(read, 'Move Configure cell area view down').click();
  await row('Activate Facade sheet').click();
  await area.locator('path[stroke="#8c653f"]').first().waitFor();

  const download = page.waitForEvent('download');
  await button(page, 'Commands Ctrl K').click();
  await button(page, 'Export canvas SVG').click();
  const output = await download;
  return { filename: output.suggestedFilename(), path: await output.path(),
    before: '#242424', after: '#8c653f', areaThresholds: true, stagePreview: true };
}
