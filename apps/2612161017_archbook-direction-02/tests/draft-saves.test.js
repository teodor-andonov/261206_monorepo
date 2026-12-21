import assert from 'node:assert/strict';
import test from 'node:test';
import { createSourceDrafts, parseSourceJSON, sourceJSON } from '../src/app/source-drafts.js';
import { objectInspection } from '../src/core/inspector-data.js';

function fixture(initial = {}) {
  const disk = new Map(Object.entries(initial));
  let write = async (path,text) => disk.set(path,text);
  const files = { async readText(path) {
    if (!disk.has(path)) throw Object.assign(new Error('Missing file'), { code:'ENOENT' });
    return disk.get(path);
  }, async write(path,text) { return write(path,text); } };
  let active = files;
  const drafts = createSourceDrafts({ currentFiles:()=>active,
    validate(entry,text) { if (entry.path.endsWith('.json')) parseSourceJSON(text); } });
  return { disk, files, drafts, setWriter(fn) { write=fn; }, switchTo(files) { drafts.clear(); active=files; } };
}

test('Save writes only the snapshot taken when clicked', async () => {
  const { disk, files, drafts, setWriter } = fixture({'source.txt':'original'});
  let started, release;
  const firstWrite = new Promise(resolve=>{ started=resolve; });
  setWriter(async (path,text) => {
    if (text === 'first') { started(); await new Promise(resolve=>{ release=resolve; }); }
    disk.set(path,text);
  });
  const entry=await drafts.load(files,'source.txt');
  drafts.edit(entry,'first');
  assert.equal(disk.get(entry.path),'original');
  const saving=drafts.save(entry);
  await firstWrite;
  drafts.edit(entry,'second');
  release();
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
  drafts.edit(entry,'{');
  await assert.rejects(drafts.save(entry),SyntaxError);
  assert.throws(()=>switchTo(null),/Resolve unsaved drafts/);
  assert.equal(disk.get(entry.path),'{}');
  await drafts.discard(entry);
  switchTo(null);
  assert.equal(drafts.get(entry.path),undefined);
  assert.throws(()=>drafts.edit(entry,'late edit'),/no longer/);
});

function objectTarget(drafts,entry,modelId='grid') {
  const properties=parseSourceJSON(entry.draft);
  const record={id:'cell', modelId, generated:42};
  const projection=objectInspection([{modelId,record,properties}]);
  return { key:'selected-cell', title:'Cell', entries:[entry], value:projection.value,
    prepare(next) { return new Map([[entry, sourceJSON(projection.apply(next).get(modelId))]]); } };
}

test('projected edits survive validation and write failures with their literal text intact', async () => {
  const { disk, files, drafts, setWriter }=fixture({'properties.json':'{"cell":{"tag":"a"}}'});
  const source=await drafts.load(files,'properties.json');
  const target=objectTarget(drafts,source);
  const raw=drafts.stageProjection(target,'{');
  assert.equal(drafts.projection(target.key),raw);
  assert.deepEqual(drafts.entries(),[raw]);
  await assert.rejects(drafts.save(raw),SyntaxError);
  assert.equal(drafts.projection(target.key).draft,'{');
  assert.throws(()=>drafts.clear(),/Resolve unsaved/);
  const value=structuredClone(target.value);
  value.tag='b';
  const text = JSON.stringify(value);
  drafts.edit(raw,text);
  setWriter(async () => { throw new Error('Permission denied'); });
  await assert.rejects(drafts.save(raw), /Permission denied/);
  assert.equal(drafts.projection(target.key).draft,text);
  assert.deepEqual(drafts.entries(),[raw]);
  assert.equal(JSON.parse(disk.get(source.path)).cell.tag,'a');
  setWriter(async (path, text) => disk.set(path, text));
  await drafts.save(raw);
  assert.equal(drafts.projection(target.key),undefined);
  assert.equal(JSON.parse(disk.get(source.path)).cell.tag,'b');
});

test('generated-field changes and changed source snapshots reject projected writes without losing text', async () => {
  const { disk, files, drafts }=fixture({'properties.json':'{"cell":{"tag":"a"}}'});
  const source=await drafts.load(files,'properties.json');
  let target=objectTarget(drafts,source);
  const illegal=structuredClone(target.value); illegal.generated=99;
  let raw=drafts.stageProjection(target,sourceJSON(illegal));
  await assert.rejects(drafts.save(raw),/read-only/);
  assert.equal(JSON.parse(raw.draft).generated,99);
  assert.equal(source.draft,'{"cell":{"tag":"a"}}');
  await drafts.discard(raw);
  target=objectTarget(drafts,source);
  const legal=structuredClone(target.value); legal.tag='local';
  raw=drafts.stageProjection(target,sourceJSON(legal));
  disk.set(source.path,'{"cell":{"tag":"external"}}');
  await drafts.refresh(files,new Set([source.path]));
  await assert.rejects(drafts.save(raw),/underlying source changed/);
  assert.equal(JSON.parse(raw.draft).tag,'local');
  assert.equal(JSON.parse(source.draft).cell.tag,'external');
  await drafts.discard(raw);
  assert.equal(drafts.entries().length,0);
});

test('overlapping projections cannot be bypassed by saving their underlying file', async () => {
  const { disk, files, drafts }=fixture({'properties.json':'{"cell":{"tag":"a"}}'});
  const source=await drafts.load(files,'properties.json');
  const target=objectTarget(drafts,source);
  const raw=drafts.stageProjection(target,'{');
  drafts.edit(source,'{"cell":{"tag":"direct"}}');
  await assert.rejects(drafts.save(source),/unfinished JSON edits/);
  assert.equal(JSON.parse(disk.get(source.path)).cell.tag,'a');
  await drafts.discard(raw);
  await drafts.save(source);
  assert.equal(JSON.parse(disk.get(source.path)).cell.tag,'direct');
});

test('multi-file projected edits can retry after one file is written', async () => {
  const { disk, files, drafts, setWriter }=fixture({'a.json':'{}','b.json':'{}'});
  const a=await drafts.load(files,'a.json'), b=await drafts.load(files,'b.json');
  const raw=drafts.stageProjection({ key:'multiple', title:'Multiple Objects', value:{tag:'old'}, entries:[a,b],
    prepare(value) { return new Map([[a,sourceJSON(value)], [b,sourceJSON(value)]]); } }, '{"tag":"new"}');
  assert.deepEqual(raw.paths,['a.json','b.json']);
  setWriter(async (path, text) => {
    if (path === b.path) throw new Error('Permission denied');
    disk.set(path, text);
  });
  await assert.rejects(drafts.save(raw), /Permission denied/);
  assert.equal(JSON.parse(disk.get('a.json')).tag,'new');
  assert.equal(disk.get('b.json'),'{}');
  assert.equal(raw.draft,'{"tag":"new"}');
  setWriter(async (path, text) => disk.set(path, text));
  await drafts.save(raw);
  assert.equal(JSON.parse(disk.get('a.json')).tag,'new');
  assert.equal(JSON.parse(disk.get('b.json')).tag,'new');
  assert.equal(drafts.entries().length,0);
});

test('late asynchronous loads cannot populate a different project', async () => {
  let release;
  const files={readText:()=>new Promise(resolve=>{release=resolve;})};
  let active=files;
  const drafts=createSourceDrafts({currentFiles:()=>active});
  const pending=drafts.load(files,'model.json');
  drafts.clear();
  active={};
  release('{}');
  assert.equal(await pending,undefined);
  assert.equal(drafts.get('model.json'),undefined);
});
