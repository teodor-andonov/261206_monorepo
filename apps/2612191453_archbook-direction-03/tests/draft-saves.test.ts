import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceDrafts, parseSourceJSON } from '../src/engine/source-drafts.ts';
import { deferred } from './support/deferred.ts';
import type { ProjectReader, ProjectWriter } from '../src/tools/project/files.ts';

function fixture(initial: Record<string, string> = {}) {
  const disk = new Map(Object.entries(initial));
  let write: (path: string, text: string) => Promise<unknown> = async (path, text) => disk.set(path, text);
  const files: ProjectReader & ProjectWriter = { async readText(path) {
    const content = disk.get(path);
    if (content === undefined) throw Object.assign(new Error('Missing file'), { code:'ENOENT' });
    return content;
  }, async write(path, text) {
    assert.ok(typeof text === 'string', 'Expected draft text.');
    await write(path, text);
  } };
  let active: typeof files | undefined = files;
  const drafts = createSourceDrafts({ currentFiles:()=>active,
    validate(entry,text) { if (entry.path.endsWith('.json')) parseSourceJSON(text); } });
  return { disk, files, drafts, setWriter(fn: typeof write) { write=fn; },
    switchTo(next?: typeof files) { drafts.clear(); active=next; } };
}

test('Save writes only the snapshot taken when clicked', async () => {
  const { disk, files, drafts, setWriter } = fixture({'source.txt':'original'});
  const firstWrite = deferred<void>();
  const finishWrite = deferred<void>();
  setWriter(async (path,text) => {
    if (text === 'first') { firstWrite.resolve(); await finishWrite.promise; }
    disk.set(path,text);
  });
  const entry=await drafts.load(files,'source.txt');
  assert.ok(entry);
  drafts.edit(entry,'first');
  assert.equal(disk.get(entry.path),'original');
  const saving=drafts.save(entry);
  await firstWrite.promise;
  drafts.edit(entry,'second');
  finishWrite.resolve();
  await saving;
  assert.equal(disk.get(entry.path),'first');
  assert.equal(drafts.status(entry),'Unsaved');
  await drafts.save(entry);
  assert.equal(disk.get(entry.path),'second');
  assert.equal(drafts.entries().length,0);
});

test('failed saves preserve source drafts and reload does not silently overwrite them', async () => {
  const { disk, files, drafts, setWriter } = fixture({'source.txt':'original'});
  const entry=await drafts.load(files,'source.txt');
  assert.ok(entry);
  setWriter(async()=>{throw new Error('Permission denied');});
  drafts.edit(entry,'local');
  await assert.rejects(drafts.save(entry),/Permission denied/);
  assert.equal(entry.draft,'local');
  setWriter(async(path,text)=>disk.set(path,text));
  await drafts.save(entry);
  disk.set(entry.path,'external');
  drafts.edit(entry,'conflict');
  await drafts.refresh(files,new Set([entry.path]));
  assert.equal(entry.draft,'conflict');
  await assert.rejects(drafts.save(entry),/changed on disk/);
  assert.equal(disk.get(entry.path),'external');
  await drafts.discard(entry);
  await drafts.refresh(files,new Set([entry.path]));
  assert.equal(entry.draft,'external');
  assert.equal(drafts.entries().length,0);
});

test('a previously absent authored file is saved explicitly without overwriting a new external file', async () => {
  const { disk, files, drafts }=fixture();
  const entry=await drafts.load(files,'properties.json','{}');
  assert.ok(entry);
  drafts.edit(entry,'{"a":1}');
  disk.set(entry.path,'external');
  await assert.rejects(drafts.save(entry),/changed on disk/);
  disk.delete(entry.path);
  await drafts.save(entry);
  assert.equal(disk.get(entry.path),'{"a":1}');
});

test('invalid file JSON remains dirty and prevents project close until resolved', async () => {
  const { disk, files, drafts, switchTo }=fixture({'source.json':'{}'});
  const entry=await drafts.load(files,'source.json');
  assert.ok(entry);
  drafts.edit(entry,'{');
  await assert.rejects(drafts.save(entry),SyntaxError);
  assert.throws(()=>switchTo(),/Resolve unsaved drafts/);
  assert.equal(disk.get(entry.path),'{}');
  await drafts.discard(entry);
  switchTo();
  assert.equal(drafts.get(entry.path),undefined);
  assert.throws(()=>drafts.edit(entry,'late edit'),/no longer/);
});

test('late asynchronous loads cannot populate a different project', async () => {
  const read = deferred<string>();
  const files = { readText: () => read.promise, async write() {} };
  let active: typeof files | undefined = files;
  const drafts=createSourceDrafts({currentFiles:()=>active});
  const pending=drafts.load(files,'model.json');
  drafts.clear();
  active=undefined;
  read.resolve('{}');
  assert.equal(await pending,undefined);
  assert.equal(drafts.get('model.json'),undefined);
});
