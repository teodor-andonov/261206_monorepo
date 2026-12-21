import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { PDFDocument } from 'pdf-lib';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.ts';
import { chromiumLaunchOptions } from './support/browser-launch.ts';
import { requireProject } from '../src/tools/project/objects/project.ts';
import { deleteRhinoHandle } from '../src/tools/model/rhino-handles.ts';

declare global {
  interface Window {
    pickTestFolder(name: string): void;
  }
}

function record(value: unknown): Record<string, unknown> {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value));
  return Object.fromEntries(Object.entries(value));
}

function artifactPaths(value: unknown): string[] {
  assert.ok(Array.isArray(value) && value.every((path: unknown) => typeof path === 'string'));
  return value;
}

const browser = await chromium.launch(await chromiumLaunchOptions());
try {
  const offline = process.argv.includes('--offline');
  const url = process.argv.slice(2).find(argument => argument !== '--offline') ?? 'http://127.0.0.1:4387/';
  const context = await browser.newContext();
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let directory = 'blank';
    window.pickTestFolder = name => { directory = name; };
    Object.assign(window, { showDirectoryPicker: async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(directory, { create: true }) });
  });
  const startButton = page.getByRole('button', { name: 'New project', exact: true });
  let started = performance.now();
  await page.goto(url);
  await startButton.waitFor();
  const cold = performance.now() - started;
  if (offline) {
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 60_000 });
    const provisioned = performance.now() - started;
    await context.setOffline(true);
    started = performance.now();
    const response = await page.reload();
    assert.ok(response?.fromServiceWorker(), 'Offline navigation must come from the service worker.');
    await startButton.waitFor();
    console.log(`Startup (ms): cold ${Math.round(cold)}, provisioned ${Math.round(provisioned)}, offline reload ${Math.round(performance.now() - started)}.`);
  }
  const commands = page.getByRole('button', { name: 'Commands', exact: true });
  await commands.press('Enter');
  const commandDialog = page.getByRole('dialog', { name: 'Commands' });
  await commandDialog.waitFor();
  await commandDialog.getByLabel('Search commands').and(page.locator(':focus')).waitFor();
  await page.keyboard.press('Escape');
  await commandDialog.waitFor({ state: 'hidden' });
  await commands.and(page.locator(':focus')).waitFor();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('textbox', { name: 'Project name' }).fill('Blank project');
  await page.getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('heading', { name: 'Blank project' }).waitFor();
  await page.getByText('This project is empty.').waitFor();
  await page.getByRole('button', { name: 'Project properties', exact: true }).click();
  await page.getByLabel('Units', { exact: true }).selectOption('cm');
  await page.getByLabel('Up axis', { exact: true }).selectOption('Y');
  await page.getByRole('button', { name: 'Apply project properties' }).click();
  await page.getByText('cm · Y up', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Project properties', exact: true }).click();
  await page.getByRole('tab', { name: 'Source files' }).click();
  await page.getByRole('button', { name: 'project.json' }).click();
  await page.getByText('src/project.json', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Add Object' }).click();
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Empty records');
  await page.getByRole('button', { name: 'Register Object' }).click();
  await page.getByRole('button', { name: 'Object properties', exact: true }).click();
  await page.getByRole('button', { name: 'Manage Model groups', exact: true }).click();
  await page.getByLabel('New group name').fill('Geometry');
  await page.getByRole('button', { name: 'Create group', exact: true }).click();
  await page.getByLabel('New group name').fill('Records');
  await page.getByLabel('Parent for new group').selectOption({ label: 'Geometry' });
  await page.getByRole('button', { name: 'Create group', exact: true }).click();
  await page.getByLabel('Group name', { exact: true }).fill('Datasets');
  await page.getByRole('button', { name: 'Apply group changes' }).click();
  await page.getByLabel('Object group', { exact: true }).selectOption({ label: 'Geometry / Datasets' });
  await page.getByRole('button', { name: 'Apply Object properties' }).click();
  await page.getByRole('button', { name: 'Add Object' }).click();
  await page.getByLabel('Object type').selectOption('Compute');
  await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Generate records');
  await page.getByRole('button', { name: 'Register Object' }).click();
  await page.getByRole('group', { name: 'Outputs', exact: true }).getByLabel('Model', { exact: true })
    .selectOption({ label: 'Empty records' });
  await page.getByRole('status').filter({ hasText: 'Evaluated' }).waitFor();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });

  const blankManifest = requireProject(JSON.parse(await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('blank');
    const source = await root.getDirectoryHandle('src');
    return (await (await source.getFileHandle('project.json')).getFile()).text();
  })));
  assert.equal(blankManifest.units, 'cm');
  assert.equal(blankManifest.upAxis, 'Y');
  const group = blankManifest.groups?.Model?.find(group => group.name === 'Geometry')?.children?.[0];
  assert.equal(group?.name, 'Datasets');
  assert.equal(blankManifest.objects.find(object => object.name === 'Empty records')?.groupId, group?.id);

  const starter = await page.evaluate(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('blank');
    const source = await root.getDirectoryHandle('src');
    const file = await (await source.getFileHandle('generate-records.ts')).getFile();
    return file.text();
  });
  assert.match(starter, /import type .* from "archbook"/);
  await page.getByRole('button', { name: 'Open Compute source' }).click();
  const starterEditor = page.getByRole('textbox', { name: 'Source editor' });
  await starterEditor.fill(starter + '\nconst targets: ComputeContext["targets"] = 42;\n');
  const diagnostic = page.getByText(/^TypeScript:.*not assignable/);
  await diagnostic.waitFor({ timeout: 30_000 });
  await starterEditor.fill(starter);
  await diagnostic.waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Close source' }).click();

  await page.evaluate(() => window.pickTestFolder('facade'));
  await page.keyboard.press('Control+k');
  await page.getByLabel('Search commands').fill('Open demo');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Curved facade', exact: true }).click();
  await page.getByText('In memory', { exact: true }).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByLabel('Search commands').fill('Save demo to folder');
  await page.keyboard.press('Enter');
  await page.getByText('Demo saved to facade', { exact: true }).waitFor();
  await page.getByRole('status').filter({ hasText: 'Evaluated' }).waitFor({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Facade panels', exact: true }).click();
  const table = page.getByRole('table', { name: 'Facade panels Elements' });
  await table.getByText('panel-3-6', { exact: true }).waitFor();
  assert.equal(await table.locator('tbody tr').count(), 18);
  await page.getByRole('textbox', { name: 'Filter Elements' }).fill('panel-3-6');
  assert.equal(await table.locator('tbody tr').count(), 1);
  await page.getByRole('button', { name: 'Activate Model' }).click();
  const viewport = page.locator('canvas[aria-label="3D Viewer"]');
  await viewport.waitFor();
  await table.getByRole('button', { name: 'panel-3-6', exact: true }).click();
  assert.equal(await table.locator('tbody [data-state=selected]').count(), 1);
  await page.getByRole('textbox', { name: 'Filter Elements' }).clear();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  const bounds = await viewport.boundingBox();
  assert.ok(bounds);
  let picked = false;
  for (const [x, y] of [[0.5, 0.5], [0.5, 0.45], [0.45, 0.5], [0.55, 0.5]]) {
    await page.mouse.click(bounds.x + bounds.width * x, bounds.y + bounds.height * y);
    if (await table.locator('tbody [data-state=selected]').count()) {
      picked = true;
      break;
    }
  }
  assert.ok(picked, 'Picking visible geometry should select its Element row.');
  await page.getByRole('button', { name: 'Rhino boundaries', exact: true }).click();
  await page.getByText('Active representation · Facade panels').waitFor();
  await page.getByRole('button', { name: 'Facade perspective', exact: true }).click();
  await page.getByRole('button', { name: 'Activate View' }).click();
  await page.getByRole('button', { name: 'Capture camera' }).click();
  await page.getByText('Saved View settings', { exact: true }).click();
  const targetY = page.getByRole('spinbutton', { name: 'Target Y' });
  const originalTargetY = await targetY.inputValue();
  await targetY.clear();
  await page.getByRole('button', { name: 'Apply camera' }).click();
  await page.getByRole('alert').filter({ hasText: 'Invalid View camera.' }).waitFor();
  await targetY.fill(originalTargetY);
  await page.getByRole('spinbutton', { name: 'Target X' }).fill('25');
  await page.getByRole('button', { name: 'Apply camera' }).click();
  await page.getByRole('spinbutton', { name: 'Default opacity' }).fill('0.75');
  await page.getByRole('spinbutton', { name: 'Default opacity' }).press('Tab');
  const viewPanels = page.getByRole('group', { name: 'Facade panels', exact: true });
  await viewPanels.getByLabel('Material property').selectOption('planarityColor');
  const visibleTemporarily = viewPanels.getByRole('checkbox', { name: 'Show temporarily' });
  assert.ok(await visibleTemporarily.isChecked());
  await visibleTemporarily.press('Space');
  assert.equal(await visibleTemporarily.isChecked(), false);
  await visibleTemporarily.press('Space');
  assert.ok(await visibleTemporarily.isChecked());
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  await page.getByRole('button', { name: 'Panel rationalisation', exact: true }).click();
  await page.getByRole('button', { name: 'Activate Canvas' }).click();
  await page.locator('canvas[aria-label="Canvas preview"]').waitFor();
  assert.equal(await page.locator('canvas[aria-label="Canvas preview"]').evaluate(canvas =>
    canvas instanceof HTMLCanvasElement ? canvas.width : undefined), 1587);
  await page.getByRole('button', { name: 'Close representation' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  const background = () => page.locator('html').evaluate(html => getComputedStyle(html).getPropertyValue('--background'));
  const lightBackground = await background();
  await page.getByRole('button', { name: 'Dark theme' }).click();
  assert.equal(await page.locator('html').evaluate(html => html.classList.contains('dark')), true);
  assert.notEqual(await background(), lightBackground);
  await page.getByRole('button', { name: 'Light theme' }).click();
  assert.equal(await background(), lightBackground);
  await page.setViewportSize({ width: 420, height: 840 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

  const filename = randomUUID() + '.json';
  await page.evaluate(async filename => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('facade');
    const agents = await root.getDirectoryHandle('.agents', { create: true });
    const requests = await agents.getDirectoryHandle('requests', { create: true });
    const stream = await (await requests.getFileHandle(filename, { create: true })).createWritable();
    await stream.write(JSON.stringify({ schemaVersion: 1, operations: [
      { command: 'object.inspect', objectId: 'panels' },
      { command: 'compute.evaluate', computeId: 'grid' },
      { command: 'object.export', objectId: 'panels', format: 'step' },
      { command: 'object.export', objectId: 'boundaries', format: '3dm' },
      { command: 'object.export', objectId: 'rationalisation', format: 'pdf', dpi: 96 },
      { command: 'object.export', objectId: 'schedule', format: 'png', dpi: 96 },
    ] }));
    await stream.close();
  }, filename);
  async function readResult() {
    return page.evaluate(async (filename): Promise<string | null> => {
      try {
        const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('facade');
        const agents = await root.getDirectoryHandle('.agents');
        const results = await agents.getDirectoryHandle('results');
        return (await (await results.getFileHandle(filename)).getFile()).text();
      } catch (error) {
        if (error instanceof DOMException && error.name === 'NotFoundError') return null;
        throw error;
      }
    }, filename);
  }
  const deadline = Date.now() + 20_000;
  let result: Record<string, unknown> | undefined;
  do {
    const json = await readResult();
    if (json !== null) {
      const candidate = record(JSON.parse(json));
      if (candidate.status !== 'running') {
        result = candidate;
        break;
      }
    }
    await page.waitForTimeout(200);
  } while (Date.now() < deadline);
  assert.ok(result, 'File request did not complete.');
  assert.equal(result.status, 'succeeded', JSON.stringify(result.error));
  assert.ok(Array.isArray(result.results));
  const [inspection, evaluation, stepExport, rhinoExport, pdfExport, pngExport] = result.results.map(record);
  assert.equal(inspection.elementCount, 18);
  assert.ok(Array.isArray(evaluation.stages));
  assert.equal(record(record(evaluation.stages[0]).stage).state, 'current');
  assert.ok(artifactPaths(stepExport.artifacts).some(path => path.endsWith('.step')));
  assert.ok(artifactPaths(rhinoExport.artifacts).some(path => path.endsWith('.3dm')));
  assert.ok(artifactPaths(pdfExport.artifacts).some(path => path.endsWith('.pdf')));
  assert.ok(artifactPaths(pngExport.artifacts).some(path => path.endsWith('.png')));

  async function artifact(path: unknown) {
    assert.ok(typeof path === 'string', 'Expected an artifact path.');
    return page.evaluate(async path => {
      const [directory, name] = path.split('/');
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('facade');
      const folder = await root.getDirectoryHandle(directory);
      const file = await (await folder.getFileHandle(name)).getFile();
      return [...new Uint8Array(await file.arrayBuffer())];
    }, path).then(bytes => Uint8Array.from(bytes));
  }

  const { cad } = await modelEngine('smlib');
  const step = new TextDecoder().decode(await artifact(stepExport.path));
  cad.scope(() => {
    const { bodies } = cad.fromStepModel(step, { strict: true });
    assert.equal(bodies.length, 18);
    assert.ok(bodies.every(body => body instanceof cad.Part && body.isValid() && body.volume > 0));
  });
  const sidecar = record(JSON.parse(new TextDecoder().decode(await artifact(artifactPaths(stepExport.artifacts)[1]))));
  assert.ok(Array.isArray(sidecar.objects));
  assert.equal(sidecar.objects.length, 18);
  assert.equal(record(sidecar.objects[0]).elementId, 'panel-1-1');
  const rhino = await rhinoModule();
  const rhinoDocument = rhino.File3dm.fromByteArray(await artifact(rhinoExport.path));
  assert.ok(rhinoDocument);
  const curves = rhinoDocument.objects;
  try { assert.equal(curves.count, 2); }
  finally { deleteRhinoHandle(curves); deleteRhinoHandle(rhinoDocument); }
  const pdf = await PDFDocument.load(await artifact(pdfExport.path));
  assert.equal(pdf.getPageCount(), 1);
  assert.ok(Math.abs(pdf.getPage(0).getWidth() * 25.4 / 72 - 420) < 0.001);
  assert.deepEqual([...(await artifact(pngExport.path)).slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);

  async function sourceFile(path: string, replacement?: string) {
    return page.evaluate(async ({ path, replacement }) => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('facade');
      const src = await root.getDirectoryHandle('src');
      const handle = await src.getFileHandle(path);
      if (replacement !== undefined) {
        const stream = await handle.createWritable();
        await stream.write(replacement);
        await stream.close();
      }
      return (await handle.getFile()).text();
    }, { path, replacement });
  }
  const savedView = requireProject(JSON.parse(await sourceFile('project.json'))).objects.find(object => object.name === 'Facade perspective');
  assert.ok(savedView?.type === 'View');
  assert.equal(savedView.view.camera?.target?.[0], 25);
  assert.equal(savedView.view.rendering?.defaultOpacity, 0.75);

  await page.getByRole('button', { name: 'Subdivide ruled surface', exact: true }).first().click();
  await page.getByRole('spinbutton', { name: 'Bays', exact: true }).fill('5');
  await page.getByRole('spinbutton', { name: 'Bays', exact: true }).press('Tab');
  await page.getByRole('button', { name: 'Facade panels', exact: true }).click();
  await page.getByText('Model · 15 Elements', { exact: true }).waitFor();
  const bays = async () => {
    const project = requireProject(JSON.parse(await sourceFile('project.json')));
    const grid = project.objects.find(object => object.id === 'grid');
    assert.ok(grid?.type === 'Compute');
    return grid.config.bays;
  };
  assert.equal(await bays(), 6);
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  assert.equal(await bays(), 5);

  await page.getByRole('button', { name: 'Subdivide ruled surface', exact: true }).first().click();
  await page.getByRole('button', { name: 'Open Compute source' }).click();
  const original = await sourceFile('grid.ts');
  const editor = page.getByRole('textbox', { name: 'Source editor' });
  await editor.fill('export function run( {');
  await page.getByRole('button', { name: 'Close source' }).click();
  await page.getByRole('button', { name: 'Facade panels', exact: true }).click();
  await page.getByText('Model · 15 Elements · Last available results', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Subdivide ruled surface', exact: true }).first().click();
  await page.getByRole('button', { name: 'Open Compute source' }).click();
  const external = original + '\n// External edit\n';
  await sourceFile('grid.ts', external);
  await page.getByRole('button', { name: 'Save source' }).click();
  await page.getByRole('alert').filter({ hasText: /changed.*disk/i }).first().waitFor();
  assert.equal(await sourceFile('grid.ts'), external);
  await page.getByRole('button', { name: 'Reload source' }).click();
  const reload = page.getByRole('alertdialog').filter({ has: page.getByRole('button', { name: 'Discard and reload' }) });
  await reload.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor();
  await page.getByRole('button', { name: 'Reload source' }).click();
  await reload.getByRole('button', { name: 'Discard and reload' }).click();
  await page.getByRole('button', { name: 'Save changes' }).waitFor({ state: 'hidden' });
  async function reopen(folder: string) {
    await page.evaluate(name => window.pickTestFolder(name), folder);
    await page.getByRole('button', { name: 'Open project' }).click();
    await page.getByRole('alertdialog', { name: 'Open project' }).getByRole('button', { name: 'Open and evaluate' }).click();
  }
  await reopen('blank');
  await page.getByRole('heading', { name: 'Blank project' }).waitFor();
  await page.getByText('cm · Y up', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Datasets', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Empty records', exact: true }).click();
  await page.getByRole('button', { name: 'Object properties', exact: true }).click();
  await page.getByLabel('Object group', { exact: true })
    .locator('option:checked').filter({ hasText: 'Geometry / Datasets' }).waitFor({ state: 'attached' });
  await page.getByRole('navigation', { name: 'Project' }).getByRole('button', { name: 'Generate records', exact: true }).click();
  await page.getByRole('group', { name: 'Outputs', exact: true }).getByLabel('Model', { exact: true })
    .locator('option:checked').filter({ hasText: 'Empty records' }).waitFor({ state: 'attached' });
  await reopen('facade');
  await page.getByRole('button', { name: 'Facade perspective', exact: true }).click();
  await page.getByRole('button', { name: 'Activate View' }).click();
  await page.getByRole('button', { name: 'Saved View settings', exact: true }).click();
  assert.equal(await page.getByRole('spinbutton', { name: 'Target X' }).inputValue(), '25');
  assert.equal(await page.getByRole('spinbutton', { name: 'Default opacity' }).inputValue(), '0.75');
  assert.deepEqual(errors, []);
  console.log(`Verified blank-project authoring, CAD and drawing readback, curved-facade drafts and file requests${offline ? ' offline' : ''}.`);
} finally {
  await browser.close();
}
