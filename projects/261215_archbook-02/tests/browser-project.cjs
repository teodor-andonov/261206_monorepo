async page => {
  await page.setViewportSize({ width: 1320, height: 900 });
  const explorer = page.getByRole('region', { name: 'Explorer' });
  const inspector = page.getByRole('region', { name: 'Inspector' });
  const button = (root, name) => root.getByRole('button', { name, exact: true });
  const row = name => button(explorer, name);
  const cards = inspector.locator('.compute-card');
  const card = name => cards.filter({ has: page.locator('.compute-disclosure').getByText(name, { exact: true }) });
  const showRead = inspector.getByRole('checkbox', { name: 'Show read' });
  const showWrite = inspector.getByRole('checkbox', { name: 'Show write' });
  const status = page.locator('#status');
  const modelNames = ['Primary', 'Secondary'];
  page.on('dialog', async dialog => {
    if (dialog.type() === 'prompt' && dialog.message() === 'Model name') {
      await dialog.accept(modelNames.shift()).catch(() => {});
    } else if (dialog.type() === 'confirm' && /Run the updated project source|Clear all references in Second use/.test(dialog.message())) {
      await dialog.accept().catch(() => {});
    } else {
      await dialog.dismiss().catch(() => {});
    }
  });

  async function command(name) {
    await button(page, 'Commands Ctrl K').click();
    await button(page, name).click();
  }
  async function createFrom(model, name, mode, script) {
    await explorer.getByRole('combobox', { name: 'Explorer perspective' }).selectOption('Project');
    await row(model).click();
    await button(inspector, 'Add compute to ' + model).click();
    const dialog = page.getByRole('dialog', { name: 'Add compute' });
    await dialog.getByLabel('Use').selectOption(mode);
    const source = dialog.getByLabel('Script source');
    if (mode === 'new') await source.fill(script);
    else await source.selectOption(script);
    await dialog.getByLabel('Name', { exact: true }).fill(name);
    await button(dialog, 'Add compute').click();
    await dialog.waitFor({ state: 'hidden' });
    const created = card(name);
    if (mode === 'new' && !(await created.getByLabel('Target model', { exact: true }).inputValue())) {
      throw Error('New script did not auto-bind to the selected model');
    }
    if (mode === 'source' && !(await created.getByLabel('Target', { exact: true }).inputValue())) {
      throw Error('Existing script did not auto-bind to the selected model');
    }
  }

  const script = `export const controls = [
    { key: 'target', type: 'object', label: 'Target', objectType: 'Model', intent: 'write', required: true },
    { key: 'peer', type: 'object', label: 'Peer', objectType: 'Model', intent: 'read' },
    { key: 'reads', type: 'object', label: 'Extra reads', objectType: 'Model', intent: 'read', collection: 'list' },
    { type: 'group', label: 'Settings', controls: [
      { key: 'named', type: 'object', label: 'Named reads', objectType: 'Model', intent: 'read', collection: 'map' },
      { key: 'description', type: 'text', label: 'Description' }
    ] }
  ];
  export function run({ config, cad }) {
    return { [config.target]: { schema: { shape: 'geometry', width: 'number' },
      elements: [{ id: 'cube', values: { shape: [cad.box([0,0,0], [3,2,1])], width: 3 } }] } };
  }`;

  await command('Create Model Object');
  await row('Primary').waitFor();
  await row('Collapse Model Objects').click();
  await row('Primary').waitFor({ state: 'hidden' });
  await row('Expand Model Objects').press('Enter');
  await createFrom('Primary', 'Template mass', 'new', 'src/compute.js');
  const template = card('Template mass');
  await template.locator('.binding-section').filter({ hasText: 'Inputs' }).getByText('None declared').waitFor();
  const disclosure = template.locator('.compute-disclosure');
  await disclosure.click();
  await template.getByLabel('Target model', { exact: true }).waitFor({ state: 'hidden' });
  const recompute = button(template, 'Recompute Template mass');
  await recompute.hover();
  await page.locator('.app-tooltip:popover-open').getByText('Recompute', { exact: true }).waitFor();
  await page.mouse.move(0, 0);
  await recompute.focus();
  const tooltip = page.locator('.app-tooltip:popover-open').getByText('Recompute', { exact: true });
  await tooltip.waitFor();
  for (const [theme, expected] of [['light', 'rgb(255, 255, 255)'], ['dark', 'rgb(36, 36, 36)']]) {
    await page.locator('html').evaluate((html, theme) => { html.dataset.theme = theme; }, theme);
    if (await tooltip.evaluate(el => getComputedStyle(el).backgroundColor) !== expected) throw Error('Tooltip theme mismatch');
  }
  await recompute.click();
  await status.getByText('Evaluated', { exact: true }).waitFor();
  await command('Create Model Object');
  await row('Secondary').waitFor();
  await page.locator('#source-files').setInputFiles({ name: 'shared.js', mimeType: 'text/javascript', buffer: Buffer.from(script) });
  await explorer.getByRole('button', { name: 'shared.js', exact: true }).waitFor();
  await createFrom('Primary', 'First use', 'source', 'src/shared.js');
  await createFrom('Secondary', 'Second use', 'source', 'src/shared.js');

  await row('Second use').click();
  await inspector.getByLabel('Peer', { exact: true }).selectOption({ label: 'Primary · Model' });
  await row('Primary').click();
  const secondInPrimary = card('Second use');
  await secondInPrimary.waitFor();
  await row('First use').click();
  await inspector.getByLabel('Peer', { exact: true }).selectOption({ label: 'Secondary · Model' });
  await status.getByText(/Contradictory compute stack order/).waitFor();
  if (await inspector.getByLabel('Peer', { exact: true }).inputValue()) throw Error('Rejected relationship was stored');
  await row('Primary').click();
  const previousStatus = await status.textContent();
  const firstDisclosure = card('First use').locator('.compute-disclosure');
  await showWrite.uncheck();
  await firstDisclosure.waitFor({ state: 'hidden' });
  await secondInPrimary.waitFor();
  await showRead.uncheck();
  await inspector.getByText('3 entries hidden by filters').waitFor();
  if (await status.textContent() !== previousStatus || await row('Primary').getAttribute('aria-pressed') !== 'true') {
    throw Error('Stack filters changed evaluation status or selection');
  }
  await showRead.check();
  await button(secondInPrimary, 'Move Second use up').click();
  await showWrite.check();
  const names = await cards.locator('.compute-disclosure .object-identity').allTextContents();
  if (names.join(',') !== 'Template mass,Second use,First use') throw Error('Filtered move used the wrong stack position');
  await showWrite.uncheck();
  await button(secondInPrimary, 'Clear bindings to Primary').click();
  await secondInPrimary.waitFor({ state: 'detached' });
  await showWrite.check();
  await row('Second use').click();
  if (await inspector.getByLabel('Peer', { exact: true }).inputValue() ||
      !await inspector.getByLabel('Target', { exact: true }).inputValue()) throw Error('Filtered removal cleared the wrong binding');
  await row('Primary').click();
  await secondInPrimary.waitFor({ state: 'detached' });
  await row('First use').click();
  await inspector.getByLabel('Peer', { exact: true }).selectOption({ label: 'Secondary · Model' });
  const inputs = inspector.locator('.binding-section').filter({ hasText: 'Inputs' });
  const outputs = inspector.locator('.binding-section').filter({ hasText: 'Outputs' });
  await inputs.getByRole('group', { name: 'Extra reads' }).getByLabel('Add reference').selectOption({ label: 'Primary · Model' });
  const map = inputs.getByRole('group', { name: 'Named reads' });
  await map.getByLabel('Reference name').fill('self');
  await map.getByLabel('Add reference').selectOption({ label: 'Primary · Model' });
  if (await map.getByLabel('self', { exact: true }).inputValue() !==
      await outputs.getByLabel('Target', { exact: true }).inputValue()) throw Error('Distinct bindings to the same object were lost');
  await inspector.getByRole('group', { name: 'Settings' }).getByLabel('Description').waitFor();
  await button(outputs, 'Inspect Primary').click();
  await inspector.getByRole('heading', { name: 'Primary', exact: true }).waitFor();
  if (await card('First use').count() !== 1 || await card('First use').getAttribute('data-role') !== 'write') {
    throw Error('Duplicate participation or incorrect role');
  }
  await card('First use').locator('.binding-section').filter({ hasText: 'Outputs' }).getByLabel('Target', { exact: true }).waitFor();
  await card('First use').getByLabel('Peer', { exact: true }).selectOption({ label: 'Primary · Model' });
  await button(card('First use'), 'Inspect First use').click();
  if (await inspector.getByLabel('Peer', { exact: true }).inputValue() !==
      await inspector.getByLabel('Target', { exact: true }).inputValue()) throw Error('Stack edit did not update the direct Compute');

  // Use real FileSystem handles inside the test browser. Only the OS folder picker is replaced.
  await page.evaluate(async () => {
    const origin = await navigator.storage.getDirectory();
    const directory = await origin.getDirectoryHandle(crypto.randomUUID(), { create: true });
    window.showDirectoryPicker = async () => directory;
  });
  await command('Save source folder');
  await status.getByText(/Source saved/).waitFor();
  await page.evaluate(async replacement => {
    const root = await window.showDirectoryPicker();
    const src = await root.getDirectoryHandle('src');
    const file = await src.getFileHandle('shared.js');
    const writer = await file.createWritable();
    await writer.write(replacement);
    await writer.close();
  }, script.replace('[3,2,1]', '[7,2,1]').replace('width: 3 }', 'width: 7 }'));
  await command('Save source folder');
  await status.getByText(/Folder source changed on disk/).waitFor();
  await command('Reload project folder');
  await status.getByText('Evaluated', { exact: true }).waitFor();
  await row('Primary').click();
  await page.getByRole('region', { name: 'Element table' }).getByRole('row')
    .filter({ has: button(page, 'cube') }).getByRole('button', { name: '7', exact: true }).waitFor();
  await command('Export Rhino 3DM');
  await status.getByText(/Saved output/).waitFor();
  const result = await page.evaluate(async () => {
    const root = await window.showDirectoryPicker();
    const src = await root.getDirectoryHandle('src');
    const manifest = JSON.parse(await (await (await src.getFileHandle('project.json')).getFile()).text());
    const output = await root.getDirectoryHandle('output');
    const file = await (await output.getFileHandle('Untitled project.3dm')).getFile();
    return { objects: manifest.objects.length, bytes: file.size, header: await file.slice(0, 24).text() };
  });
  if (result.objects !== 5 || !result.header.startsWith('3D Geometry File Format')) throw Error('Invalid project or Rhino output');

  await command('Open example project');
  await status.getByText('Evaluated', { exact: true }).waitFor();
  await row('Massing').click();
  await card('Build mass').waitFor();
  await page.getByRole('region', { name: 'Element table' }).locator('tbody tr').first().waitFor();
  await row('Hide Massing').click();
  await row('Show Massing').click();
  if (await row('Massing').getAttribute('aria-pressed') !== 'true') throw Error('Visibility changed inspection');
  return { ...result, massing: true };
}
