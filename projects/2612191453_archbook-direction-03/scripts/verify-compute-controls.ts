import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { chromiumLaunchOptions } from './support/browser-launch.ts';

const seed = `
export const controls = [
  { key: 'first', type: 'object', intent: 'write', objectType: 'Model', required: true },
  { key: 'second', type: 'object', intent: 'write', objectType: 'Model', required: true },
];
const contents = id => ({ schema: { value: 'number' }, elements: [{ id, values: { value: 7 } }] });
export function run({ config }) {
  return { [config.first]: contents('first-element'), [config.second]: contents('second-element') };
}
`;
const compute = `
export const controls = [
  { key: 'target', label: 'Result', type: 'object', intent: 'write', objectType: 'Model', required: true },
  { type: 'group', label: 'Scalar parameters', controls: [
    { key: 'length', label: 'Length', type: 'number' },
    { key: 'caption', label: 'Caption', type: 'text' },
    { key: 'visible', label: 'Visible flag', type: 'boolean' },
    { key: 'mode', label: 'Mode', type: 'options', options: ['Loose', 'Exact'] },
    { key: 'source', label: 'Data source', type: 'file', suffix: '.csv' },
  ] },
  { key: 'list', label: 'Model list', type: 'object', objectType: 'Model', collection: 'list' },
  { key: 'map', label: 'Model map', type: 'object', objectType: 'Model', collection: 'map' },
  { key: 'element', label: 'Reference', type: 'element' },
  { key: 'selection', label: 'Reference list', type: 'selection' },
  { key: 'table', label: 'Schedule', type: 'table', columns: [
    { key: 'count', label: 'Count', type: 'number', required: true },
    { key: 'included', label: 'Included', type: 'boolean', required: true },
  ] },
  { key: 'legacy', label: 'Legacy table', type: 'table' },
  { key: 'reset', label: 'Reset caption', type: 'action' },
  { key: 'notice', type: 'feedback' },
];
export const actions = { reset: ({ config }) => ({ kind: 'action-result', parameters: { ...config, caption: 'From action' } }) };
export const feedback = { notice: ({ config }) => 'Caption: ' + (config.caption ?? 'empty') + '; visible: ' + config.visible };
export function run({ config }) {
  return { [config.target]: { schema: { configured: 'boolean' }, elements: [{ id: 'result', values: { configured: true } }] } };
}
`;
const manifest = {
  schemaVersion: 1, id: 'control-study', name: 'Compute control study', units: 'mm', upAxis: 'Z',
  objects: [
    { id: 'first', type: 'Model', name: 'First Model', stack: ['seed'] },
    { id: 'second', type: 'Model', name: 'Second Model', stack: ['seed'] },
    { id: 'result', type: 'Model', name: 'Result Model', stack: ['configure'] },
    { id: 'seed', type: 'Compute', name: 'Seed', source: 'src/seed.js', config: { first: 'first', second: 'second' } },
    { id: 'configure', type: 'Compute', name: 'Configure', source: 'src/configure.js', config: { target: 'result', legacy: [{ legacyKey: 'existing' }] } },
  ],
};

