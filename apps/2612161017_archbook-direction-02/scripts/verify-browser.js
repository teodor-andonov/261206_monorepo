import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';
import { chromiumLaunchOptions } from './support/browser-launch.js';
import { PDFDocument } from 'pdf-lib';
import { modelEngine, rhinoModule } from '../src/tools/model/engines.js';

// One supported workflow. The old --explorer flag remains an alias for
// existing invocations; removed modes fail explicitly rather than silently.
const args = process.argv.slice(2);
const obsolete = args.find(arg=>arg.startsWith('--') && arg !== '--explorer');
if (obsolete) throw new Error('Removed browser verification mode: ' + obsolete + '. Run npm run verify:browser.');
const browser = await chromium.launch(await chromiumLaunchOptions());
async function verify() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.nativeFolderPickerAvailable = typeof window.showDirectoryPicker === 'function';
    window.showDirectoryPicker = async () => navigator.storage.getDirectory();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error));
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('THREE.')) errors.push(message.text());
  });
  await page.goto(args.find((arg) => !arg.startsWith('--')) ?? 'http://127.0.0.1:4387/');
  assert.equal(await page.evaluate(() => window.nativeFolderPickerAvailable), true);
  const popup = page.locator('#popup');
  const status = page.locator('#status');
  async function command(name) {
    await page.locator('#show-commands').click();
    await popup.getByRole('button', { name, exact: true }).first().click();
  }
  async function waitStatus(pattern) {
    try {
      await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#status').textContent ?? ''), pattern.source, { timeout: 60000 });
    } catch (error) {
      throw new Error('Expected status ' + pattern + ', received: ' + await status.textContent(), { cause: error });
    }
  }
  async function projectFile(path, overwrite, create = false) {
    return page.evaluate(async ({ path, overwrite, create }) => {
      let folder = await navigator.storage.getDirectory();
      const parts = path.split('/');
      const name = parts.pop();
      for (const part of parts) folder = await folder.getDirectoryHandle(part, { create });
      const handle = await folder.getFileHandle(name, { create });
      if (overwrite !== undefined) {
        const stream = await handle.createWritable();
        await stream.write(overwrite);
        await stream.close();
      }
      return (await handle.getFile()).text();
    }, { path, overwrite, create });
  }
  async function verifyGuidance(directory = null) {
    const files = await page.evaluate(async (directory) => {
      const root = await navigator.storage.getDirectory();
      const project = directory ? await root.getDirectoryHandle(directory) : root;
      async function read(name) {
        return (await (await project.getFileHandle(name)).getFile()).text();
      }
      const agents = await project.getDirectoryHandle('.agents').catch((error) => {
        if (error.name !== 'NotFoundError') throw error;
      });
      const hasSkills = agents && await agents.getDirectoryHandle('skills').then(() => true, (error) => {
        if (error.name !== 'NotFoundError') throw error;
        return false;
      });
      return { guidance: await read('AGENTS.md'), ignores: await read('.gitignore'), hasSkills };
    }, directory);
    assert.match(files.guidance, /docs\/ARCHBOOK\.md.*current local Archbook checkout.*GitHub/);
    assert(!files.hasSkills);
    const rules = files.ignores.split(/\r?\n/);
    for (const folder of ['requests', 'results', 'work']) assert(rules.includes('/.agents/' + folder + '/'));
  }
  let requestFolder;
  async function submit(operations, id = crypto.randomUUID()) {
    await page.evaluate(async ({ operations, id, requestFolder }) => {
      let root = await navigator.storage.getDirectory();
      if (requestFolder) root = await root.getDirectoryHandle(requestFolder);
      const archbook = await root.getDirectoryHandle('.agents', { create: true });
      const requests = await archbook.getDirectoryHandle('requests', { create: true });
      const file = await requests.getFileHandle(id + '.json', { create: true });
      const stream = await file.createWritable();
      await stream.write(JSON.stringify({ schemaVersion: 1, operations }));
      await stream.close();
    }, { operations, id, requestFolder });
    return id;
  }
  async function requestResult(id) {
    const path = (requestFolder ? requestFolder + '/' : '') + '.agents/results/' + id + '.json';
    const deadline = performance.now() + 90000;
    while (performance.now() < deadline) {
      const result = await projectFile(path).then(JSON.parse, () => null).catch((error) => {
        if (!(error instanceof SyntaxError)) throw error;
        return null;
      });
      if (result && result.status !== 'running') return result;
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new Error('Timed out waiting for ' + path + '. Status: ' + await status.textContent());
  }
  const fixture = fileURLToPath(new URL('../tests/fixtures/legacy-canopy/', import.meta.url));
  const entries = await readdir(fixture, { recursive: true, withFileTypes: true });
  const files = await Promise.all(entries.filter(entry => entry.isFile()).map(async entry => {
    const path = join(entry.parentPath, entry.name);
    return { parts: relative(fixture, path).split(/[/\\]/), data: (await readFile(path)).toString('base64') };
  }));
  await page.evaluate(async files => {
    const root = await navigator.storage.getDirectory();
    for (const { parts, data } of files) {
      let folder = root;
      for (const name of parts.slice(0, -1)) folder = await folder.getDirectoryHandle(name, { create: true });
      const file = await folder.getFileHandle(parts.at(-1), { create: true });
      const stream = await file.createWritable();
      await stream.write(Uint8Array.fromBase64(data));
      await stream.close();
    }
  }, files);
  await command('Open project folder');
  await waitStatus(/Opened Canopy Study/);
  await command('Update Archbook project guidance');
  await waitStatus(/Updated Archbook project guidance/);
  await verifyGuidance();
  await projectFile('models/canopy/properties.json', JSON.stringify({
    'support-2': { reviewTag: ['explorer-smoke'], reviewLength: 12.345678901,
      reviewLinks: [{ related: { $ref: 'canopy/support-1' }, missing: { $ref: 'canopy/missing' } }] },
  }), true);
  const result = await requestResult(await submit([{ command: 'model.rebuild', modelId: 'canopy' }]));
  assert.equal(result.status, 'succeeded', JSON.stringify(result.error));
  const denied = await requestResult(await submit([{command:'selection.clear'}]));
  assert.equal(denied.status,'failed');
  assert.match(denied.error.message,/Unknown request command/);
  const invalid = await requestResult(await submit([{command:'project.inspect'}, {command:'model.export',modelId:'canopy',format:'invalid'}]));
  assert.equal(invalid.status,'failed');
  assert.equal(invalid.error.operationIndex,1);
  assert.deepEqual(invalid.results,[]);
  const inspected = await requestResult(await submit([{command:'project.inspect'}, {command:'model.inspect',modelId:'canopy',limit:1}]));
  assert.equal(inspected.status,'succeeded');
  assert.equal(inspected.results[1].records.length,1);
  await command('Open Browser');
  await command('Open Inspector');
  const explorer = page.locator('[data-panel=project]');
  const inspector = page.locator('[data-panel=inspector]');
  const sourceEditor = inspector.getByRole('textbox', { name: 'Source editor' });
  const save = inspector.getByRole('button', { name: 'Save', exact: true });
  const editorText = () => sourceEditor.locator('.cm-line').evaluateAll(lines => lines.map(line => {
    const copy = line.cloneNode(true);
    copy.querySelectorAll('.cm-json-reference').forEach(button => button.remove());
    return copy.textContent;
  }).join('\n'));
  async function replaceEditor(text) {
    await sourceEditor.focus();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await page.keyboard.insertText(text);
  }
  const descriptorPath = 'models/canopy/model.json';
  const modelSource = JSON.parse(await projectFile(descriptorPath));
  await command('Open source file');
  await page.locator('.form-dialog select').selectOption(descriptorPath);
  await page.locator('.form-dialog').getByRole('button', { name: 'Open', exact: true }).click();
  await inspector.locator('.source-heading').getByText(descriptorPath, { exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await editorText()), modelSource);
  await replaceEditor(JSON.stringify({ ...modelSource, name: 'Canopy edited' }, null, 2));
  await page.keyboard.press('ControlOrMeta+s');
  await page.waitForFunction(async path => {
    let folder = await navigator.storage.getDirectory();
    const parts = path.split('/');
    const name = parts.pop();
    for (const part of parts) folder = await folder.getDirectoryHandle(part);
    return JSON.parse(await (await (await folder.getFileHandle(name)).getFile()).text()).name === 'Canopy edited';
  }, descriptorPath);
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await replaceEditor('!');
  await inspector.locator('.save-status').getByText('Unsaved', { exact:true }).waitFor();
  await inspector.getByRole('button', { name: 'Reload', exact: true }).click();
  await page.locator('.form-dialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await sourceEditor.getByText('"Canopy edited"', { exact: true }).waitFor();
  const search = explorer.getByLabel('Search Explorer', { exact: true });
  await explorer.getByLabel('Filter by', { exact: true }).selectOption(JSON.stringify(['reviewTag']));
  await explorer.getByLabel('Group by', { exact: true }).selectOption(JSON.stringify(['reviewTag']));
  await search.fill('explorer-smoke');
  const support = explorer.locator('[data-virtual=object]').filter({ hasText: /^support-2$/ });
  await support.click();
  await inspector.locator('.source-heading').filter({ hasText: 'support-2' }).waitFor();
  assert.equal(await explorer.locator('[data-virtual=object].selected').count(), 1);
  await inspector.getByRole('button', { name: 'Collapse all', exact: true }).click();
  await inspector.locator('.cm-foldPlaceholder').first().waitFor();
  await inspector.getByRole('button', { name: 'Expand all', exact: true }).click();
  assert.equal(await inspector.locator('.cm-foldPlaceholder').count(), 0);
  await inspector.getByRole('button', { name: 'unresolved-reference: canopy/missing', exact: true }).click();
  await inspector.locator('.inspector-error').filter({ hasText: 'unresolved-reference' }).waitFor();
  await inspector.getByRole('button', { name: 'Follow canopy/support-1', exact: true }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'support-1' }).waitFor();
  await inspector.getByRole('button', { name: 'Previous selection', exact: true }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'support-2' }).waitFor();
  await inspector.getByRole('button', { name: 'Follow file:./supports.js', exact: true }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'models/canopy/supports.js' }).waitFor();
  await sourceEditor.getByText('export', { exact: true }).first().waitFor();
  await inspector.getByRole('button', { name: 'Previous selection', exact: true }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'support-2' }).waitFor();
  await inspector.locator('.cm-json-generated').filter({ hasText: '"id"' }).waitFor();
  await inspector.locator('.cm-json-authored').filter({ hasText: '"reviewLength"' }).waitFor();
  const storedProperties = JSON.parse(await projectFile('models/canopy/properties.json'));
  assert.equal(storedProperties['support-2'].reviewLength, 12.345678901);
  const original = JSON.parse(await editorText());
  assert.equal(original.reviewLength, 12.345678901);
  await replaceEditor('!');
  await inspector.locator('.save-status').getByText('Unsaved', { exact:true }).waitFor();
  await command('Clear selection');
  await support.click();
  await sourceEditor.waitFor();
  assert.equal(await editorText(),'!');
  await command('Close project');
  await page.locator('.form-dialog').getByRole('heading').filter({hasText:'Unsaved changes before closing the project'}).waitFor();
  await page.locator('.form-dialog').getByRole('button',{name:'Cancel',exact:true}).click();
  await save.click();
  await inspector.locator('.save-status').filter({hasText:/JSON|Unexpected|property|position|end/i}).waitFor();
  assert.equal(await editorText(),'!');
  const illegal = structuredClone(original);
  illegal.id = 'wrong-id';
  await replaceEditor(JSON.stringify(illegal));
  await save.click();
  await inspector.locator('.save-status').filter({hasText:'read-only'}).waitFor();
  assert.equal(JSON.parse(await editorText()).id,'wrong-id');
  const legal=structuredClone(original);
  legal.reviewNote='Checked in Inspector';
  await replaceEditor(JSON.stringify(legal, null, 2));
  await save.click();
  await page.waitForFunction(async () => {
    let folder=await navigator.storage.getDirectory();
    folder=await folder.getDirectoryHandle('models');
    folder=await folder.getDirectoryHandle('canopy');
    const file=await (await folder.getFileHandle('properties.json')).getFile();
    return JSON.parse(await file.text())['support-2'].reviewNote==='Checked in Inspector';
  });
  await sourceEditor.getByText('"Checked in Inspector"', { exact: true }).waitFor();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  assert.deepEqual(JSON.parse(await editorText()), legal);
  await replaceEditor('!');
  await inspector.getByRole('button',{name:'Discard changes',exact:true}).click();
  await page.locator('.form-dialog').getByRole('button',{name:'Discard',exact:true}).click();
  await sourceEditor.getByText('"Checked in Inspector"', { exact: true }).waitFor();
  assert.deepEqual(JSON.parse(await editorText()), legal);
  await command('Clear selection');
  await explorer.locator('[data-virtual=object].selected').waitFor({ state: 'detached' });
  await support.click();
  await inspector.locator('.source-heading').filter({ hasText: 'support-2' }).waitFor();
  assert.equal(await explorer.locator('[data-virtual=object].selected').count(), 1);
  await search.fill('');
  await explorer.getByLabel('Filter by', { exact: true }).selectOption('');
  await search.fill('page-study');
  await explorer.locator('[data-virtual=canvas-item]').filter({ hasText: 'Canopy overview · view' }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'Canopy overview' }).waitFor();
  await command('Open Model');
  await command('Open Canvas');
  const canvas = page.locator('[data-panel=canvas]');
  const canvasTools = canvas.locator(':scope > .toolbar');
  await canvasTools.getByRole('button', { name: 'Open saved Canvas', exact: true }).click();
  await page.locator('.form-dialog select').selectOption('frame-analysis');
  await page.getByRole('button', { name: 'Open', exact: true }).click();
  await canvas.getByRole('button', { name: 'Rail summary', exact: true }).waitFor({ timeout: 90000 });
  await search.fill('Analysis title');
  await explorer.locator('[data-virtual=canvas-item]').filter({ hasText: 'Analysis title · element' }).click();
  await inspector.locator('.source-heading').filter({ hasText: 'Analysis title' }).waitFor();
  await search.fill('Clearance');
  const generated = explorer.locator('[data-virtual=canvas-item]').filter({ hasText: /^Clearance · generated$/ });
  await generated.click();
  await inspector.getByText('Generated Canvas result · read-only').waitFor();
  await sourceEditor.getByText('"10 mm clearance"', { exact: true }).waitFor();
  const analysisPath = 'canvases/frame-analysis/canvas.json';
  const saved = JSON.parse(await projectFile(analysisPath));
  saved.computation.parameters.clearance = 18;
  // Exercise tied Views and authored/generated layers in the real renderer.
  const tie = {id:'tie-swatch',name:'Tie swatch',type:'rectangle',x:10,y:132,width:190,height:22,color:'#ff00ff',zIndex:4};
  saved.views[0].zIndex=4;
  saved.elements.push(tie);
  await projectFile(analysisPath, JSON.stringify(saved));
  await sourceEditor.getByText('"18 mm clearance"', { exact: true }).waitFor({ timeout: 90000 });
  const exported = await requestResult(await submit([{ command: 'canvas.export', canvasId: 'frame-analysis', format: 'png', dpi: 25 }]));
  assert.equal(exported.status, 'succeeded', JSON.stringify(exported.error));
  await canvas.locator('[data-layer-key="authored/tie-swatch"]').waitFor();
  const order=await canvas.locator('[data-layer-key]').evaluateAll(items=>items.map(item=>[item.dataset.layerKey,Number(item.style.zIndex)]).sort((a,b)=>a[1]-b[1]).map(([key])=>key));
  assert(order.indexOf('view/'+saved.views[0].id)<order.indexOf('authored/tie-swatch'));
  assert(order.indexOf('authored/tie-swatch')<order.indexOf('generated/rail-summary'));
  // Sample an opaque background point in both rendered group and exported PNG.
  const group=canvas.locator('[data-layer-key="generated/rail-summary"] canvas');
  const screenPixel=await group.evaluate(el=>Array.from(el.getContext('2d').getImageData(Math.floor(el.width*.97),Math.floor(el.height*.92),1,1).data));
  const output=exported.results[0].path;
  assert.equal(output,'exports/canvas-frame-analysis.png');
  assert.deepEqual(exported.results[0].artifacts,[output]);
  const exportPixel=await page.evaluate(async path=>{
    let folder=await navigator.storage.getDirectory();
    const names=path.split('/');const filename=names.pop();
    for(const name of names) folder=await folder.getDirectoryHandle(name);
    const file=await (await folder.getFileHandle(filename)).getFile();
    const img=await createImageBitmap(file);
    const raster=document.createElement('canvas');raster.width=img.width;raster.height=img.height;
    const ctx=raster.getContext('2d');ctx.drawImage(img,0,0);
    const pixel=Array.from(ctx.getImageData(Math.floor((10+190*.97)*img.width/210),Math.floor((132+22*.92)*img.height/160),1,1).data);
    img.close();return pixel;
  },output);
  assert.deepEqual(screenPixel,[236,231,223,255]);
  assert.deepEqual(exportPixel,screenPixel);
  const pdf = await requestResult(await submit([{command:'canvas.export',canvasId:'frame-analysis',format:'pdf',dpi:25}]));
  assert.equal(pdf.status,'succeeded',JSON.stringify(pdf.error));
  assert.deepEqual(pdf.results[0].artifacts,['exports/canvas-frame-analysis.pdf']);
  const pdfBytes=await page.evaluate(async path=>{
    let folder=await navigator.storage.getDirectory();
    const names=path.split('/'),filename=names.pop();
    for(const name of names) folder=await folder.getDirectoryHandle(name);
    const file=await (await folder.getFileHandle(filename)).getFile();
    return Array.from(new Uint8Array(await file.arrayBuffer()));
  },pdf.results[0].path);
  const document=await PDFDocument.load(Uint8Array.from(pdfBytes));
  assert.equal(document.getPageCount(),1);
  assert(Math.abs(document.getPage(0).getWidth()-210*72/25.4)<0.01);
  assert(Math.abs(document.getPage(0).getHeight()-160*72/25.4)<0.01);

  const savedCanvas = await projectFile(analysisPath);
  await search.fill('canopy');
  const model = explorer.locator('[data-path="models/canopy"]');
  await model.click();
  await inspector.locator('.source-heading').getByText(descriptorPath, { exact: true }).waitFor();
  const savedModel = await projectFile(descriptorPath);
  await replaceEditor(savedModel.replace('Canopy edited', 'Canopy draft'));
  await canvasTools.getByRole('button', { name: 'Add View', exact: true }).click();
  const canvasDiscard = canvasTools.getByRole('button', { name: 'Discard changes', exact: true });
  await canvasDiscard.click();
  await page.locator('.form-dialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await canvas.locator('.save-status').waitFor({ state: 'hidden' });
  assert.equal(await projectFile(analysisPath), savedCanvas);
  assert.equal(await canvas.locator('.canvas-view').count(), JSON.parse(savedCanvas).views.length);
  await model.click();
  await sourceEditor.getByText('"Canopy draft"', { exact: true }).waitFor();
  await inspector.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await page.locator('.form-dialog').getByRole('button', { name: 'Discard', exact: true }).click();
  await sourceEditor.getByText('"Canopy edited"', { exact: true }).waitFor();
  assert.equal(await projectFile(descriptorPath), savedModel);

  const modelPanel = page.locator('[data-panel=viewer]');
  const modelSummary = modelPanel.locator('.viewer-object-count');
  await model.dblclick();
  await page.locator('.dock-stack.focused [data-panel=viewer]').waitFor();
  const isolatedCount = Number.parseInt(await modelSummary.textContent(), 10);
  assert(isolatedCount > 0);
  assert.equal(await projectFile(descriptorPath), savedModel);
  await modelPanel.getByRole('button', { name: 'Show all objects', exact: true }).click();
  assert(Number.parseInt(await modelSummary.textContent(), 10) > isolatedCount);

  await command('Open Console');
  const consolePanel = page.locator('[data-panel=console]');
  const wrap = consolePanel.getByRole('button', { name: 'Word wrap', exact: true });
  const whiteSpace = () => consolePanel.locator('.log').first().evaluate(node => getComputedStyle(node).whiteSpace);
  assert.equal(await whiteSpace(), 'pre-wrap');
  await wrap.click();
  assert.equal(await wrap.getAttribute('aria-pressed'), 'false');
  assert.equal(await whiteSpace(), 'pre');
  await wrap.click();
  assert.equal(await whiteSpace(), 'pre-wrap');
  const consoleTab = page.getByRole('tab', { name: 'Console', exact: true });
  const browserTab = page.getByRole('tab', { name: 'Browser', exact: true });
  await consoleTab.dragTo(browserTab);
  assert.equal(await consoleTab.evaluate(node => node.closest('.dock-stack').dataset.stack),
    await browserTab.evaluate(node => node.closest('.dock-stack').dataset.stack));
  await command('Open Console');
  assert.equal(await consoleTab.count(), 1);
  await command('Open Commands');
  const dockedCommands = page.locator('[data-panel=commands]');
  await dockedCommands.getByLabel('Search commands', { exact: true }).fill('Open Console');
  await dockedCommands.getByRole('button', { name: 'Open Console', exact: true }).click();
  await consolePanel.waitFor();
  await command('Open Browser');

  await page.getByRole('button', { name: 'Edit header toolbar', exact: true }).click();
  const editor = page.locator('.header-toolbar-editor');
  assert.equal(await editor.getByLabel('Add command', { exact: true }).locator('option[value^="canvas."]').count(), 0);
  await editor.getByLabel('Add command', { exact: true }).selectOption('model.rebuild');
  await editor.getByRole('button', { name: 'Add selected command' }).click();
  await editor.getByRole('button', { name: 'Move up Rebuild active model' }).click();
  await editor.getByRole('button', { name: 'Move up Rebuild active model' }).click();
  await editor.getByRole('button', { name: 'Remove Create project folder' }).click();
  await editor.getByRole('button', { name: 'Save toolbar' }).click();
  const pins = () => page.locator('#workspace-actions [data-command]').evaluateAll(items=>items.map(item=>item.dataset.command));
  assert.deepEqual(await pins(), ['model.rebuild','project.open']);
  await command('Close project');
  await command('Open project folder');
  await waitStatus(/Opened Canopy Study/);
  assert.deepEqual(await pins(), ['model.rebuild','project.open']);
  assert.deepEqual(JSON.parse(await projectFile('workspace.json')).headerCommands, ['model.rebuild','project.open']);
  assert.equal(await consoleTab.count(), 1);
  const commandsTab = page.getByRole('tab', { name: 'Commands', exact: true });
  assert.equal(await commandsTab.count(), 1);
  await consoleTab.hover();
  await page.getByRole('button', { name: 'Close Console', exact: true }).click();
  await commandsTab.hover();
  await page.getByRole('button', { name: 'Close Commands', exact: true }).click();
  // A reopened Project has no accepted native work. Requests must not export
  // old artifacts as though their Runtime were still ready.
  const stale=await requestResult(await submit([{command:'model.export',modelId:'canopy',format:'step'}]));
  assert.equal(stale.status,'failed');
  assert.match(stale.error.message,/Rebuild/);
  const rebuilt=await requestResult(await submit([{command:'model.rebuild',modelId:'canopy'}]));
  assert.equal(rebuilt.status,'succeeded',JSON.stringify(rebuilt.error));
  const step=await requestResult(await submit([{command:'model.export',modelId:'canopy',format:'step'}]));
  assert.equal(step.status,'succeeded',JSON.stringify(step.error));
  const { path: stepPath, artifacts }=step.results[0];
  assert.deepEqual(artifacts,['exports/model-canopy.step','exports/model-canopy.objects.json']);
  assert.equal(stepPath,artifacts[0]);
  const sidecar=JSON.parse(await projectFile(artifacts[1]));
  assert.equal(sidecar.geometrySha256,createHash('sha256').update(await projectFile(stepPath)).digest('hex'));
  const exportedSupport = sidecar.objects.find(({ record }) => record.id === 'support-2').record;
  assert.equal(exportedSupport.reviewLength, original.reviewLength);
  assert.equal(exportedSupport.reviewNote, legal.reviewNote);
  const native=await requestResult(await submit([{command:'model.export',modelId:'canopy',format:'3dm'}]));
  assert.equal(native.status,'succeeded',JSON.stringify(native.error));
  assert.deepEqual(native.results[0].artifacts,['exports/model-canopy.3dm']);
  assert(native.results[0].exportedCount>0);
  console.log('Chromium verified Explorer, CodeMirror editing and drafts, Canvas PNG/PDF, toolbar persistence, file requests and STEP/3DM exchange.');

  async function chooseTestFolder(folder) {
    requestFolder = folder;
    await page.evaluate(name => {
      window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(name, { create: true });
    }, folder);
  }
  await chooseTestFolder('new-project');
  await command('Create project folder');
  const form = page.locator('.form-dialog');
  await form.getByLabel('Name', { exact: true }).fill('New facade project');
  await form.getByRole('button', { name: 'Create', exact: true }).click();
  await waitStatus(/Opened New facade project/);
  await verifyGuidance(requestFolder);
  const newProjectPath = requestFolder + '/project.json';
  const newPresentation = JSON.parse(await projectFile(newProjectPath));
  assert.equal(newPresentation.defaultView, 'default');
  assert.equal(newPresentation.defaultScene, 'default');
  await command('Close project');
  await explorer.getByText('Open a project.', { exact: true }).waitFor();
  await command('Open project folder');
  await explorer.getByRole('group', { name: 'Browser perspective' }).getByRole('button', { name: 'Components', exact: true }).click();
  await explorer.locator('[data-entity="definition:library/boundaries/definition.json"]').click({ button: 'right' });
  assert.deepEqual(JSON.parse(await projectFile(newProjectPath)), newPresentation);
  await page.getByRole('menuitem', { name: 'Add to Graph', exact: true }).click();
  await command('Open Graph');
  const graph = page.locator('[data-panel=definition]');
  const fitGraph = () => graph.getByRole('button', { name: 'Fit graph', exact: true }).click();
  const newBoundaries = graph.locator('[data-component=rhino-facade-boundaries]');
  await newBoundaries.getByRole('button', { name: /actions$/ }).click();
  await page.getByRole('menuitem', { name: 'Evaluate', exact: true }).click();
  await newBoundaries.getByText('ready · 2 objects', { exact: true }).waitFor();
  await page.locator('#show-commands').click();
  for (const legacy of ['Build All', 'Create model package', 'Create Canvas', 'Open saved Canvas']) {
    assert.equal(await popup.getByRole('button', { name: legacy, exact: true }).count(), 0);
  }
  await page.keyboard.press('Escape');

  await chooseTestFolder('facade-study');
  await command('Open demo');
  await page.getByRole('button', { name: 'Open in memory', exact: true }).click();
  await waitStatus(/Demo is in memory/);
  await command('Save demo to folder');
  await waitStatus(/Opened Curved Facade/);
  const splitter = page.locator('.split-grip[aria-orientation=vertical]').first();
  const grip = await splitter.boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x + 45, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.up();
  assert((await splitter.boundingBox()).x > grip.x + 20);
  await command('Open Graph');
  await graph.getByRole('button', { name: 'Create planned component', exact: true }).click();
  await form.getByLabel('Name', { exact: true }).fill('Grid summary');
  await form.getByLabel('Intended behaviour').fill('Count the grid cells for the facade schedule.');
  await form.getByLabel(/Input roles/).fill('grid: Facade grid cells and edges');
  await form.getByLabel(/Parameters/).fill('offset: number | Add this value to the cell count');
  await form.getByLabel('Expected output').fill('One record with the adjusted cell count.');
  await form.getByRole('button', { name: 'Create', exact: true }).click();
  const summary = graph.locator('[data-component=grid-summary]');
  await summary.locator('.definition-status').getByText('planned', { exact: true }).waitFor();
  await fitGraph();
  await summary.getByRole('button', { name: 'Grid summary', exact: true }).click();
  const entry = 'library/grid-summary/evaluate.js';
  await inspector.getByText('Implementation is missing: ' + entry, { exact: true }).waitFor();
  await graph.locator('[data-component=grid]').getByRole('button', { name: 'Output', exact: true })
    .dragTo(summary.getByRole('button', { name: 'Input grid', exact: true }));
  await inspector.getByLabel('Grid', { exact: true }).evaluate(element => {
    if (element.value !== 'grid') throw new Error('Graph drag did not stage the intended edge.');
  });
  await inspector.getByLabel('Offset', { exact: true }).fill('2');
  await inspector.getByLabel('Offset', { exact: true }).press('ControlOrMeta+s');
  await waitStatus(/Saved Grid summary/);
  const summaryPath = requestFolder + '/components/grid-summary.json';
  const summarySource = JSON.parse(await projectFile(summaryPath));
  assert.deepEqual(summarySource.inputs, { grid: 'grid' });
  assert.deepEqual(summarySource.parameters, { offset: 2 });
  async function facadeRequest(operations) {
    return requestResult(await submit(operations));
  }
  const facadeProjectPath = requestFolder + '/project.json';
  const readFacadeProject = async () => JSON.parse(await projectFile(facadeProjectPath));
  const perspective = name => explorer.getByRole('group', { name: 'Browser perspective' })
    .getByRole('button', { name, exact: true });
  async function saveRepresentation(kind, name) {
    await modelEditor.getByRole('button', { name: kind + ' actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Save ' + kind + ' as new', exact: true }).click();
    await form.getByLabel('Name', { exact: true }).fill(name);
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await waitStatus(new RegExp('Saved ' + kind + ' · ' + name));
  }
  const pendingSummary = { command: 'component.evaluate', componentId: 'grid-summary' };
  const unimplemented = await facadeRequest([pendingSummary]);
  assert.equal(unimplemented.status, 'failed');
  assert.match(unimplemented.error.message, /grid-summary.*evaluate\.js/);
  const implementation = `export function evaluate({ inputs, parameters }) {
    const count = inputs.grid.objects.filter(object => object.type === 'grid-cell').length;
    return { objects: [{ id: 'count', total: count + parameters.offset }] };
  }`;
  await projectFile(requestFolder + '/' + entry, implementation, true);
  const summaryInspection = { command: 'component.inspect', componentId: 'grid-summary' };
  const implemented = await facadeRequest([pendingSummary, summaryInspection]);
  assert.equal(implemented.status, 'succeeded', JSON.stringify(implemented.error));
  assert.deepEqual(implemented.results[0].evaluated, ['boundaries', 'grid', 'grid-summary']);
  assert.equal(implemented.results[1].objects[0].total, 20);
  await summary.getByRole('button', { name: 'Grid summary actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Duplicate linked', exact: true }).click();
  const linked = graph.locator('[data-component=grid-summary-copy]');
  await linked.waitFor();
  await summary.getByRole('button', { name: 'Grid summary actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Duplicate independent', exact: true }).click();
  const independent = graph.locator('[data-component=grid-summary-copy-2]');
  await independent.waitFor();
  const linkedSource = JSON.parse(await projectFile(requestFolder + '/components/grid-summary-copy.json'));
  const independentSource = JSON.parse(await projectFile(requestFolder + '/components/grid-summary-copy-2.json'));
  assert.equal(linkedSource.definition, summarySource.definition);
  assert.notEqual(independentSource.definition, summarySource.definition);
  const independentEntry = independentSource.definition.replace(/definition\.json$/, 'evaluate.js');
  assert.equal(await projectFile(requestFolder + '/' + independentEntry), implementation);
  await projectFile(requestFolder + '/' + entry, implementation.replace('count +', 'count *'));
  const evaluationStart = performance.now();
  const evaluated = await facadeRequest([
    { command: 'component.evaluateAll' },
    { command: 'component.inspect', componentId: 'classification', limit: 100 },
    { command: 'component.inspect', componentId: 'panels', limit: 100 },
    { command: 'component.inspect', componentId: 'classification', role: 'grid', limit: 100 },
    { command: 'component.inspect', componentId: 'framing', limit: 100 },
    { command: 'component.inspect', componentId: 'grid', limit: 100 },
    summaryInspection,
    { ...summaryInspection, componentId: 'grid-summary-copy' },
    { ...summaryInspection, componentId: 'grid-summary-copy-2' },
  ]);
  assert.equal(evaluated.status, 'succeeded', JSON.stringify(evaluated.error));
  console.log('Facade evaluation and inspection in Chromium: ' + ((performance.now() - evaluationStart) / 1000).toFixed(1) + ' s.');
  assert.equal(evaluated.results[1].objects.length, 18);
  assert.equal(evaluated.results[2].objects.filter(({ type }) => type === 'panel').length, 18);
  assert.equal(evaluated.results[4].objects.filter(({ type }) => type === 'frame').length, 45);
  const measured = evaluated.results[2].objects;
  assert.equal(measured.filter(({ panelClass }) => panelClass === 'glazed').length, 14);
  assert(measured.every(({ areaM2, widthMm, heightMm, cellPlanarityMm }) =>
    areaM2 > 8 && areaM2 < 12 && widthMm > 2400 && heightMm > 3400 && cellPlanarityMm > 60 && cellPlanarityMm < 125));
  assert.deepEqual([...new Set(evaluated.results[3].objects.map(({ type }) => type))], ['grid-cell']);
  assert.equal(evaluated.results[5].objects.length, 64);
  assert.equal(evaluated.results[5].objects.filter(({ type }) => type === 'host').length, 1);
  assert.deepEqual(evaluated.results.slice(6).map(result => result.objects[0].total), [36, 36, 20]);
  await graph.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await graph.getByRole('button', { name: 'Fit graph', exact: true }).click();
  await command('Open Browser');
  await command('Open Inspector');
  const browserPreset = explorer.getByLabel('Browser preset', { exact: true });
  const browserSearch = explorer.getByLabel('Search project', { exact: true });
  await browserPreset.selectOption('glazed');
  await browserSearch.fill('panel-1-1');
  await explorer.getByRole('button', { name: /^panel-1-1 · / }).click();
  await inspector.locator('.source-heading').getByText('panel-1-1', { exact: true }).waitFor();
  await inspector.getByRole('button', { name: 'Produced by Facade panels', exact: true }).waitFor();
  await inspector.getByLabel('Joint (mm)', { exact: true }).fill('55');
  await save.click();
  await waitStatus(/Saved Facade panels/);
  const instance = JSON.parse(await projectFile(requestFolder + '/components/panels.json'));
  assert.equal(instance.resultProperties['panel-1-1'].joint, 55);

  const exportGlazed = { command: 'browser.exportPreset', presetId: 'glazed', format: '3dm' };
  const staleView = await facadeRequest([exportGlazed]);
  assert.equal(staleView.status, 'failed');
  assert.match(staleView.error.message, /panels: stale/);
  const exchange = await facadeRequest([
    { command: 'component.evaluate', componentId: 'panels' },
    { command: 'component.inspect', componentId: 'panels' },
    exportGlazed,
    { ...exportGlazed, format: 'step' },
    { command: 'browser.exportPreset', presetId: 'intermediate', format: '3dm' },
  ]);
  assert.equal(exchange.status, 'succeeded', JSON.stringify(exchange.error));
  assert.deepEqual(exchange.results[0].evaluated, ['panels']);
  assert.equal(exchange.results[1].objects.find(object => object.id === 'panel-1-1').joint, 55);
  const [, , view3dm, viewStep, intermediate3dm] = exchange.results;
  assert.equal(view3dm.exportedCount, 14);
  assert.deepEqual(view3dm.failures, []);
  assert.equal(viewStep.exportedCount, 14);
  assert.deepEqual(viewStep.failures, []);
  assert.equal(intermediate3dm.exportedCount, 66);
  assert.deepEqual(intermediate3dm.failures, []);
  await explorer.getByRole('button', { name: 'Export saved Browser preset', exact: true }).click();
  await form.getByRole('button', { name: 'Export', exact: true }).click();
  await waitStatus(/Wrote exports\/view-preset-glazed-2\.3dm · 14 Objects/);
  const side = JSON.parse(await projectFile(requestFolder + '/' + viewStep.artifacts[1]));
  const cadText = await projectFile(requestFolder + '/' + viewStep.path);
  assert.equal(side.geometrySha256, createHash('sha256').update(cadText).digest('hex'));
  for (const { key, record } of side.objects) {
    assert(cadText.includes("'" + key + "'"));
    assert.equal(record.panelClass, 'glazed');
    assert.equal(record.geometryFidelity, 'native');
    assert.deepEqual(record.viewGroups, [['floor = ' + record.floor, 'bay = ' + record.bay]]);
  }
  const { cad } = await modelEngine('smlib');
  cad.scope(() => {
    const { bodies } = cad.fromStepModel(cadText);
    assert.equal(bodies.length, 14);
    assert(bodies.every(body => body instanceof cad.Part && body.faces().length >= 6 && body.volume > 0));
  });
  const readExportBytes = path => page.evaluate(async ({ requestFolder, path }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(requestFolder);
    const exports = await root.getDirectoryHandle('exports');
    const file = await (await exports.getFileHandle(path.split('/').at(-1))).getFile();
    return Array.from(new Uint8Array(await file.arrayBuffer()));
  }, { requestFolder, path });
  const rhino = await rhinoModule();
  const facadeDocument = rhino.File3dm.fromByteArray(Uint8Array.from(await readExportBytes(view3dm.path)));
  const intermediateDocument = rhino.File3dm.fromByteArray(Uint8Array.from(await readExportBytes(intermediate3dm.path)));
  try {
    assert.equal(intermediateDocument.objects.count, 66);
    const objects = [...intermediateDocument.objects];
    const typed = objects.map(item => [item.attributes.name, item.geometry]);
    assert.equal(typed.filter(([name, shape]) => ['Bottom', 'Top'].includes(name) && shape instanceof rhino.NurbsCurve).length, 2);
    assert(typed.some(([name, shape]) => name === 'Ruled NURBS host' && shape instanceof rhino.Brep && shape.isValid && !shape.isSolid));
    for (const [, shape] of typed) shape.delete();
    for (const item of objects) item.delete();
  } finally { intermediateDocument.delete(); }
  try {
    assert.equal(facadeDocument.objects.count, 14);
    assert.equal(facadeDocument.settings.modelUnitSystem, rhino.UnitSystem.Millimeters);
    const [first] = facadeDocument.objects;
    const leaf = facadeDocument.layers.findIndex(first.attributes.layerIndex);
    const parent = facadeDocument.layers.findId(leaf.parentLayerId);
    const bay = facadeDocument.layers.findId(parent.parentLayerId);
    const floor = facadeDocument.layers.findId(bay.parentLayerId);
    assert.deepEqual([floor.name, bay.name, parent.name, leaf.name], ['floor = 1', 'bay = 1', 'Panels', 'Glazed']);
    const groups = facadeDocument.allGroups;
    assert.equal(groups.count, 17);
    const firstGroups = first.attributes.getGroupList().map(index => groups.findIndex(index));
    assert.deepEqual(firstGroups.map(group => group.name), ['panels / floor = 1', 'panels / floor = 1 / bay = 1']);
    firstGroups.forEach(group => group.delete());
    assert.equal(first.attributes.getUserString('joint'), '55');
    assert.equal(first.attributes.getUserString('geometryFidelity'), 'native');
    const solid = first.geometry;
    assert(solid instanceof rhino.Brep && solid.isValid && solid.isSolid);
    const { Min, Max } = solid.getBoundingBox(true);
    assert(Max.X - Min.X > 2300 && Max.X - Min.X < 2800);
    assert(Max.Z - Min.Z > 3400 && Max.Z - Min.Z < 3900);
    solid.delete();
    for (const value of [first, leaf, parent, bay, floor]) value.delete();
  } finally { facadeDocument.delete(); }
  const modelEditor = page.locator('[data-panel=viewer]');
  await command('Open Model');
  const modelCount = modelEditor.locator('.viewer-object-count');
  const viewPicker = modelEditor.getByLabel('View', { exact: true });
  const scenePicker = modelEditor.getByLabel('Scene', { exact: true });
  assert.equal(await viewPicker.inputValue(), 'perspective');
  assert.equal(await scenePicker.inputValue(), 'assembly');
  const beforeNavigation = await readFacadeProject();
  assert.equal(await modelCount.textContent(), '63 objects');
  await explorer.getByRole('button', { name: 'Isolate panel-1-1', exact: true }).click();
  assert.equal(await modelCount.textContent(), '1 objects');
  await modelEditor.getByRole('button', { name: 'Frame selection or visible Objects (F)', exact: true }).click();
  const meshCanvas = modelEditor.locator('.viewer-frame canvas').first();
  const viewport = await meshCanvas.boundingBox();
  await page.mouse.click(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
  await command('Open Inspector');
  await inspector.locator('.source-heading').getByText('panel-1-1', { exact: true }).waitFor();
  await modelEditor.getByRole('button', { name: 'Exit isolation', exact: true }).click();
  assert.equal(await modelCount.textContent(), '63 objects');
  await modelEditor.getByText('Temporary View', { exact: true }).waitFor();
  assert.deepEqual(await readFacadeProject(), beforeNavigation);
  await saveRepresentation('View', 'Panel closeup');
  assert.equal(await viewPicker.inputValue(), 'panel-closeup');
  const savedView = await readFacadeProject();
  assert.deepEqual(savedView.views.perspective, beforeNavigation.views.perspective);
  assert.notDeepEqual(savedView.views['panel-closeup'].camera.target, savedView.views.perspective.camera.target);
  await browserSearch.fill('');
  await perspective('Views').click();
  const elevationRow = explorer.locator('[data-entity="view:elevation"]');
  await elevationRow.click();
  assert.equal(await viewPicker.inputValue(), 'panel-closeup');
  await elevationRow.dblclick();
  assert.equal(await viewPicker.inputValue(), 'elevation');
  assert.equal(await scenePicker.inputValue(), 'assembly');
  await scenePicker.selectOption('linework');
  assert.equal(await viewPicker.inputValue(), 'elevation');
  await saveRepresentation('Scene', 'Working analysis');
  assert.deepEqual((await readFacadeProject()).scenes['working-analysis'].lenses, savedView.scenes.linework.lenses);
  await scenePicker.selectOption('assembly');
  await command('Open Graph');
  const classification = graph.locator('[data-component=classification]');
  await fitGraph();
  const graphBody = graph.locator('.definition-body');
  const graphTransform = () => graph.locator('.definition-graph').evaluate(node => node.style.transform);
  const graphBounds = await graphBody.boundingBox();
  const x = graphBounds.x + graphBounds.width - 12, y = graphBounds.y + graphBounds.height - 12;
  const fitted = await graphTransform();
  await command('Use dark theme');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await graphTransform(), fitted);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -110);
  assert.notEqual(await graphTransform(), fitted);
  await fitGraph();
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x - 128, y - 162, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  assert.notEqual(await graphTransform(), fitted);
  await fitGraph();
  await classification.locator('.definition-name').click();
  assert.equal(await graphTransform(), fitted);
  assert(await graph.locator('.definition-stage').count() >= 4);
  assert.equal(await graph.locator('[data-component=grid].graph-unrelated').count(), 0);
  assert.equal(await graph.locator('[data-component=panels].graph-unrelated').count(), 1);
  assert.equal(await graph.locator('[data-edge-source=classification][data-edge-target=panels].graph-unrelated').count(), 1);
  await classification.locator('.definition-name').dblclick();
  await command('Use light theme');
  await command('Open Model');
  assert(await modelEditor.getByRole('button', { name: 'Exit isolation', exact: true }).isDisabled());
  await command('Open Graph');
  await classification.getByRole('button', { name: 'Input grid', exact: true }).click();
  await inspector.locator('.inspector-properties').getByText('18', { exact: true }).waitFor();
  const grid = graph.locator('[data-component=grid]');
  await grid.getByRole('button', { name: 'Output', exact: true }).click();
  await inspector.getByRole('button', { name: 'cell-1-1', exact: true }).click();
  await browserPreset.selectOption('intermediate');
  await browserSearch.fill('cell-1-1');
  const cell = explorer.getByRole('button', { name: /^cell-1-1 · / });
  await cell.and(explorer.locator('.tree-entry.selected')).waitFor();
  await inspector.locator('.source-heading').getByText('cell-1-1', { exact: true }).waitFor();
  await command('Open Model');
  assert.equal(await modelCount.textContent(), '63 objects');
  await cell.click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Isolate', exact: true }).click();
  assert.equal(await modelCount.textContent(), '1 objects');
  await modelEditor.getByRole('button', { name: 'Exit isolation', exact: true }).click();
  assert.equal(await modelCount.textContent(), '63 objects');
  await command('Open Graph');
  await fitGraph();
  const isolateGrid = grid.getByRole('button', { name: 'Isolate Facade grid outputs', exact: true });
  const gridCount = (await grid.locator('.definition-status').textContent()).match(/\d+ objects/)[0];
  await isolateGrid.click();
  await inspector.locator('.source-heading').getByText('cell-1-1', { exact: true }).waitFor();
  await command('Open Model');
  assert.equal(await modelCount.textContent(), gridCount);
  await modelEditor.getByRole('button', { name: 'Exit isolation', exact: true }).click();
  assert.equal(await modelCount.textContent(), '63 objects');

  const inspectDrawings = { command: 'component.inspect', componentId: 'drawings' };
  const evaluateDrawings = { command: 'component.evaluate', componentId: 'drawings' };
  const exportDrawing = { command: 'component.exportCanvas', componentId: 'drawings', canvasId: 'facade', format: 'png' };
  const retained = await facadeRequest([inspectDrawings]);
  assert.equal(retained.results[0].status, 'stale');
  assert.equal(retained.results[0].objects.length, 4);
  const rejectedDrawing = await facadeRequest([exportDrawing]);
  assert.equal(rejectedDrawing.status, 'failed');
  assert.match(rejectedDrawing.error.message, /drawings\/facade: stale/);
  const drawings = await facadeRequest([evaluateDrawings, inspectDrawings]);
  assert.equal(drawings.status, 'succeeded', JSON.stringify(drawings.error));
  assert.deepEqual(drawings.results[0].evaluated, ['drawings']);
  assert.deepEqual(drawings.results[1].objects.map(({ id, panelCount }) => [id, panelCount]),
    [['facade', 18], ['analysis', 18], ['detail', 1], ['schedule', 18]]);
  const [overview, analysis, detail, schedule] = drawings.results[1].objects;
  assert.deepEqual(overview.canvas.views[0].representation, { viewId: 'elevation', sceneId: 'technical' });
  assert.deepEqual(analysis.canvas.views.map(view => view.representation.sceneId), ['linework', 'planarity']);
  assert(analysis.canvas.views.every(view => view.legend));
  assert.equal(detail.canvas.views[0].objects.length, 5);
  assert.equal(detail.canvas.elements.find(element => element.id === 'mullion-profile').type, 'path');
  const table = schedule.canvas.elements.find(element => element.id === 'table').children;
  assert.equal(table.find(element => element.id === 'value-4-0').text,
    exchange.results[1].objects.find(object => object.id === 'panel-1-1').areaM2.toFixed(3));
  for (const { canvas } of drawings.results[1].objects) {
    assert(canvas.views.every(view => view.representation && view.camera === undefined));
    assert.deepEqual(canvas.scenes, []);
  }
  await command('Open Canvas');
  await canvas.getByRole('button', { name: 'Browse Canvases', exact: true }).click();
  await explorer.getByRole('button', { name: 'Facade elevation', exact: true }).dblclick();
  await canvas.locator('.canvas-view canvas').first().waitFor();
  await canvas.getByRole('button', { name: 'Title', exact: true }).click();
  await command('Open Inspector');
  await inspector.locator('.source-heading').getByText('Title', { exact: true }).waitFor();
  assert.equal(await inspector.getByLabel('Title', { exact: true }).inputValue(), 'Facade elevation');
  assert.equal(await inspector.getByText('Read-only', { exact: true }).count(), 1);
  assert.equal(await inspector.locator('.property-list dt').getByText('Text', { exact: true }).count(), 0);
  await inspector.getByLabel('Title', { exact: true }).fill('Facade study');
  await save.click();
  await waitStatus(/Saved Facade drawings/);
  await canvas.getByRole('button', { name: 'Drawing notes', exact: true }).click();
  await inspector.locator('.source-heading').getByText('Drawing notes', { exact: true }).waitFor();
  await inspector.getByLabel('Label X (mm)', { exact: true }).fill('25');
  await inspector.getByLabel('Label Y (mm)', { exact: true }).fill('175');
  await save.click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved Facade drawings/);
  await canvas.locator('.canvas-view canvas').first().click();
  await inspector.getByLabel('View width (mm)', { exact: true }).fill('260');
  await inspector.getByLabel('View scale', { exact: true }).fill('130');
  await save.click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved Facade drawings/);
  const drawingPath = requestFolder + '/components/drawings.json';
  const drawingSource = JSON.parse(await projectFile(drawingPath));
  assert.deepEqual(drawingSource.resultProperties.facade,
    { title: 'Facade study', labelX: 25, labelY: 175, viewWidth: 260, viewScale: 130 });
  const updatedDrawing = await facadeRequest([evaluateDrawings, inspectDrawings, exportDrawing]);
  assert.equal(updatedDrawing.status, 'succeeded', JSON.stringify(updatedDrawing.error));
  const element = (canvas, id) => canvas.elements.find(item => item.id === id);
  const titleElement = element(updatedDrawing.results[1].objects[0].canvas, 'title');
  const drawingNotes = element(updatedDrawing.results[1].objects[0].canvas, 'notes');
  assert.equal(titleElement.text, 'Facade study');
  assert.deepEqual([drawingNotes.x, drawingNotes.y], [25, 175]);
  assert.equal(updatedDrawing.results[1].objects[0].canvas.views[0].rect.width, 260);
  const pngPath = updatedDrawing.results[2].path;
  const raster = await page.evaluate(async ({ folder, path }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
    const image = await (await (await root.getDirectoryHandle('exports')).getFileHandle(path.split('/').at(-1))).getFile();
    const bitmap = await createImageBitmap(image);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, bitmap.height * 0.2, bitmap.width, bitmap.height * 0.55);
    let colored = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] !== data[i + 2]) colored++;
    return { width: bitmap.width, height: bitmap.height, colored };
  }, { folder: requestFolder, path: pngPath });
  assert.deepEqual([raster.width, raster.height], [1754, 1240]);
  assert(raster.colored > 1000, 'The View includes visible shaded geometry');

  drawingSource.resultProperties.facade.viewScale = 145;
  await projectFile(drawingPath, JSON.stringify(drawingSource));
  const agentEdit = await facadeRequest([evaluateDrawings, inspectDrawings, { ...exportDrawing, format: 'pdf' }]);
  assert.equal(agentEdit.status, 'succeeded', JSON.stringify(agentEdit.error));
  const edited = agentEdit.results[1].objects[0].canvas;
  assert.deepEqual(element(edited, 'title'), titleElement);
  assert.equal(element(edited, 'notes').x, drawingNotes.x);
  assert.equal(edited.views[0].paperScale, 145);
  const drawingPdf = await page.evaluate(async ({ folder, path }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
    const file = await (await (await root.getDirectoryHandle('exports')).getFileHandle(path.split('/').at(-1))).getFile();
    return Array.from(new Uint8Array(await file.arrayBuffer()));
  }, { folder: requestFolder, path: agentEdit.results[2].path });
  assert.equal((await PDFDocument.load(Uint8Array.from(drawingPdf))).getPageCount(), 1);
  const exportedHash = async (canvasId = 'facade') => {
    const result = await facadeRequest([{ ...exportDrawing, canvasId }]);
    assert.equal(result.status, 'succeeded', JSON.stringify(result.error));
    return page.evaluate(async ({ folder, path }) => {
      let dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder);
      dir = await dir.getDirectoryHandle('exports');
      const file = await (await dir.getFileHandle(path.split('/').at(-1))).getFile();
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())));
    }, { folder: requestFolder, path: result.results[0].path });
  };
  const initialRaster = await exportedHash();
  const initialAnalysis = await exportedHash('analysis');
  await exportedHash('detail');
  await exportedHash('schedule');
  await command('Open Model');
  await scenePicker.selectOption('linework');
  await command('Open Browser');
  await perspective('Scenes').click();
  const lineworkRow = explorer.locator('[data-entity="scene:linework"]');
  await lineworkRow.click();
  await command('Open Inspector');
  await inspector.getByText('18 matched', { exact: true }).waitFor();
  await inspector.getByRole('button', { name: 'Add Lens', exact: true }).click();
  const addedLens = inspector.locator('details').filter({ has: page.getByLabel('Lens name', { exact: true }) }).last();
  await addedLens.getByLabel('Explicit objects', { exact: true }).selectOption('component%3Apanels/panel-2-1');
  await addedLens.getByLabel('Objects visible', { exact: true }).selectOption('false');
  assert.equal(await modelCount.textContent(), '62 objects');
  await addedLens.getByLabel('Enabled', { exact: true }).selectOption('false');
  assert.equal(await modelCount.textContent(), '63 objects');
  await addedLens.getByRole('button', { name: 'Clear object targets', exact: true }).click();
  await addedLens.getByLabel('Colour mapping', { exact: true }).selectOption('bands');
  await addedLens.getByLabel('Mapping property', { exact: true }).selectOption(JSON.stringify(['cellPlanarityMm']));
  await addedLens.getByLabel('Maximum', { exact: true }).fill('120');
  await addedLens.getByLabel('Maximum', { exact: true }).press('Tab');
  await addedLens.getByLabel('Minimum', { exact: true }).fill('65');
  await addedLens.getByLabel('Minimum', { exact: true }).press('Tab');
  await addedLens.getByLabel('Objects visible', { exact: true }).selectOption('');
  await addedLens.getByLabel('Enabled', { exact: true }).selectOption('true');
  await addedLens.getByRole('button', { name: 'Move Lens up', exact: true }).click();
  await inspector.locator('details[open]').getByRole('button', { name: 'Move Lens down', exact: true }).click();
  assert.deepEqual(await exportedHash(), initialRaster);
  assert.deepEqual(await exportedHash('analysis'), initialAnalysis);
  await save.click();
  await waitStatus(/Saved Scene · Panel classification/);
  const savedScene = await readFacadeProject();
  assert.equal(savedScene.scenes.linework.lenses[1].set.material.color.steps, 5);
  assert.deepEqual(savedScene.scenes.linework.lenses[1].query.groupBy, ['cellPlanarityMm']);
  assert.deepEqual(await exportedHash(), initialRaster);
  assert.notDeepEqual(await exportedHash('analysis'), initialAnalysis);
  const missingScene = structuredClone(savedScene);
  delete missingScene.scenes.linework;
  await projectFile(facadeProjectPath, JSON.stringify(missingScene));
  const missingExport = await facadeRequest([{ ...exportDrawing, canvasId: 'analysis' }]);
  assert.equal(missingExport.status, 'failed');
  assert.match(missingExport.error.message, /Missing project Scene/);
  await command('Open Canvas');
  await perspective('Canvases').click();
  await explorer.getByRole('button', { name: 'Panel rationalisation', exact: true }).dblclick();
  await canvas.getByText(/Missing project Scene/).waitFor();
  await projectFile(facadeProjectPath, JSON.stringify(savedScene));
  await exportedHash();

  await command('Open Browser');
  await browserPreset.selectOption('glazed');
  await explorer.getByRole('button', { name: 'New Browser preset', exact: true }).click();
  await inspector.getByLabel('Name', { exact: true }).fill('Grouped glazing');
  await inspector.getByLabel('Group by', { exact: true }).nth(1).selectOption(JSON.stringify(['type']));
  await save.click();
  await waitStatus(/Saved Curved Facade/);
  const presetPath = requestFolder + '/project.json';
  const configured = JSON.parse(await projectFile(presetPath));
  assert.equal(configured.browserPresets.preset.name, 'Grouped glazing');
  assert.deepEqual(configured.browserPresets.preset.query.groupBy, [['floor'], ['type']]);
  await inspector.getByRole('button', { name: 'Duplicate preset', exact: true }).click();
  await save.click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved Curved Facade/);
  await inspector.getByRole('button', { name: 'Delete preset', exact: true }).click();
  await save.click();
  await inspector.locator('.save-status').waitFor({ state: 'hidden' });
  await waitStatus(/Saved Curved Facade/);
  assert(!Object.hasOwn(JSON.parse(await projectFile(presetPath)).browserPresets, 'preset-2'));

  await command('Open Graph');
  const framingNode = graph.locator('[data-component=framing]');
  await framingNode.getByRole('button', { name: 'Mullions and transoms', exact: true }).click();
  const width = inspector.getByLabel('Frame width (mm)', { exact: true });
  await width.fill('75');
  const framingPath = requestFolder + '/components/framing.json';
  const external = JSON.parse(await projectFile(framingPath));
  external.parameters.frameWidth = 65;
  await projectFile(framingPath, JSON.stringify(external));
  await save.click();
  await inspector.locator('.save-status').getByText(/changed on disk/).waitFor();
  assert.equal(await width.inputValue(), '75');
  assert.equal(JSON.parse(await projectFile(framingPath)).parameters.frameWidth, 65);
  await inspector.getByRole('button', { name: 'Reload', exact: true }).click();
  await form.getByRole('button', { name: 'Discard', exact: true }).click();
  await graph.getByRole('button', { name: 'Auto evaluate', exact: true }).click();
  await width.fill('70');
  await save.click();
  await waitStatus(/Evaluated framing, drawings/);
  assert.equal(JSON.parse(await projectFile(framingPath)).parameters.frameWidth, 70);

  await classification.getByRole('button', { name: 'Panel classification', exact: true }).click();
  const glazingLimit = inspector.getByLabel('Glazing limit (mm)', { exact: true });
  await glazingLimit.fill('95');
  await save.click();
  await waitStatus(/Evaluated classification, panels, drawings/);
  const reclassified = await facadeRequest([{ command: 'component.inspect', componentId: 'panels' }, inspectDrawings]);
  assert.equal(reclassified.results[0].objects.filter(({ panelClass }) => panelClass === 'glazed').length, 8);
  assert.match(element(reclassified.results[1].objects.find(({ id }) => id === 'analysis').canvas, 'notes').text, /8 glazed ≤ 95 mm/);
  assert.notDeepEqual(await exportedHash('analysis'), initialAnalysis);

  const classEntry = requestFolder + '/library/classification/evaluate.js';
  const classSource = await projectFile(classEntry);
  await projectFile(classEntry, classSource + '\nthrow new Error("Classification source failure");\n');
  const failedEvaluation = await facadeRequest([evaluateDrawings]);
  assert.equal(failedEvaluation.status, 'failed');
  assert.match(failedEvaluation.error.message, /Classification source failure/);
  const retainedAfterError = await facadeRequest([
    { command: 'component.inspect', componentId: 'classification' },
    { command: 'component.inspect', componentId: 'panels' }, inspectDrawings,
  ]);
  assert.deepEqual(retainedAfterError.results.map(({ status, objects }) => [status, objects.length]),
    [['error', 18], ['blocked', 18], ['blocked', 4]]);
  await projectFile(classEntry, classSource);

  await independent.getByRole('button', { name: /actions$/ }).click();
  await page.getByRole('menuitem', { name: 'Remove instance', exact: true }).click();
  await form.getByRole('button', { name: 'Delete', exact: true }).click();
  await independent.waitFor({ state: 'detached' });
  await command('Open Browser');
  await explorer.getByRole('group', { name: 'Browser perspective' })
    .getByRole('button', { name: 'Components', exact: true }).click();
  await explorer.locator('[data-entity="definition:' + independentSource.definition + '"]').waitFor();
  await command('Open Model');
  await viewPicker.selectOption('panel-closeup');
  await scenePicker.selectOption('working-analysis');
  for (const kind of ['View', 'Scene']) {
    await modelEditor.getByRole('button', { name: kind + ' actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Set as project default', exact: true }).click();
    await save.click();
    await waitStatus(new RegExp('Saved Default ' + kind));
  }
  await command('Open project folder');
  await waitStatus(/Opened Curved Facade/);
  assert.equal(await viewPicker.inputValue(), 'panel-closeup');
  assert.equal(await scenePicker.inputValue(), 'working-analysis');
  assert.equal(JSON.parse(await projectFile(drawingPath)).resultProperties.facade.viewScale, 145);
  await command('Open Graph');
  await grid.getByRole('button', { name: 'Facade grid', exact: true }).click();
  await inspector.getByLabel('Bays', { exact: true }).fill('5');
  await save.click();
  await waitStatus(/Saved Facade grid/);
  const resized = await facadeRequest([
    { command: 'component.evaluateAll' },
    { command: 'component.inspect', componentId: 'panels' },
    { command: 'component.inspect', componentId: 'framing' },
  ]);
  assert.equal(resized.status, 'succeeded', JSON.stringify(resized.error));
  assert.deepEqual(resized.results.slice(1).map(({ objects }) => objects.length), [15, 38]);
  await command('Open Canvas');
  await canvas.getByRole('button', { name: 'Browse Canvases', exact: true }).click();
  await explorer.getByRole('button', { name: 'Facade elevation', exact: true }).dblclick();
  await canvas.locator('.canvas-view canvas').first().click();
  const viewScale = inspector.getByLabel('View scale', { exact: true });
  assert.equal(await viewScale.inputValue(), '145');
  await inspector.getByRole('button', { name: 'Use default View scale', exact: true }).click();
  await inspector.getByText(/Draft reset/).waitFor();
  await save.click();
  await waitStatus(/Saved Facade drawings/);
  assert(!Object.hasOwn(JSON.parse(await projectFile(drawingPath)).resultProperties.facade, 'viewScale'));
  const resetDrawing = await facadeRequest([evaluateDrawings, inspectDrawings]);
  assert.equal(resetDrawing.status, 'succeeded', JSON.stringify(resetDrawing.error));
  assert.equal(resetDrawing.results[1].objects[0].canvas.views[0].paperScale, 125);
  assert.equal(await viewScale.inputValue(), '125');
  await command('Open Model');
  const modelTab = page.getByRole('tab', { name: 'Model', exact: true });
  const inspectorTab = page.getByRole('tab', { name: 'Inspector', exact: true });
  const stackOf = tab => tab.evaluate(node => node.closest('.dock-stack').dataset.stack);
  const modelStack = await stackOf(modelTab);
  assert.notEqual(await stackOf(inspectorTab), modelStack);
  await inspectorTab.dragTo(modelTab);
  assert.equal(await stackOf(inspectorTab), modelStack);
  assert.deepEqual(errors, []);
  console.log('Chromium verified project creation, component authoring and external edits, facade geometry and grouped CAD exports, and generated drawing edits and PNG/PDF.');
}

try {
  await verify();
} finally {
  await browser.close();
}
