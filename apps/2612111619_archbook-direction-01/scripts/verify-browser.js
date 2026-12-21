import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { performance } from 'node:perf_hooks';
import { chromiumLaunchOptions } from './support/browser-launch.js';
import { PDFDocument } from 'pdf-lib';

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
      await page.waitForFunction((source) => new RegExp(source).test(document.querySelector('#status').textContent ?? ''), pattern.source, { timeout: 18000 });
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
  async function submit(operations, id = crypto.randomUUID()) {
    await page.evaluate(async ({ operations, id }) => {
      const root = await navigator.storage.getDirectory();
      const archbook = await root.getDirectoryHandle('.agents', { create: true });
      const requests = await archbook.getDirectoryHandle('requests', { create: true });
      const file = await requests.getFileHandle(id + '.json', { create: true });
      const stream = await file.createWritable();
      await stream.write(JSON.stringify({ schemaVersion: 1, operations }));
      await stream.close();
    }, { operations, id });
    return id;
  }
  async function requestResult(id) {
    const path = '.agents/results/' + id + '.json';
    const deadline = performance.now() + 30000;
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
  await command('Open demo');
  await page.getByRole('button', { name: 'Open in memory', exact: true }).click();
  await waitStatus(/Demo is in memory/);
  await command('Save demo to folder');
  await waitStatus(/Opened Canopy Study/);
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
  await command('Open Explorer');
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
  await command('Open Model Editor');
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
  const modelSummary = modelPanel.locator(':scope > .toolbar .muted');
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
  assert.deepEqual(errors, []);
  console.log('Chromium verified Explorer, CodeMirror editing and drafts, Canvas PNG/PDF, toolbar persistence, file requests and STEP/3DM exchange.');
}

try {
  await verify();
} finally {
  await browser.close();
}
