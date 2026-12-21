import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { chromiumLaunchOptions } from './support/browser-launch.ts';
import { requireProject } from '../src/tools/project/objects/project.ts';

if (!process.argv[2]) throw new Error('Pass the local private project folder.');
const source = resolve(process.argv[2], 'src');
const project = requireProject(JSON.parse(await readFile(join(source, 'project.json'), 'utf8')));

async function* files(dir: string, parent = 'src'): AsyncGenerator<{ path: string; bytes: number[] }> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* files(path, parent + '/' + entry.name);
    else if (entry.isFile()) yield { path: parent + '/' + entry.name, bytes: [...await readFile(path)] };
  }
}

const browser = await chromium.launch(await chromiumLaunchOptions());
try {
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => Object.assign(window, {
    showDirectoryPicker: () => navigator.storage.getDirectory(),
  }));
  await page.goto('http://127.0.0.1:4387/');
  for await (const file of files(source)) {
    await page.evaluate(async ({ path, bytes }) => {
      let folder = await navigator.storage.getDirectory();
      const parts = path.split('/');
      const name = parts.pop();
      if (!name) throw new Error('Missing source filename.');
      for (const directory of parts) folder = await folder.getDirectoryHandle(directory, { create: true });
      const stream = await (await folder.getFileHandle(name, { create: true })).createWritable();
      await stream.write(Uint8Array.from(bytes));
      await stream.close();
    }, file);
  }

  await page.getByRole('button', { name: 'Open project' }).click();
  await page.getByRole('alertdialog', { name: 'Open project' }).getByRole('button', { name: 'Open and evaluate' }).click();
  await page.getByRole('status').filter({ hasText: 'Evaluated' }).waitFor({ timeout: 180_000 });
  await page.getByRole('heading', { name: project.name, exact: true }).waitFor();

  const model = project.objects.find(object => object.type === 'Model');
  const view = project.objects.find(object => object.type === 'View');
  const canvas = project.objects.find(object => object.type === 'Canvas');
  assert.ok(model && view && canvas);
  const explorer = page.getByRole('navigation', { name: 'Project' });
  await explorer.getByRole('button', { name: model.name, exact: true }).click();
  assert.ok(await page.getByRole('table', { name: model.name + ' Elements' }).locator('tbody tr').count());
  await explorer.getByRole('button', { name: view.name, exact: true }).first().click();
  await page.getByRole('button', { name: 'Activate View' }).click();
  await page.locator('canvas[aria-label="3D Viewer"]').waitFor();
  await explorer.getByRole('button', { name: canvas.name, exact: true }).last().click();
  await page.getByRole('button', { name: 'Activate Canvas' }).click();
  const sheet = page.locator('canvas[aria-label="Canvas preview"]');
  await sheet.waitFor({ timeout: 60_000 });
  assert.ok(await sheet.evaluate(element =>
    element instanceof HTMLCanvasElement && element.width > 300 && element.height > 300));
  assert.deepEqual(errors, []);
  console.log('Verified private project evaluation, native Model records, a saved View and a generated Canvas.');
} finally {
  await browser.close();
}