const browser = await chromium.launch(await chromiumLaunchOptions());
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => Object.assign(window, { showDirectoryPicker: () => navigator.storage.getDirectory() }));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:4387/');
  await page.evaluate(async files => {
    const root = await navigator.storage.getDirectory();
    const source = await root.getDirectoryHandle('src', { create: true });
    for (const [name, text] of Object.entries(files)) {
      const writer = await (await source.getFileHandle(name, { create: true })).createWritable();
      await writer.write(text);
      await writer.close();
    }
  }, { 'project.json': JSON.stringify(manifest), 'seed.js': seed, 'configure.js': compute, 'data.csv': 'label,count\nA,2' });

  async function open() {
    await page.getByRole('button', { name: 'Open project', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Open project' }).getByRole('button', { name: 'Open and evaluate' }).click();
    await page.getByRole('status').filter({ hasText: 'Evaluated' }).waitFor();
    await page.getByRole('button', { name: 'Configure', exact: true }).click();
  }
  const readConfig = () => page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const source = await root.getDirectoryHandle('src');
    const file = await (await source.getFileHandle('project.json')).getFile();
    const manifest = JSON.parse(await file.text());
    return manifest.objects.find((object: { id: string }) => object.id === 'configure').config;
  });
  await open();
  const choose = (label: string, option: string) => page.getByLabel(label, { exact: true }).selectOption({ label: option });
  async function enter(label: string, value: string) {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(value);
    await field.press('Tab');
  }
  async function apply(label: string) {
    const button = page.getByRole('button', { name: 'Apply ' + label, exact: true });
    await button.click();
    await button.and(page.locator(':disabled')).waitFor();
  }
  await enter('Length', '42');
  await enter('Caption', 'An authored caption');
  const visible = page.getByRole('checkbox', { name: 'Visible flag' });
  await visible.click();
  await page.getByText('Caption: An authored caption; visible: true', { exact: true }).waitFor();
  await choose('Mode', 'Exact');
  await choose('Data source', 'src/data.csv');
  await page.getByRole('button', { name: 'Reset caption' }).click();
  await page.getByText('Caption: From action; visible: true', { exact: true }).waitFor();
  assert.ok(await visible.isChecked());

  const add = (label: string) => page.getByRole('button', { name: 'Add ' + label + ' row', exact: true }).click();
  await add('Model list');
  await choose('Model list Object 1', 'First Model');
  await add('Model list');
  await choose('Model list Object 2', 'Second Model');
  await page.getByRole('button', { name: 'Move Model list row 2 up' }).click();
  await apply('Model list');
  await add('Model map');
  await enter('Model map key 1', 'primary');
  await choose('Model map Object 1', 'Second Model');
  await add('Model map');
  await enter('Model map key 2', 'primary');
  await choose('Model map Object 2', 'First Model');
  await page.getByText('Map keys must be unique.', { exact: true }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Apply Model map', exact: true }).isDisabled());
  await page.getByRole('button', { name: 'Remove Model map row 2', exact: true }).click();
  await apply('Model map');

  await choose('Reference Model', 'First Model');
  assert.ok(await page.getByRole('button', { name: 'Apply Reference', exact: true }).isDisabled());
  await choose('Reference Element', 'first-element');
  await apply('Reference');
  await add('Reference list');
  await choose('Reference list 1 Model', 'Second Model');
  await choose('Reference list 1 Element', 'second-element');
  await apply('Reference list');

  await add('Schedule');
  assert.ok(await page.getByRole('button', { name: 'Apply Schedule', exact: true }).isDisabled());
  await enter('Count row 1', '3');
  await page.getByRole('checkbox', { name: 'Included row 1' }).click();
  await apply('Schedule');
  await enter('legacyKey row 1', 'revised');
  await apply('Legacy table');
  assert.deepEqual(await readConfig(), { target: 'result', legacy: [{ legacyKey: 'existing' }] });
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });

  assert.deepEqual(await readConfig(), {
    target: 'result', length: 42, caption: 'From action', visible: true, mode: 'Exact', source: 'src/data.csv',
    list: ['second', 'first'], map: { primary: 'second' },
    element: { objectId: 'first', elementId: 'first-element' },
    selection: [{ objectId: 'second', elementId: 'second-element' }],
    table: [{ count: 3, included: true }], legacy: [{ legacyKey: 'revised' }],
  });
  await page.reload();
  await open();
  await page.getByText('Caption: From action; visible: true', { exact: true }).waitFor();
  assert.ok(await visible.isChecked());
  assert.equal(await page.getByLabel('Model list Object 1', { exact: true }).inputValue(), 'second');
  assert.equal(await page.getByLabel('Model map key 1', { exact: true }).inputValue(), 'primary');
  assert.equal(await page.getByLabel('Reference Element', { exact: true }).inputValue(), 'first-element');
  assert.equal(await page.getByLabel('Reference list 1 Element', { exact: true }).inputValue(), 'second-element');
  assert.equal(await page.getByLabel('Count row 1', { exact: true }).inputValue(), '3');
  assert.ok(await page.getByRole('checkbox', { name: 'Included row 1' }).isChecked());
  assert.equal(await page.getByLabel('legacyKey row 1', { exact: true }).inputValue(), 'revised');
  await page.getByRole('button', { name: 'Result Model', exact: true }).click();
  const result = page.getByRole('table', { name: 'Result Model Elements' });
  await result.getByRole('cell', { name: 'true', exact: true }).waitFor();
  assert.equal(await result.locator('input, textarea, select, [contenteditable="true"]').count(), 0);
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Verified Compute controls, validation, explicit Save, reopen and read-only Model results.');
} finally {
  await browser.close();
}
