import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const worker=await readFile(new URL('../sw.js',import.meta.url),'utf8');
test('prototype does not declare an installation identity',()=>{
  assert.doesNotMatch(html,/<link\b[^>]*\brel=["']manifest["']/i);
});
test('Mindmap activation leaves Sourcebook and unrelated caches intact',async()=>{
  const listeners=new Map(),deleted=[];
  const own=worker.match(/const CACHE\s*=\s*'([^']+)'/)?.[1];
  assert.ok(own);
  const caches={keys:async()=>[own,'testlab-mindmap-shell-old','sourcebook-shell-old','some-other-app'],
    delete:async key=>{deleted.push(key);return true;}};
  const self={addEventListener:(name,fn)=>listeners.set(name,fn),clients:{claim:async()=>{}}};
  (new Function('self','caches',worker))(self,caches);
  let task;listeners.get('activate')({waitUntil:promise=>{task=promise;}});
  await task;
  assert.deepEqual(deleted,['testlab-mindmap-shell-old']);
});
